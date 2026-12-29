/**
 * Import de données en préparation : fichiers lus, correspondance des colonnes, décisions de la revue, résultat.
 * Tout reste en mémoire sur l'appareil ; un rechargement ou une déconnexion l'efface.
 */
import { defineStore } from 'pinia';
import { computed, ref, shallowRef, watch } from 'vue';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import { iidOfIban } from '@/features/banks/format';
import type { BankChoice } from '@/features/banks/types';
import { dataTemplatesApi, type DataImport, type DataImportTemplate } from '@/features/data-imports/api';
import { resolveBank } from '@/features/data-imports/banks';
import { fieldsOf } from '@/features/data-imports/definitions';
import { matchKey, type KnownData } from '@/features/data-imports/definitions/world';
import { loadKnownData } from '@/features/data-imports/load';
import {
    applyStoredMapping,
    columnsOf,
    dataRows,
    detectMapping,
    emptyMapping,
    mappingFor,
    missingFields,
    parseStoredMapping,
    toStoredMapping,
    unknownValues,
    type StoredMapping,
    type TableMapping
} from '@/features/data-imports/mapping';
import { buildPlan, type PlanChoices, type TransactionBatch } from '@/features/data-imports/plan';
import { DataFileError } from '@/features/data-imports/reading/errors';
import { readCsvTable, readDataFile } from '@/features/data-imports/reading/read-file';
import type { SourceTable } from '@/features/data-imports/reading/table';
import { applyElements, commitStatement, importStatement, type StatementOutcome } from '@/features/data-imports/submit';
import type { DataType, ExistingPolicy } from '@/features/data-imports/types';
import { isHelpSheet } from '@/features/data-imports/writing/files';
import { cellAt } from '@/features/imports/reading/csv';

export const IMPORT_STEPS = ['files', 'columns', 'review', 'result'] as const;
export type ImportStep = (typeof IMPORT_STEPS)[number];

/** Une feuille ou un fichier CSV, et ce qu'on en fait. */
export interface DraftTable {
    fileName: string;
    table: SourceTable;
    mapping: TableMapping;
    /** Modèle enregistré qui a donné cette correspondance. */
    template: Pick<DataImportTemplate, 'publicId' | 'name'> | null;
}

export interface FileFailure {
    fileName: string;
    error: DataFileError;
}

export interface StatementResult {
    batch: TransactionBatch;
    /** Compte créé par l'import : son identifiant définitif. */
    accountPublicId: string;
    outcome: StatementOutcome | null;
}

export interface ImportResult {
    /** `null` tant que les éléments ne sont pas enregistrés. */
    dataImport: DataImport;
    statements: StatementResult[];
}

const BANK_REQUESTS_AT_ONCE = 4;

function without(record: Readonly<Record<string, string>>, key: string): Record<string, string> {
    return Object.fromEntries(Object.entries(record).filter(([other]) => other !== key));
}

export const useDataImportDraftStore = defineStore('dataImportDraft', () => {
    const step = ref<ImportStep>('files');
    const tables = shallowRef<readonly DraftTable[]>([]);
    const failures = shallowRef<readonly FileFailure[]>([]);
    const reading = ref(false);

    const known = shallowRef<KnownData | null>(null);
    const templates = shallowRef<readonly DataImportTemplate[]>([]);
    const banks = shallowRef<ReadonlyMap<string, BankChoice>>(new Map());
    const resolvingBanks = ref(false);

    const policy = ref<ExistingPolicy>('ignore');
    const policies = shallowRef<Readonly<Record<string, ExistingPolicy>>>({});
    const excluded = shallowRef<ReadonlySet<string>>(new Set());
    const edits = shallowRef<PlanChoices['edits']>({});

    const submitting = ref(false);
    const result = shallowRef<ImportResult | null>(null);

    let nextTableId = 1;
    /** Change à chaque remise à zéro : une lecture ou un envoi commencé avant ne touche plus à rien. */
    let session = 0;
    const askedBanks = new Set<string>();

    const plan = computed(() =>
        known.value
            ? buildPlan(
                  tables.value,
                  { ...known.value, banks: banks.value },
                  { policy: policy.value, policies: policies.value, excluded: excluded.value, edits: edits.value }
              )
            : null
    );

    /** Feuilles retenues, chacune avec ses colonnes obligatoires. */
    const columnsReady = computed(
        () => tables.value.some(({ mapping }) => mapping.type) && tables.value.every(({ mapping }) => missingFields(mapping).length === 0)
    );

    /** Une feuille attend un choix : type, colonne ou valeur non reconnus, colonne obligatoire absente. */
    const needsColumns = computed(() =>
        tables.value.some(
            ({ table, mapping, template }) =>
                !mapping.type ||
                missingFields(mapping).length > 0 ||
                unknownValues(table, mapping).some(({ field, text }) => mapping.values[field]?.[matchKey(text)] === undefined) ||
                (!template && columnsOf(table, mapping).length > Object.keys(mapping.columns).length)
        )
    );

    const hasDraft = computed(() => tables.value.length > 0 || result.value !== null);

    // ---- Fichiers -----------------------------------------------------------------------------

    /** Le même CSV, lu avec l'encodage et le séparateur d'un modèle. */
    function readAs(table: SourceTable, { encoding, separator }: Pick<StoredMapping, 'encoding' | 'separator'>): SourceTable {
        if (!table.bytes || (encoding === table.encoding && separator === table.separator)) return table;
        return { ...readCsvTable(table.bytes, table.name, { encoding, separator }), id: table.id };
    }

    /** Première lecture d'une feuille : un modèle enregistré qui lui va, sinon les en-têtes reconnus. */
    function propose(source: SourceTable): Omit<DraftTable, 'fileName'> {
        for (const { publicId, name, isActive, dataMapping } of templates.value) {
            const stored = isActive ? parseStoredMapping(dataMapping) : null;
            if (!stored) continue;
            try {
                const table = readAs(source, stored);
                const mapping = applyStoredMapping(table, stored);
                if (mapping) return { table, mapping, template: { publicId, name } };
            } catch (error: unknown) {
                if (!(error instanceof DataFileError)) throw error;
            }
        }
        return { table: source, mapping: detectMapping(source), template: null };
    }

    /** Données et modèles de l'utilisateur, relus à chaque nouvel import. */
    async function prepare(): Promise<void> {
        if (known.value) return;
        const [data, saved] = await Promise.all([
            loadKnownData(),
            dataTemplatesApi.list().then(
                ({ items }) => items ?? [],
                () => []
            )
        ]);
        known.value = data;
        templates.value = saved;
    }

    async function addFiles(files: readonly File[]): Promise<void> {
        const current = session;
        reading.value = true;
        failures.value = [];
        try {
            await prepare();
            for (const file of files) {
                try {
                    const { name, tables: found } = await readDataFile(file);
                    if (current !== session) return;
                    const added = found
                        .filter((table) => table.kind !== 'excel' || !isHelpSheet(table.name))
                        .map((table): DraftTable => ({ fileName: name, ...propose({ ...table, id: nextTableId++ }) }));
                    tables.value = [...tables.value.filter((item) => item.fileName !== name), ...added];
                } catch (error: unknown) {
                    if (!(error instanceof DataFileError)) throw error;
                    failures.value = [...failures.value, { fileName: file.name, error }];
                }
            }
        } finally {
            if (current === session) reading.value = false;
        }
    }

    function removeFile(fileName: string) {
        tables.value = tables.value.filter((item) => item.fileName !== fileName);
        failures.value = failures.value.filter((item) => item.fileName !== fileName);
        if (!tables.value.length) step.value = 'files';
    }

    // ---- Colonnes -----------------------------------------------------------------------------

    function change(id: number, update: (item: DraftTable) => Partial<DraftTable>) {
        tables.value = tables.value.map((item) => (item.table.id === id ? { ...item, template: null, ...update(item) } : item));
    }

    function changeMapping(id: number, update: (mapping: TableMapping) => Partial<TableMapping>) {
        change(id, ({ mapping }) => ({ mapping: { ...mapping, ...update(mapping) } }));
    }

    function setType(id: number, type: DataType | null) {
        change(id, ({ table, mapping }) => ({
            mapping: type ? mappingFor(table, type) : { ...emptyMapping(), headerRow: mapping.headerRow }
        }));
    }

    function setHeaderRow(id: number, headerRow: number | null) {
        change(id, ({ table, mapping }) => ({
            mapping: mapping.type ? { ...mapping, ...pickColumns(mappingFor(table, mapping.type, headerRow)) } : { ...mapping, headerRow }
        }));
    }

    function pickColumns({ headerRow, columns }: TableMapping): Pick<TableMapping, 'headerRow' | 'columns'> {
        return { headerRow, columns };
    }

    /** Une colonne ne sert qu'à un champ : la choisir ailleurs l'enlève au précédent. */
    function setColumn(id: number, field: string, column: number | null) {
        changeMapping(id, ({ columns }) => {
            const next = Object.fromEntries(Object.entries(columns).filter(([key, index]) => key !== field && index !== column));
            return { columns: column === null ? next : { ...next, [field]: column } };
        });
    }

    function setDefault(id: number, field: string, value: string) {
        changeMapping(id, ({ defaults }) => {
            const others = without(defaults, field);
            return { defaults: value ? { ...others, [field]: value } : others };
        });
    }

    /** Sens d'un texte du fichier que la liste ne connaît pas ; `null` : à choisir, `''` : laisser vide. */
    function setValue(id: number, field: string, text: string, value: string | null) {
        changeMapping(id, ({ values }) => {
            const others = without(values[field] ?? {}, matchKey(text));
            return { values: { ...values, [field]: value === null ? others : { ...others, [matchKey(text)]: value } } };
        });
    }

    function setFormat(id: number, format: Partial<Pick<TableMapping, 'dateFormat' | 'decimalSeparator'>>) {
        changeMapping(id, () => format);
    }

    /** Relit un CSV avec un autre encodage ou séparateur. */
    function rereadCsv(id: number, options: { encoding: string | null; separator: string | null }) {
        change(id, ({ table, mapping }) => {
            const read = readAs(table, options);
            return { table: read, mapping: mapping.type ? mappingFor(read, mapping.type) : detectMapping(read) };
        });
    }

    async function saveTemplate(id: number, name: string): Promise<void> {
        const item = tables.value.find(({ table }) => table.id === id);
        if (!item?.mapping.type) return;
        const saved = await dataTemplatesApi.create(name, toStoredMapping(item.table, { ...item.mapping, type: item.mapping.type }));
        templates.value = [...templates.value, saved];
        change(id, () => ({ template: { publicId: saved.publicId, name: saved.name } }));
    }

    // ---- Revue --------------------------------------------------------------------------------

    /** Banques des feuilles, corrections comprises : leur nom, leur BIC, ou le numéro de clearing de l'IBAN d'un compte. */
    function bankTexts(): string[] {
        const texts = new Set<string>();
        for (const { table, mapping } of tables.value) {
            if (!mapping.type) continue;
            for (const field of fieldsOf(mapping.type)) {
                const isAccountIban = mapping.type === 'account' && field.kind === 'iban';
                if (field.kind !== 'bank' && !isAccountIban) continue;
                for (const row of dataRows(table, mapping)) {
                    const edited = edits.value[`${table.id}:${row.rowNumber}`]?.[field.key];
                    const column = mapping.columns[field.key];
                    const text = (edited ?? (column === undefined ? '' : (cellAt(row, column) ?? ''))).trim();
                    const bank = isAccountIban ? iidOfIban(text) : text;
                    if (bank) texts.add(bank);
                }
            }
        }
        return [...texts];
    }

    async function resolveBanks(): Promise<void> {
        const current = session;
        const tiers = known.value?.tier ?? [];
        const pending = bankTexts().filter((text) => !askedBanks.has(matchKey(text)));
        if (!pending.length) return;
        resolvingBanks.value = true;
        try {
            const found = new Map(banks.value);
            while (pending.length) {
                await Promise.all(
                    pending.splice(0, BANK_REQUESTS_AT_ONCE).map(async (text) => {
                        const key = matchKey(text);
                        askedBanks.add(key);
                        // Référentiel injoignable : la banque reste « inconnue », et sera redemandée.
                        const bank = await resolveBank(text, tiers).catch(() => {
                            askedBanks.delete(key);
                            return null;
                        });
                        if (bank) found.set(key, bank);
                    })
                );
            }
            if (current === session) banks.value = found;
        } finally {
            if (current === session) resolvingBanks.value = false;
        }
    }

    async function openReview(): Promise<void> {
        step.value = 'review';
        await resolveBanks();
    }

    function setLinePolicy(id: string, value: ExistingPolicy) {
        policies.value = { ...policies.value, [id]: value };
    }

    /** Une décision générale remplace celles prises ligne par ligne. */
    function setPolicy(value: ExistingPolicy) {
        policy.value = value;
        policies.value = {};
    }

    function setExcluded(ids: readonly string[], value: boolean) {
        const next = new Set(excluded.value);
        for (const id of ids) {
            if (value) next.add(id);
            else next.delete(id);
        }
        excluded.value = next;
    }

    async function correct(id: string, texts: Readonly<Record<string, string>>): Promise<void> {
        edits.value = { ...edits.value, [id]: { ...edits.value[id], ...texts } };
        await resolveBanks();
    }

    // ---- Envoi --------------------------------------------------------------------------------

    /** Nom de l'import dans l'historique. */
    const sourceName = computed(() =>
        [...new Set(tables.value.filter(({ mapping }) => mapping.type).map((item) => item.fileName))].join(', ')
    );

    function setOutcome(index: number, outcome: StatementOutcome) {
        if (!result.value) return;
        const statements = result.value.statements.map((item, at) => (at === index ? { ...item, outcome } : item));
        result.value = { ...result.value, statements };
    }

    async function sendStatement(index: number): Promise<void> {
        const current = session;
        const target = result.value?.statements[index];
        if (!result.value || !target) return;
        const outcome = await importStatement(target.batch, target.accountPublicId, result.value.dataImport.publicId, sourceName.value);
        if (current === session) setOutcome(index, outcome);
    }

    /** Enregistre tout. Les éléments passent en une fois ; un relevé qui échoue ensuite peut être renvoyé seul. */
    async function submit(): Promise<void> {
        const current = session;
        const accepted = plan.value;
        if (!accepted || submitting.value) return;
        submitting.value = true;
        try {
            const { import: dataImport, created } = await applyElements(accepted, sourceName.value, known.value?.stored).catch(
                async (error: unknown) => {
                    // Réponse perdue en route, ou données changées ailleurs : un nouvel essai repart de ce qui existe vraiment.
                    const data = await loadKnownData().catch(() => null);
                    if (data && current === session) known.value = data;
                    throw error;
                }
            );
            if (current !== session) return;
            const createdIds = new Map(created.map((item) => [`ref:${item.ref}`, item.publicId]));
            result.value = {
                dataImport,
                statements: accepted.transactions.map((batch) => ({
                    batch,
                    accountPublicId: createdIds.get(batch.accountPublicId) ?? batch.accountPublicId,
                    outcome: null
                }))
            };
            step.value = 'result';
            for (let index = 0; index < accepted.transactions.length; index++) await sendStatement(index);
        } finally {
            if (current === session) submitting.value = false;
        }
    }

    /**
     * Reprend un relevé en échec. S'il est déjà envoyé, il ne reste qu'à le valider ; un verrou de période remonte alors à
     * l'écran, qui demande confirmation puis rappelle avec `unlockPeriod`.
     */
    async function retryStatement(index: number, unlockPeriod = false): Promise<void> {
        const current = session;
        const target = result.value?.statements[index];
        if (!target || submitting.value) return;
        submitting.value = true;
        try {
            const sent = target.outcome;
            if (sent?.importPublicId) {
                const created = await commitStatement(sent.importPublicId, target.accountPublicId, unlockPeriod);
                if (current === session) setOutcome(index, { ...sent, state: 'done', created, message: null, locked: false });
            } else await sendStatement(index);
        } finally {
            if (current === session) submitting.value = false;
        }
    }

    function setRevertedImport(dataImport: DataImport) {
        if (result.value?.dataImport.publicId === dataImport.publicId) result.value = { ...result.value, dataImport };
    }

    function reset() {
        session += 1;
        step.value = 'files';
        tables.value = [];
        failures.value = [];
        reading.value = false;
        known.value = null;
        templates.value = [];
        banks.value = new Map();
        askedBanks.clear();
        resolvingBanks.value = false;
        policy.value = 'ignore';
        policies.value = {};
        excluded.value = new Set();
        edits.value = {};
        submitting.value = false;
        result.value = null;
    }

    // Le contenu d'un fichier ne survit pas à la session qui l'a ouvert.
    watch(() => useAuthStore().user?.userPublicId, reset);

    return {
        step,
        tables,
        failures,
        reading,
        known,
        templates,
        resolvingBanks,
        policy,
        policies,
        excluded,
        edits,
        plan,
        columnsReady,
        needsColumns,
        hasDraft,
        submitting,
        result,
        addFiles,
        removeFile,
        setType,
        setHeaderRow,
        setColumn,
        setDefault,
        setValue,
        setFormat,
        rereadCsv,
        saveTemplate,
        openReview,
        setPolicy,
        setLinePolicy,
        setExcluded,
        correct,
        submit,
        retryStatement,
        setRevertedImport,
        reset
    };
});
