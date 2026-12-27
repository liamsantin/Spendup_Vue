/**
 * Correspondance entre les colonnes d'une feuille et les champs d'un type de donnée : proposée d'après les en-têtes,
 * corrigée par l'utilisateur, gardée dans un modèle s'il le veut.
 */
import { fieldsOf, insteadOf, TYPE_NAMES, type AnyField } from '@/features/data-imports/definitions';
import { matchKey } from '@/features/data-imports/definitions/world';
import type { SourceTable } from '@/features/data-imports/reading/table';
import { DATA_TYPES, isDataType, type DataType, type FieldKind } from '@/features/data-imports/types';
import { readChoice, readValue, splitList, type ValueFormat } from '@/features/data-imports/values';
import { cellAt, rowIsBlank, type ImportRow } from '@/features/imports/reading/csv';

export interface TableMapping {
    /** `null` : la feuille est laissée de côté. */
    type: DataType | null;
    /** Rang de la ligne d'en-tête dans `rows` ; `null` : la feuille n'en a pas. */
    headerRow: number | null;
    /** Champ → colonne. */
    columns: Record<string, number>;
    /** Champ → texte du fichier (`matchKey`) → valeur ; `''` : laisser vide. */
    values: Record<string, Record<string, string>>;
    /** Champ → valeur des lignes qui n'en ont pas. */
    defaults: Record<string, string>;
    dateFormat: string | null;
    decimalSeparator: '.' | ',' | null;
}

/** Une ligne d'en-tête est cherchée parmi les premières lignes : beaucoup d'exports commencent par un titre. */
const HEADER_SEARCH_ROWS = 20;

interface HeaderMatch {
    key: string;
    /** L'en-tête est l'un des libellés du champ, et non une autre façon de le dire. */
    exact: boolean;
}

const headerLookups = new Map<DataType, ReadonlyMap<string, readonly HeaderMatch[]>>();

function headerLookup(type: DataType): ReadonlyMap<string, readonly HeaderMatch[]> {
    let lookup = headerLookups.get(type);
    if (!lookup) {
        const built = new Map<string, HeaderMatch[]>();
        const add = (text: string, key: string, exact: boolean) => {
            const header = matchKey(text);
            const known = built.get(header) ?? [];
            if (header && !known.some((match) => match.key === key)) built.set(header, [...known, { key, exact }]);
        };
        for (const field of fieldsOf(type)) for (const label of field.labels) add(label, field.key, true);
        for (const field of fieldsOf(type)) for (const text of field.also ?? []) add(text, field.key, false);
        headerLookups.set(type, built);
        lookup = built;
    }
    return lookup;
}

/** « Montant (CHF) * » : ce qui suit le nom de la colonne ne l'empêche pas d'être reconnue. */
function headerForms(header: string): string[] {
    const bare = header.replace(/[([].*$/, '');
    return [header, bare, bare.replace(/\b(en |in )?(chf|eur|usd|gbp|fr)\b\.?\s*$/i, '')].map(matchKey).filter(Boolean);
}

const VALUES_CHECKED = 10;
const NO_FORMAT: ValueFormat = { dateFormat: null, decimalSeparator: null, excel: true };

/** Les premières valeurs de la colonne vont-elles à ce champ ? Une colonne vide va à tous. */
function holdsValuesOf(field: AnyField, table: SourceTable, headerRow: number, column: number): boolean {
    let checked = 0;
    for (const row of table.rows.slice(headerRow + 1, headerRow + 1 + VALUES_CHECKED)) {
        const text = cellAt(row, column)?.trim();
        if (!text) continue;
        checked++;
        const read = readValue(field, text, NO_FORMAT);
        if (read.ok && !read.ignored) return true;
    }
    return checked === 0;
}

interface Assignment {
    columns: Record<string, number>;
    /** Somme des certitudes : 1 par colonne reconnue sans aucun doute. */
    certainty: number;
}

const SIMILAR_HEADER = 0.7;
const FOREIGN_VALUES = 0.3;
/** Une cellule quelconque va à ces champs : elle ne dit rien de la colonne. */
const ANY_VALUE: readonly FieldKind[] = ['text', 'iban', 'bank', 'link', 'links'];

/** Les libellés exacts d'abord ; une autre écriture ne prend que les champs restants, et si ses valeurs lui vont. */
function assignColumns(type: DataType, table: SourceTable, headerRow: number): Assignment {
    const lookup = headerLookup(type);
    const fields = new Map(fieldsOf(type).map((field) => [field.key, field]));
    const headers = table.rows[headerRow]?.cells ?? [];
    const columns: Record<string, number> = {};
    const used = new Set<number>();
    let certainty = 0;
    for (const exact of [true, false]) {
        headers.forEach((header, index) => {
            if (!header || used.has(index)) return;
            const matches = headerForms(header)
                .flatMap((form) => lookup.get(form) ?? [])
                .filter((match) => match.exact === exact && !(match.key in columns))
                .map(({ key }) => ({ key, field: fields.get(key) as AnyField }))
                // « Budget » : un montant si la colonne en contient, sinon un nom.
                .sort((a, b) => Number(ANY_VALUE.includes(a.field.kind)) - Number(ANY_VALUE.includes(b.field.kind)));
            for (const { key, field } of matches) {
                const fits = holdsValuesOf(field, table, headerRow, index);
                if (!exact && !fits) continue;
                columns[key] = index;
                used.add(index);
                certainty += exact ? (fits ? 1 : FOREIGN_VALUES) : SIMILAR_HEADER;
                break;
            }
        });
    }
    return { columns, certainty };
}

/** Champs obligatoires encore sans colonne ni valeur par défaut. */
export function missingFields(mapping: TableMapping): AnyField[] {
    if (!mapping.type) return [];
    const instead = insteadOf(mapping.type);
    const filled = (key: string) => key in mapping.columns || !!mapping.defaults[key];
    return fieldsOf(mapping.type).filter((field) => field.required && !filled(field.key) && !instead[field.key]?.some(filled));
}

interface Candidate {
    type: DataType;
    headerRow: number;
    columns: Record<string, number>;
    score: number;
}

/** Un type est proposé s'il explique une bonne part des colonnes, ou ses colonnes obligatoires et un tiers des autres. */
const MIN_SCORE = 0.9;

/** Part des colonnes reconnues, part des champs obligatoires présents, nom de la feuille. */
function scoreOf(type: DataType, { columns, certainty }: Assignment, headers: number, sheetName: string): number {
    const fields = fieldsOf(type);
    const required = fields.filter((field) => field.required).length;
    const missing = missingFields({ ...emptyMapping(), type, columns }).length;
    if (missing === required) return 0;
    const named = [...TYPE_NAMES[type].labels, ...TYPE_NAMES[type].also].some((name) => matchKey(name) === matchKey(sheetName));
    // À égalité, le type dont le fichier donne le plus de champs.
    const share = Object.keys(columns).length / fields.length;
    return certainty / headers + 0.5 * (1 - missing / required) + (named ? 0.5 : 0) + 0.05 * share;
}

export function emptyMapping(): TableMapping {
    return { type: null, headerRow: null, columns: {}, values: {}, defaults: {}, dateFormat: null, decimalSeparator: null };
}

/** Moins que cela ne départage pas deux types : une charge et un revenu récurrents ont presque les mêmes champs. */
const SAME_SCORE = 0.005;

function bestCandidate(table: SourceTable, types: readonly DataType[]): Candidate | null {
    const found: Candidate[] = [];
    let seen = 0;
    for (let index = 0; index < table.rows.length && seen < HEADER_SEARCH_ROWS; index++) {
        const row = table.rows[index];
        if (rowIsBlank(row)) continue;
        seen++;
        const filled = row.cells.filter((cell) => cell !== null).length;
        for (const type of types) {
            const assignment = assignColumns(type, table, index);
            const score = scoreOf(type, assignment, filled, table.name);
            if (score > 0) found.push({ type, headerRow: index, columns: assignment.columns, score });
        }
    }
    const top = Math.max(...found.map((candidate) => candidate.score));
    // À égalité, la ligne la plus haute puis l'ordre des types l'emportent.
    const [best = null] = found.filter((candidate) => candidate.score > top - SAME_SCORE).sort((a, b) => a.headerRow - b.headerRow);
    return best;
}

/** Colonnes d'une feuille pour un type choisi, d'après la ligne d'en-tête la plus parlante. */
export function mappingFor(table: SourceTable, type: DataType, headerRow?: number | null): TableMapping {
    if (headerRow === null) return { ...emptyMapping(), type };
    if (headerRow !== undefined) {
        return { ...emptyMapping(), type, headerRow, columns: assignColumns(type, table, headerRow).columns };
    }
    const best = bestCandidate(table, [type]);
    const first = table.rows.findIndex((row) => !rowIsBlank(row));
    return { ...emptyMapping(), type, headerRow: best?.headerRow ?? (first < 0 ? null : first), columns: best?.columns ?? {} };
}

/** Proposition pour une feuille qui vient d'être lue. Une feuille dont rien n'est reconnu reste de côté. */
export function detectMapping(table: SourceTable): TableMapping {
    const best = bestCandidate(table, DATA_TYPES);
    if (!best || best.score < MIN_SCORE) return emptyMapping();
    return { ...emptyMapping(), type: best.type, headerRow: best.headerRow, columns: best.columns };
}

export interface SourceColumn {
    index: number;
    /** Texte de l'en-tête, ou `null` s'il est vide ou absent. */
    header: string | null;
    /** Premières valeurs de la colonne. */
    samples: string[];
}

export function dataRows(table: SourceTable, mapping: TableMapping): ImportRow[] {
    const from = mapping.headerRow === null ? 0 : mapping.headerRow + 1;
    return table.rows.slice(from).filter((row) => !rowIsBlank(row));
}

const SAMPLES = 3;

export function columnsOf(table: SourceTable, mapping: TableMapping): SourceColumn[] {
    const rows = dataRows(table, mapping);
    const headers = mapping.headerRow === null ? [] : (table.rows[mapping.headerRow]?.cells ?? []);
    const width = Math.max(headers.length, ...rows.map((row) => row.cells.length), 0);
    const columns: SourceColumn[] = [];
    for (let index = 0; index < width; index++) {
        const samples: string[] = [];
        for (const row of rows) {
            const text = cellAt(row, index)?.trim();
            if (text && !samples.includes(text)) samples.push(text);
            if (samples.length === SAMPLES) break;
        }
        const header = headers[index]?.trim() || null;
        if (header || samples.length) columns.push({ index, header, samples });
    }
    return columns;
}

export function formatOf(table: SourceTable, mapping: TableMapping): ValueFormat {
    return { dateFormat: mapping.dateFormat, decimalSeparator: mapping.decimalSeparator, excel: table.kind === 'excel' };
}

export interface UnknownValue {
    field: string;
    text: string;
    /** Nombre de lignes concernées. */
    count: number;
}

/** Valeurs du fichier qu'une liste fermée ne reconnaît pas : à faire correspondre une fois pour toutes les lignes. */
export function unknownValues(table: SourceTable, mapping: TableMapping): UnknownValue[] {
    if (!mapping.type) return [];
    const rows = dataRows(table, mapping);
    const unknown: UnknownValue[] = [];
    for (const field of fieldsOf(mapping.type)) {
        const column = mapping.columns[field.key];
        if (!field.choices || column === undefined) continue;
        const found = new Map<string, UnknownValue>();
        for (const row of rows) {
            const text = cellAt(row, column)?.trim();
            if (!text) continue;
            for (const part of field.kind === 'choices' ? splitList(text) : [text]) {
                if (readChoice(field.choices, part) !== null) continue;
                const key = matchKey(part);
                const known = found.get(key);
                if (known) known.count++;
                else found.set(key, { field: field.key, text: part, count: 1 });
            }
        }
        unknown.push(...found.values());
    }
    return unknown;
}

// ---- Modèles ----------------------------------------------------------------------------------

/** Correspondance gardée dans un modèle : une colonne y est retrouvée par son en-tête, sinon par son rang. */
export interface StoredMapping {
    type: DataType;
    sheetName: string | null;
    hasHeader: boolean;
    columns: Record<string, { header: string | null; index: number }>;
    values: Record<string, Record<string, string>>;
    defaults: Record<string, string>;
    dateFormat: string | null;
    decimalSeparator: '.' | ',' | null;
    encoding: string | null;
    separator: string | null;
}

export function toStoredMapping(table: SourceTable, mapping: TableMapping & { type: DataType }): StoredMapping {
    const headers = mapping.headerRow === null ? [] : (table.rows[mapping.headerRow]?.cells ?? []);
    return {
        type: mapping.type,
        sheetName: table.kind === 'excel' ? table.name : null,
        hasHeader: mapping.headerRow !== null,
        columns: Object.fromEntries(
            Object.entries(mapping.columns).map(([key, index]) => [key, { header: headers[index]?.trim() || null, index }])
        ),
        values: mapping.values,
        defaults: mapping.defaults,
        dateFormat: mapping.dateFormat,
        decimalSeparator: mapping.decimalSeparator,
        encoding: table.encoding,
        separator: table.separator
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Relit un modèle reçu de l'API : ce qui ne ressemble pas à une correspondance est laissé de côté. */
export function parseStoredMapping(raw: unknown): StoredMapping | null {
    if (!isRecord(raw) || !isDataType(raw.type) || !isRecord(raw.columns)) return null;
    const keys = new Set(fieldsOf(raw.type).map((field) => field.key));
    const text = (value: unknown) => (typeof value === 'string' && value ? value : null);
    const columns: StoredMapping['columns'] = {};
    for (const [key, column] of Object.entries(raw.columns)) {
        if (!keys.has(key) || !isRecord(column) || !Number.isInteger(column.index) || (column.index as number) < 0) continue;
        columns[key] = { header: text(column.header), index: column.index as number };
    }
    const values: StoredMapping['values'] = {};
    for (const [key, pairs] of Object.entries(isRecord(raw.values) ? raw.values : {})) {
        if (!keys.has(key) || !isRecord(pairs)) continue;
        values[key] = Object.fromEntries(Object.entries(pairs).filter((pair): pair is [string, string] => typeof pair[1] === 'string'));
    }
    const defaults = Object.fromEntries(
        Object.entries(isRecord(raw.defaults) ? raw.defaults : {}).filter(
            (pair): pair is [string, string] => keys.has(pair[0]) && typeof pair[1] === 'string'
        )
    );
    return {
        type: raw.type,
        sheetName: text(raw.sheetName),
        hasHeader: raw.hasHeader !== false,
        columns,
        values,
        defaults,
        dateFormat: text(raw.dateFormat),
        decimalSeparator: raw.decimalSeparator === '.' || raw.decimalSeparator === ',' ? raw.decimalSeparator : null,
        encoding: text(raw.encoding),
        separator: text(raw.separator)
    };
}

/** Applique un modèle à une feuille. `null` : ses colonnes n'y sont pas. */
export function applyStoredMapping(table: SourceTable, stored: StoredMapping): TableMapping | null {
    const base = {
        ...emptyMapping(),
        type: stored.type,
        values: structuredClone(stored.values),
        defaults: { ...stored.defaults },
        dateFormat: stored.dateFormat,
        decimalSeparator: stored.decimalSeparator
    };
    const wanted = Object.entries(stored.columns);
    if (!wanted.length) return null;
    if (!stored.hasHeader) {
        const width = Math.max(0, ...table.rows.map((row) => row.cells.length));
        if (wanted.some(([, column]) => column.index >= width)) return null;
        return { ...base, columns: Object.fromEntries(wanted.map(([key, column]) => [key, column.index])) };
    }
    const headerKeys = wanted.map(([, column]) => matchKey(column.header ?? ''));
    const searched = table.rows.slice(0, HEADER_SEARCH_ROWS * 2);
    for (let index = 0; index < searched.length; index++) {
        const present = searched[index].cells.map((cell) => (cell ? matchKey(cell) : ''));
        const columns: Record<string, number> = {};
        const complete = wanted.every(([key, column], at) => {
            // Une colonne sans en-tête dans le modèle n'est reconnue qu'à sa place.
            const found = headerKeys[at] ? present.indexOf(headerKeys[at]) : column.index;
            if (found < 0) return false;
            columns[key] = found;
            return true;
        });
        if (complete && headerKeys.some(Boolean)) return { ...base, headerRow: index, columns };
    }
    return null;
}
