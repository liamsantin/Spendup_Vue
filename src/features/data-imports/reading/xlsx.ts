/**
 * Lecture d'un classeur Excel (`.xlsx`) sur l'appareil : toutes les feuilles visibles, cellule par cellule.
 * Chaque cellule devient un texte, comme dans un CSV : nombre au point décimal, date `AAAA-MM-JJ`, `true` / `false`.
 * Les formules valent leur dernier résultat enregistré ; les cellules en erreur sont vides.
 */
import { cellFromText, type ImportCell, type ImportRow } from '@/features/imports/reading/csv';
import { DataFileError } from '@/features/data-imports/reading/errors';
import {
    DATA_CELL_MAX_LENGTH,
    DATA_TABLE_EXTRA_ROWS,
    DATA_TABLE_MAX_COLUMNS,
    DATA_TABLE_MAX_ROWS
} from '@/features/data-imports/reading/table';
import type { ZipFile } from '@/utils/helpers/unzip-helpers';

export interface WorkbookSheet {
    name: string;
    rows: ImportRow[];
}

const DAY_MS = 86_400_000;
/** Jour 0 des classeurs : 30.12.1899 (le 29.02.1900 compté par Excel est ainsi absorbé), ou 01.01.1904. */
const EPOCH_1900 = Date.UTC(1899, 11, 30);
const EPOCH_1904 = Date.UTC(1904, 0, 1);

/** Formats de date intégrés d'Excel (`numFmtId`), y compris ceux des versions asiatiques. */
function isBuiltInDate(id: number): boolean {
    return (id >= 14 && id <= 17) || id === 22 || (id >= 27 && id <= 31) || id === 36 || (id >= 50 && id <= 54) || (id >= 57 && id <= 58);
}

/** Un format écrit à la main est une date s'il affiche un jour ou une année, textes et couleurs mis à part. */
function isDateFormatCode(code: string): boolean {
    const bare = code
        .replace(/"[^"]*"/g, '')
        .replace(/\\./g, '')
        .replace(/\[[^\]]*\]/g, '')
        .toLowerCase();
    return /[dy]/.test(bare);
}

function parseXml(text: string): Document {
    // Un classeur n'a jamais de DTD : aucune entité externe ou répétée n'est donc développée.
    if (/<!DOCTYPE/i.test(text)) throw new DataFileError('damaged');
    const document = new DOMParser().parseFromString(text, 'application/xml');
    if (document.getElementsByTagName('parsererror').length) throw new DataFileError('damaged');
    return document;
}

/** Éléments de ce nom, quel que soit leur préfixe. */
function all(parent: Document | Element, name: string): Element[] {
    return Array.from(parent.getElementsByTagNameNS('*', name));
}

function childrenOf(parent: Element, name: string): Element[] {
    return Array.from(parent.children).filter((item) => item.localName === name);
}

/** Texte d'une cellule riche : ses fragments à la suite, sans la phonétique. */
function richText(item: Element): string {
    let text = '';
    for (const child of Array.from(item.children)) {
        if (child.localName === 't') text += child.textContent ?? '';
        else if (child.localName === 'r')
            text += childrenOf(child, 't')
                .map((part) => part.textContent ?? '')
                .join('');
    }
    return text;
}

/** `B12` → colonne 1. */
function columnIndex(reference: string): number | null {
    const letters = /^([A-Z]{1,3})\d+$/.exec(reference.toUpperCase())?.[1];
    if (!letters) return null;
    let index = 0;
    for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
    return index - 1;
}

function dateText(serial: number, epoch: number): string {
    const date = new Date(epoch + Math.round(serial * DAY_MS));
    return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

/** Excel garde 15 chiffres significatifs : `49.899999999999999` est `49.9`. */
function numberText(value: number): string {
    return String(Number(value.toPrecision(15)));
}

/** Ce que le format d'une cellule change à la lecture de son nombre : « 2 % » est enregistré `0.02`. */
type NumberStyle = 'plain' | 'date' | 'percent';

function readStyles(document: Document | null): NumberStyle[] {
    if (!document) return [];
    const custom = new Map<number, string>();
    for (const format of all(document, 'numFmt')) {
        custom.set(Number(format.getAttribute('numFmtId')), format.getAttribute('formatCode') ?? '');
    }
    const formats = all(document, 'cellXfs')[0];
    return (formats ? childrenOf(formats, 'xf') : []).map((format) => {
        const id = Number(format.getAttribute('numFmtId') ?? 0);
        const code = custom.get(id);
        if (code === undefined ? isBuiltInDate(id) : isDateFormatCode(code)) return 'date';
        return (code === undefined ? id === 9 || id === 10 : code.includes('%')) ? 'percent' : 'plain';
    });
}

function readSheet(document: Document, shared: readonly string[], styles: readonly NumberStyle[], epoch: number): ImportRow[] {
    const rows: ImportRow[] = [];
    let previous = 0;
    for (const row of all(document, 'row')) {
        const rowNumber = Number(row.getAttribute('r')) || previous + 1;
        previous = rowNumber;
        const cells: ImportCell[] = [];
        let next = 0;
        for (const cell of childrenOf(row, 'c')) {
            const index = columnIndex(cell.getAttribute('r') ?? '') ?? next;
            next = index + 1;
            if (index >= DATA_TABLE_MAX_COLUMNS) continue;
            while (cells.length < index) cells.push(null);
            cells[index] = cellFromText(cellText(cell, shared, styles, epoch), DATA_CELL_MAX_LENGTH);
        }
        rows.push({ rowNumber, cells });
        if (rows.length > DATA_TABLE_MAX_ROWS + DATA_TABLE_EXTRA_ROWS) {
            // Une feuille mise en forme jusqu'en bas a des lignes vides : seules les lignes remplies comptent.
            const filled = rows.filter((item) => item.cells.some((value) => value !== null));
            if (filled.length > DATA_TABLE_MAX_ROWS + DATA_TABLE_EXTRA_ROWS) {
                throw new DataFileError('tooManyRows', { max: DATA_TABLE_MAX_ROWS });
            }
            rows.splice(0, rows.length, ...filled);
        }
    }
    return rows;
}

function cellText(cell: Element, shared: readonly string[], styles: readonly NumberStyle[], epoch: number): string {
    const type = cell.getAttribute('t') ?? 'n';
    if (type === 'inlineStr') {
        const inline = childrenOf(cell, 'is')[0];
        return inline ? richText(inline) : '';
    }
    const raw = childrenOf(cell, 'v')[0]?.textContent ?? '';
    if (!raw) return '';
    switch (type) {
        case 's':
            return shared[Number(raw)] ?? '';
        case 'str':
            return raw;
        case 'b':
            return raw === '1' ? 'true' : 'false';
        case 'd':
            return raw.slice(0, 10);
        case 'e':
            return '';
        default: {
            const value = Number(raw);
            if (!Number.isFinite(value)) return '';
            const style = styles[Number(cell.getAttribute('s') ?? 0)];
            if (style === 'date') return dateText(value, epoch);
            return style === 'percent' ? `${numberText(value * 100)}%` : numberText(value);
        }
    }
}

/** Chemin d'une partie, donné par rapport à `xl/` ou depuis la racine de l'archive. */
function partPath(target: string): string {
    if (target.startsWith('/')) return target.slice(1);
    const parts = ['xl'];
    for (const part of target.split('/')) {
        if (part === '..') parts.pop();
        else if (part && part !== '.') parts.push(part);
    }
    return parts.join('/');
}

export function isWorkbook(files: readonly ZipFile[]): boolean {
    return files.some((file) => file.name === 'xl/workbook.xml');
}

/** Lit toutes les feuilles visibles d'un classeur déjà ouvert. */
export async function readWorkbook(files: readonly ZipFile[]): Promise<WorkbookSheet[]> {
    const byName = new Map(files.map((file) => [file.name, file]));
    if ([...byName.keys()].some((name) => name.toLowerCase().endsWith('vbaproject.bin'))) throw new DataFileError('macros');
    const part = async (name: string): Promise<Document | null> => {
        const file = byName.get(name);
        return file ? parseXml(new TextDecoder().decode(await file.read())) : null;
    };

    const workbook = await part('xl/workbook.xml');
    const relations = await part('xl/_rels/workbook.xml.rels');
    if (!workbook || !relations) throw new DataFileError('damaged');
    const targets = new Map(
        all(relations, 'Relationship').map((item) => [item.getAttribute('Id') ?? '', partPath(item.getAttribute('Target') ?? '')])
    );
    const shared = await part('xl/sharedStrings.xml').then((document) => (document ? all(document, 'si').map(richText) : []));
    const styles = readStyles(await part('xl/styles.xml'));
    const date1904 = ['1', 'true'].includes(all(workbook, 'workbookPr')[0]?.getAttribute('date1904') ?? '');

    const sheets: WorkbookSheet[] = [];
    for (const sheet of all(workbook, 'sheet')) {
        const state = sheet.getAttribute('state');
        if (state === 'hidden' || state === 'veryHidden') continue;
        const relation = Array.from(sheet.attributes).find((item) => item.localName === 'id' && item.prefix)?.value ?? '';
        const document = await part(targets.get(relation) ?? '');
        // Une feuille de graphique n'a pas de lignes : elle n'est pas une source de données.
        if (!document || !all(document, 'sheetData').length) continue;
        sheets.push({
            name: sheet.getAttribute('name') ?? '',
            rows: readSheet(document, shared, styles, date1904 ? EPOCH_1904 : EPOCH_1900)
        });
    }
    return sheets;
}
