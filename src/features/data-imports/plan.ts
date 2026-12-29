/**
 * Plan d'un import de données : ce que chaque ligne du fichier va créer, modifier ou laisser tel quel. Il est calculé
 * sur l'appareil, sans rien enregistrer, et recalculé en entier à chaque choix de l'utilisateur.
 */
import type { CategoryFormFields } from '@/features/categories/payload';
import type { CategoryType } from '@/features/categories/types';
import { DEFINITIONS, fieldsOf, insteadOf, type AnyField } from '@/features/data-imports/definitions';
import type { AnyDefinition, BuildResult } from '@/features/data-imports/definitions/definition';
import { emptyTransactionForm, type TransactionForm } from '@/features/data-imports/definitions/transactions';
import {
    matchKey,
    splitCategoryPath,
    World,
    type ElementOf,
    type KnownData,
    type LinkHint
} from '@/features/data-imports/definitions/world';
import { FlexibleCategories } from '@/features/data-imports/flexible-categories';
import { dataRows, formatOf, type TableMapping } from '@/features/data-imports/mapping';
import type { SourceTable } from '@/features/data-imports/reading/table';
import {
    DATA_TYPES,
    ELEMENT_TYPES,
    type DataType,
    type ElementType,
    type ExistingPolicy,
    type FieldValue,
    type Message,
    type PlanIssue
} from '@/features/data-imports/types';
import { readValue, type ValueFormat } from '@/features/data-imports/values';
import { cellAt, type ImportRow } from '@/features/imports/reading/csv';
import { isCipher } from '@/features/vault/crypto';

export interface PlanSource {
    table: SourceTable;
    mapping: TableMapping;
}

/** Ce que l'utilisateur a décidé pendant la revue. Une ligne y est désignée par `PlanLine.id`. */
export interface PlanChoices {
    policy: ExistingPolicy;
    policies: Readonly<Record<string, ExistingPolicy>>;
    excluded: ReadonlySet<string>;
    /** Texte corrigé, par ligne puis par champ. */
    edits: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

export type LineStatus = 'new' | 'update' | 'present' | 'error' | 'excluded';

/** Un lien y est donné par le nom de son élément. */
export interface FieldChange {
    field: string;
    before: FieldValue;
    after: FieldValue;
}

export interface PlanLine {
    id: string;
    type: DataType;
    /** Feuille et numéro de ligne ; `null` : élément créé parce que d'autres lignes le citent. */
    source: { table: number; row: number } | null;
    title: string;
    status: LineStatus;
    issues: PlanIssue[];
    changes: FieldChange[];
    /** Texte de chaque champ, tel qu'écrit dans le fichier ou corrigé. */
    texts: Record<string, string>;
    /** L'élément est déjà dans Spendup. */
    existing: boolean;
    /** Son nom dans Spendup, si le fichier l'appelle autrement. */
    knownAs: string;
    /** Nombre de lignes qui citent un élément créé pour elles. */
    citedBy: number;
}

/** Écriture demandée à l'API. Dans les corps, `ref:<ref>` désigne l'élément créé par l'opération qui porte ce `ref`. */
export interface PlanOperation {
    type: ElementType;
    ref: string | null;
    publicId: string | null;
    payload: object;
    /** Modification : corps qui remet l'élément dans son état d'avant. */
    previous: object | null;
}

export interface PlannedTransaction {
    date: string;
    valueDate: string;
    label: string;
    amount: number;
    category: string;
    tier: string;
    paymentMethod: string;
}

/** Transactions d'un même compte, confiées ensemble à l'import de relevés. */
export interface TransactionBatch {
    accountPublicId: string;
    accountName: string;
    rows: PlannedTransaction[];
}

export interface ImportPlan {
    lines: PlanLine[];
    operations: PlanOperation[];
    transactions: TransactionBatch[];
}

const PENDING_PREFIX = 'ref:';

/**
 * Ordre d'écriture : chaque type ne cite que des types placés avant lui. Les tiers passent avant les comptes : créer un
 * compte crée le tiers de sa banque, ou complète celui du même nom, et le fichier peut aussi le décrire.
 */
const WRITE_ORDER: readonly ElementType[] = [...new Set<ElementType>(['category', 'tag', 'tier', ...ELEMENT_TYPES])];

/** Lignes d'un relevé acceptées par l'API : au-delà, le compte est servi en plusieurs relevés. */
const STATEMENT_MAX_ROWS = 2000;

function inStatements(batch: TransactionBatch): TransactionBatch[] {
    return Array.from({ length: Math.ceil(batch.rows.length / STATEMENT_MAX_ROWS) }, (_, part) => ({
        ...batch,
        rows: batch.rows.slice(part * STATEMENT_MAX_ROWS, (part + 1) * STATEMENT_MAX_ROWS)
    }));
}

interface Entry {
    line: PlanLine;
    mapping: TableMapping;
    format: ValueFormat;
}

interface Filled {
    /** Champs remplis par le fichier. */
    written: Set<string>;
    /** Les mêmes, et ceux remplis par une valeur par défaut. */
    given: Set<string>;
}

function isEmpty(value: FieldValue): boolean {
    return value.length === 0;
}

function sameValue(field: AnyField, a: FieldValue, b: FieldValue): boolean {
    if (typeof a !== 'string' || typeof b !== 'string') {
        return a.length === b.length && [...a].every((value) => b.includes(value));
    }
    if (field.kind === 'amount' || field.kind === 'number') return a !== '' && b !== '' && Number(a) === Number(b);
    if (field.kind === 'text') return a.trim() === b.trim();
    return a.replace(/\s/g, '').toLowerCase() === b.replace(/\s/g, '').toLowerCase();
}

function issue(level: PlanIssue['level'], field: string | null, key: string, params?: Message['params']): PlanIssue {
    return { level, field, message: { key: `dataImport.issues.${key}`, ...(params ? { params } : {}) } };
}

function hasError(line: PlanLine): boolean {
    return line.issues.some((item) => item.level === 'error');
}

class Planner {
    private readonly world: World;
    private readonly flexible: FlexibleCategories;
    private readonly lines = new Map<DataType, PlanLine[]>();
    private readonly operations = new Map<ElementType, PlanOperation[]>();
    private readonly batches = new Map<string, TransactionBatch>();
    /** Éléments cités mais que l'import ne crée pas : leur ligne est exclue ou en erreur. */
    private readonly refused = new Set<string>();
    /** Élément → première ligne qui le désigne. */
    private readonly designated = new Map<string, PlanLine>();
    private readonly automatic = new Map<string, PlanLine>();
    private nextRef = 1;

    constructor(
        known: KnownData,
        private readonly choices: PlanChoices
    ) {
        this.world = new World(known);
        this.flexible = new FlexibleCategories(this.world);
    }

    run(sources: readonly PlanSource[]): ImportPlan {
        for (const type of WRITE_ORDER) {
            const entries = this.entriesOf(type, sources);
            // Une catégorie principale est lue avant ses sous-catégories, quel que soit l'ordre du fichier.
            if (type === 'category') entries.sort((a, b) => Number(!!a.line.texts.parentPublicId) - Number(!!b.line.texts.parentPublicId));
            for (const entry of entries) this.planElement(type, entry);
        }
        for (const entry of this.entriesOf('transaction', sources)) this.planTransaction(entry);
        return {
            lines: DATA_TYPES.flatMap((type) => this.lines.get(type) ?? []),
            operations: WRITE_ORDER.flatMap((type) => this.operations.get(type) ?? []),
            transactions: [...this.batches.values()].flatMap(inStatements)
        };
    }

    // ---- Lignes du fichier --------------------------------------------------------------------

    private entriesOf(type: DataType, sources: readonly PlanSource[]): Entry[] {
        return sources
            .filter((source) => source.mapping.type === type)
            .flatMap(({ table, mapping }) => {
                const format = formatOf(table, mapping);
                return dataRows(table, mapping).map((row) => ({ line: this.addLine(type, table, mapping, row), mapping, format }));
            });
    }

    private addLine(type: DataType, table: SourceTable, mapping: TableMapping, row: ImportRow): PlanLine {
        const id = `${table.id}:${row.rowNumber}`;
        const edits = this.choices.edits[id] ?? {};
        const texts: Record<string, string> = {};
        for (const field of fieldsOf(type)) {
            const column = mapping.columns[field.key];
            const text = (edits[field.key] ?? (column === undefined ? '' : (cellAt(row, column) ?? ''))).trim();
            if (text) texts[field.key] = text;
        }
        const path = type === 'category' && !texts.parentPublicId ? splitCategoryPath(texts.name ?? '') : null;
        if (path) Object.assign(texts, { name: path.name, parentPublicId: path.parent });
        return this.push({
            id,
            type,
            source: { table: table.id, row: row.rowNumber },
            title: texts[fieldsOf(type)[type === 'transaction' ? 1 : 0].key] ?? '',
            status: 'error',
            issues: [],
            changes: [],
            texts,
            existing: false,
            knownAs: '',
            citedBy: 0
        });
    }

    private push(line: PlanLine): PlanLine {
        const list = this.lines.get(line.type);
        if (list) list.push(line);
        else this.lines.set(line.type, [line]);
        return line;
    }

    /** Remplit un formulaire à partir d'une ligne, dans l'ordre des champs : un lien peut dépendre des précédents. */
    private fill<Form>(entry: Entry, form: Form, hintFor: (field: string) => LinkHint): Filled {
        const { line, mapping, format } = entry;
        const filled: Filled = { written: new Set(), given: new Set() };
        for (const field of fieldsOf(line.type)) {
            const text = line.texts[field.key];
            const value = text ? this.read(line, field, text, format, mapping.values[field.key], hintFor(field.key)) : '';
            if (!isEmpty(value)) {
                field.set(form, value);
                filled.written.add(field.key);
                filled.given.add(field.key);
            } else if (!text && mapping.defaults[field.key]) {
                field.set(form, mapping.defaults[field.key]);
                filled.given.add(field.key);
            }
        }
        return filled;
    }

    private read(
        line: PlanLine,
        field: AnyField,
        text: string,
        format: ValueFormat,
        aliases: Readonly<Record<string, string>> | undefined,
        hint: LinkHint
    ): FieldValue {
        const read = readValue(field, text, format, aliases);
        if (!read.ok) {
            line.issues.push({ level: 'error', field: field.key, message: read.message });
            return '';
        }
        if (read.ignored) line.issues.push({ level: 'warning', field: field.key, message: read.ignored });
        if (!field.link) return read.value;
        const { link } = field;
        const names = typeof read.value === 'string' ? [read.value] : read.value;
        const ids = names.map((name) => this.link(line, field, link, name, hint)).filter((id): id is string => id !== null);
        return field.kind === 'links' ? ids : (ids[0] ?? '');
    }

    private checkRequired(line: PlanLine, given: ReadonlySet<string>): void {
        const instead = insteadOf(line.type);
        for (const field of fieldsOf(line.type)) {
            if (!field.required || given.has(field.key) || instead[field.key]?.some((key) => given.has(key))) continue;
            if (line.issues.some((item) => item.field === field.key)) continue;
            line.issues.push(issue('error', field.key, 'required'));
        }
    }

    // ---- Éléments -----------------------------------------------------------------------------

    private planElement(type: ElementType, entry: Entry): void {
        const { line } = entry;
        if (this.choices.excluded.has(line.id)) {
            line.status = 'excluded';
            this.refuse(type, line.title);
            return;
        }
        const definition = DEFINITIONS[type];
        const form = definition.emptyForm(this.world);
        const { written, given } = this.fill(entry, form, (field) => definition.hint?.(form, field) ?? {});
        definition.complete?.(form, given, this.world);
        line.title = definition.title(form).trim() || line.title;

        const item = definition.title(form).trim() ? definition.find(form, given, this.world) : null;
        if (item) {
            const name = definition.title(definition.toForm(item, this.world));
            if (matchKey(name) !== matchKey(line.title)) line.knownAs = name;
            this.world.alias(type, line.title, item as ElementOf[ElementType]);
        }
        const first = item ? this.designated.get(item.publicId) : undefined;
        if (first) {
            line.status = 'present';
            line.issues = [issue('warning', null, 'duplicateRow', { row: first.source?.row ?? 0 })];
            return;
        }
        if (item) {
            this.designated.set(item.publicId, line);
            this.planExisting(type, definition, line, form, item, written);
            return;
        }

        this.checkRequired(line, given);
        if (type === 'category' && given.has('type')) {
            const { parentPublicId, type: childType } = form as CategoryFormFields;
            if (parentPublicId) this.flexible.use(parentPublicId, childType);
        }
        const publicId = this.create(type, definition, line, form);
        if (!publicId) this.refuse(type, line.title);
        else if (type === 'category' && !given.has('type')) this.watch(publicId, form as CategoryFormFields);
    }

    /** @returns L'identifiant provisoire du nouvel élément, ou `null` si la ligne est refusée. */
    private create(type: ElementType, definition: AnyDefinition, line: PlanLine, form: unknown): string | null {
        const built = hasError(line) ? null : definition.build(form, null, this.world);
        if (!built?.ok) {
            if (built) this.report(line, definition, built);
            line.status = 'error';
            return null;
        }
        const ref = String(this.nextRef++);
        const publicId = `${PENDING_PREFIX}${ref}`;
        this.world.put(type, definition.result(form, publicId, null, this.world) as ElementOf[ElementType]);
        this.operate({ type, ref, publicId: null, payload: built.payload, previous: null });
        this.designated.set(publicId, line);
        line.status = 'new';
        return publicId;
    }

    private planExisting(
        type: ElementType,
        definition: AnyDefinition,
        line: PlanLine,
        form: unknown,
        item: { publicId: string },
        written: ReadonlySet<string>
    ): void {
        line.existing = true;
        const policy = this.choices.policies[line.id] ?? this.choices.policy;
        if (policy === 'ignore') {
            line.status = 'present';
            line.issues = [];
            return;
        }
        const next = definition.toForm(item, this.world);
        const [titleField] = definition.fields;
        for (const field of definition.fields) {
            if (field.fixed || !written.has(field.key)) continue;
            const before = field.get(next);
            const after = field.get(form);
            // Champ du coffre illisible sur cet appareil : sa valeur ne peut pas être comparée, elle reste.
            if (typeof before === 'string' && isCipher(before)) continue;
            if (sameValue(field, before, after) || (policy === 'fill' && !isEmpty(before))) continue;
            // « epicerie » désigne « Épicerie » : le fichier ne la renomme pas.
            if (field === titleField && matchKey(String(before)) === matchKey(String(after))) continue;
            field.set(next, after);
            line.changes.push({ field: field.key, before: this.shown(field, before), after: this.shown(field, after) });
        }
        if (!line.changes.length) {
            line.status = 'present';
            line.issues = [];
            return;
        }
        const settled = new Set(definition.fields.filter((field) => !isEmpty(field.get(next))).map((field) => field.key));
        definition.complete?.(next, settled, this.world);
        const built = hasError(line) ? null : definition.build(next, item, this.world);
        if (!built?.ok) {
            if (built) this.report(line, definition, built);
            line.status = 'error';
            return;
        }
        const previous = definition.build(definition.toForm(item, this.world), item, this.world);
        this.operate({
            type,
            ref: null,
            publicId: item.publicId,
            payload: built.payload,
            previous: previous.ok ? previous.payload : null
        });
        this.world.put(type, definition.result(next, item.publicId, item, this.world) as ElementOf[ElementType]);
        line.status = 'update';
    }

    private operate(operation: PlanOperation): void {
        const list = this.operations.get(operation.type);
        if (list) list.push(operation);
        else this.operations.set(operation.type, [operation]);
    }

    private report(line: PlanLine, definition: AnyDefinition, built: Extract<BuildResult, { ok: false }>): void {
        line.issues.push({
            level: 'error',
            field: built.field ?? null,
            message: built.message ?? { key: `${definition.errors}.${built.code}` }
        });
    }

    private shown(field: AnyField, value: FieldValue): FieldValue {
        const { link } = field;
        if (!link) return value;
        return typeof value === 'string' ? value && this.world.nameOf(link, value) : value.map((id) => this.world.nameOf(link, id));
    }

    private refuse(type: ElementType, name: string): void {
        if (name) this.refused.add(`${type}|${matchKey(name)}`);
    }

    /** Le type d'une catégorie que le fichier ne précise pas suit l'usage qui en est fait. */
    private watch(publicId: string, form: CategoryFormFields): void {
        const operation = this.operations.get('category')?.at(-1);
        if (!operation) return;
        this.flexible.add(publicId, form, (payload) => {
            operation.payload = payload;
        });
    }

    // ---- Liens --------------------------------------------------------------------------------

    /** Relie un nom à son élément, ou prépare sa création. `null` : le champ reste vide, et la ligne dit pourquoi. */
    private link(line: PlanLine, field: AnyField, type: ElementType, name: string, hint: LinkHint): string | null {
        const found = this.world.find(type, name, hint);
        const level = field.required || field.strict ? 'error' : 'warning';
        if ('id' in found) return this.accept(line, field, type, found.id, name, hint);
        if (found.problem === 'ambiguous') {
            line.issues.push(issue(level, field.key, 'linkAmbiguous', { value: name }));
            return null;
        }
        const refused = this.refused.has(`${type}|${matchKey(splitCategoryPath(name)?.name ?? name)}`);
        const canCreate = type === 'category' || type === 'tag' || type === 'tier';
        if (refused || !canCreate) {
            line.issues.push(issue(level, field.key, refused ? 'linkRefused' : 'linkMissing', { value: name }));
            return null;
        }
        const publicId = this.createCited(line, field, type, name, hint);
        if (publicId) return this.accept(line, field, type, publicId, name, hint);
        // Une catégorie parente refusée a déjà laissé son message.
        if (!line.issues.some((item) => item.field === field.key))
            line.issues.push(issue(level, field.key, 'linkRefused', { value: name }));
        return null;
    }

    private accept(line: PlanLine, field: AnyField, type: ElementType, publicId: string, name: string, hint: LinkHint): string | null {
        if (type === 'category' && hint.categoryType && !this.fits(publicId, hint.categoryType)) {
            const level = field.strict ? 'error' : 'warning';
            const key = hint.categoryType === 'revenu' ? 'categoryNotIncome' : 'categoryNotExpense';
            line.issues.push(issue(level, field.key, key, { value: name }));
            return null;
        }
        const cited = this.automatic.get(publicId);
        if (cited) cited.citedBy++;
        return publicId;
    }

    /** La catégorie accepte-t-elle ce sens ? Une catégorie encore à créer s'y adapte si elle le peut. */
    private fits(publicId: string, type: CategoryType): boolean {
        if (type === 'mixte') return true;
        this.flexible.use(publicId, type);
        const category = this.world.categoryById(publicId);
        return !!category && (category.type === type || category.type === 'mixte');
    }

    /** Une catégorie, un tag ou un tiers cité mais inconnu est créé avec son seul nom. */
    private createCited(line: PlanLine, field: AnyField, type: ElementType, name: string, hint: LinkHint): string | null {
        const path = type === 'category' ? splitCategoryPath(name) : null;
        const parentPublicId = path ? this.link(line, field, 'category', path.parent, {}) : '';
        if (parentPublicId === null) return null;

        const definition = DEFINITIONS[type];
        const texts: Record<string, string> = { name: path?.name ?? name.trim() };
        if (path) texts.parentPublicId = path.parent;
        const created = this.push({
            id: `auto:${type}:${matchKey(name)}`,
            type,
            source: null,
            title: texts.name,
            status: 'error',
            issues: [],
            changes: [],
            texts,
            existing: false,
            knownAs: '',
            citedBy: 0
        });
        if (this.choices.excluded.has(created.id)) {
            created.status = 'excluded';
            this.refuse(type, created.title);
            return null;
        }
        const form = definition.emptyForm(this.world);
        const given = new Set(['name']);
        for (const key of Object.keys(texts)) {
            const target = definition.fields.find((item) => item.key === key);
            target?.set(form, key === 'parentPublicId' ? parentPublicId : texts[key]);
            given.add(key);
        }
        if (type === 'category' && !path && hint.categoryType && hint.categoryType !== 'mixte') {
            (form as CategoryFormFields).type = hint.categoryType;
        }
        definition.complete?.(form, given, this.world);
        const publicId = this.create(type, definition, created, form);
        if (!publicId) {
            this.refuse(type, created.title);
            return null;
        }
        this.automatic.set(publicId, created);
        if (type === 'category') this.watch(publicId, form as CategoryFormFields);
        return publicId;
    }

    // ---- Transactions -------------------------------------------------------------------------

    private planTransaction(entry: Entry): void {
        const { line } = entry;
        if (this.choices.excluded.has(line.id)) {
            line.status = 'excluded';
            return;
        }
        const form = emptyTransactionForm();
        const { given } = this.fill(entry, form, (field) => {
            if (field === 'paymentMethodPublicId') return { accountPublicId: form.accountPublicId };
            const amount = signedAmount(form);
            return field === 'categoryPublicId' && amount ? { categoryType: amount < 0 ? 'depense' : 'revenu' } : {};
        });
        this.checkRequired(line, given);

        const amount = signedAmount(form);
        const account = this.world.data.account.find((item) => item.publicId === form.accountPublicId);
        const label = form.label || (form.tierPublicId ? this.world.nameOf('tier', form.tierPublicId) : '');
        line.title = label || line.title;
        if (form.date > this.world.data.today) line.issues.push(issue('error', 'date', 'dateFuture'));
        if (amount === 0 && !hasError(line)) line.issues.push(issue('error', given.has('amount') ? 'amount' : 'debit', 'amountZero'));
        if (account && form.currency && form.currency !== account.currency) {
            line.issues.push(issue('error', 'currency', 'currencyMismatch', { value: form.currency, currency: account.currency }));
        }
        if (form.valueDate && form.valueDate < form.date) {
            line.issues.push(issue('warning', 'valueDate', 'valueDateIgnored'));
            form.valueDate = '';
        }
        if (hasError(line) || !account) return;

        line.status = 'new';
        const batch = this.batches.get(account.publicId) ?? { accountPublicId: account.publicId, accountName: account.name, rows: [] };
        this.batches.set(account.publicId, batch);
        batch.rows.push({
            date: form.date,
            valueDate: form.valueDate,
            label,
            amount,
            category: form.categoryPublicId ? this.world.nameOf('category', form.categoryPublicId) : '',
            tier: form.tierPublicId ? this.world.nameOf('tier', form.tierPublicId) : '',
            paymentMethod: form.paymentMethodPublicId ? this.world.nameOf('paymentMethod', form.paymentMethodPublicId) : ''
        });
    }
}

/** Montant signé d'une ligne : une seule colonne, ou une colonne par sens. */
function signedAmount(form: TransactionForm): number {
    if (form.amount) return Number(form.amount);
    const cents = Math.round(Math.abs(Number(form.credit)) * 100) - Math.round(Math.abs(Number(form.debit)) * 100);
    return cents / 100;
}

export function buildPlan(sources: readonly PlanSource[], known: KnownData, choices: PlanChoices): ImportPlan {
    return new Planner(known, choices).run(sources);
}
