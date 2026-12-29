/** Écrit un classeur Excel (`.xlsx`) : feuilles de texte, nombres et dates, en-tête figé, listes déroulantes. */
import { buildZip } from '@/utils/helpers/zip-helpers';

export const WORKBOOK_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export type ColumnKind = 'text' | 'number' | 'date' | 'wrapped';

export interface WorkbookColumn {
    header: string;
    /** Largeur, en caractères. */
    width: number;
    kind: ColumnKind;
    /** Valeurs proposées par une liste déroulante ; une autre saisie reste possible. */
    choices?: readonly string[];
}

export interface WorkbookSheetContent {
    name: string;
    columns: readonly WorkbookColumn[];
    /** Un texte vide laisse la cellule vide ; une date s'écrit `AAAA-MM-JJ`. */
    rows: readonly (readonly string[])[];
}

const HEADER_STYLE = 1;
const STYLES: Readonly<Record<ColumnKind, number>> = { text: 2, number: 3, date: 4, wrapped: 5 };
/** Lignes prêtes à remplir sous l'en-tête : celles qui ont une liste déroulante. */
const FILLABLE_ROWS = 2000;
const EPOCH_1900 = Date.UTC(1899, 11, 30);
const DAY_MS = 86_400_000;

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELATIONS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const SHEET_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/** Format 49 : texte ; 14 : date courte de l'ordinateur. « General » garde toutes les décimales d'un nombre. */
const STYLE_SHEET = `<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDEDED"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="49" applyNumberFormat="1"/><xf numFmtId="0"/><xf numFmtId="14" applyNumberFormat="1"/><xf applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>`;

function escapeXml(text: string): string {
    return (
        text
            // caractères interdits dans un fichier XML
            .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
    );
}

/** 0 → `A`, 27 → `AB`. */
function columnName(index: number): string {
    let name = '';
    for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) name = String.fromCharCode(65 + ((rest - 1) % 26)) + name;
    return name;
}

/** Excel refuse certains caractères et plus de 31 lettres dans un nom de feuille. */
function sheetName(name: string): string {
    return name
        .replace(/[\\/?*[\]:]/g, ' ')
        .trim()
        .slice(0, 31);
}

function cell(reference: string, value: string, kind: ColumnKind | null): string {
    const style = kind ? STYLES[kind] : HEADER_STYLE;
    if (kind === 'number' && Number.isFinite(Number(value))) return `<c r="${reference}" s="${style}"><v>${Number(value)}</v></c>`;
    if (kind === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return `<c r="${reference}" s="${style}"><v>${(Date.parse(`${value}T00:00:00Z`) - EPOCH_1900) / DAY_MS}</v></c>`;
    }
    return `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

/** Colonne de la feuille cachée où sont rangées les valeurs d'une liste. */
class ChoiceLists {
    static readonly SHEET = 'Listes';
    private readonly lists: (readonly string[])[] = [];

    rangeOf(choices: readonly string[]): string {
        const same = this.lists.findIndex(
            (list) => list.length === choices.length && list.every((value, index) => value === choices[index])
        );
        const index = same < 0 ? this.lists.push(choices) - 1 : same;
        const column = columnName(index);
        return `${ChoiceLists.SHEET}!$${column}$1:$${column}$${choices.length}`;
    }

    toXml(): string {
        const height = Math.max(0, ...this.lists.map((list) => list.length));
        const rows = Array.from({ length: height }, (_, row) => {
            const cells = this.lists.map((list, column) =>
                list[row] === undefined ? '' : cell(`${columnName(column)}${row + 1}`, list[row], 'text')
            );
            return `<row r="${row + 1}">${cells.join('')}</row>`;
        });
        return `<worksheet xmlns="${MAIN}"><sheetData>${rows.join('')}</sheetData></worksheet>`;
    }
}

function sheetXml({ columns, rows }: WorkbookSheetContent, lists: ChoiceLists): string {
    const widths = columns.map(
        ({ width, kind }, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" style="${STYLES[kind]}" customWidth="1"/>`
    );
    const header = columns.map((column, index) => cell(`${columnName(index)}1`, column.header, null));
    const lines = rows.map((row, at) => {
        const cells = row.map((value, index) => (value ? cell(`${columnName(index)}${at + 2}`, value, columns[index].kind) : ''));
        return `<row r="${at + 2}">${cells.join('')}</row>`;
    });
    const validations = columns.flatMap(({ choices }, index) => {
        if (!choices?.length) return [];
        const name = columnName(index);
        return [
            `<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="${name}2:${name}${FILLABLE_ROWS + 1}"><formula1>${lists.rangeOf(choices)}</formula1></dataValidation>`
        ];
    });
    return [
        `<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0">`,
        '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>',
        `<cols>${widths.join('')}</cols>`,
        `<sheetData><row r="1">${header.join('')}</row>${lines.join('')}</sheetData>`,
        validations.length ? `<dataValidations count="${validations.length}">${validations.join('')}</dataValidations>` : '',
        '</worksheet>'
    ].join('');
}

export function buildWorkbook(sheets: readonly WorkbookSheetContent[]): Uint8Array<ArrayBuffer> {
    const lists = new ChoiceLists();
    const contents = sheets.map((sheet) => sheetXml(sheet, lists));
    contents.push(lists.toXml());
    const names = [...sheets.map((sheet) => sheetName(sheet.name)), ChoiceLists.SHEET];
    const isHidden = (index: number) => index === sheets.length;

    const parts: Record<string, string> = {
        '[Content_Types].xml': [
            `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`,
            '<Default Extension="xml" ContentType="application/xml"/>',
            `<Override PartName="/xl/workbook.xml" ContentType="${SHEET_TYPE}.sheet.main+xml"/>`,
            `<Override PartName="/xl/styles.xml" ContentType="${SHEET_TYPE}.styles+xml"/>`,
            ...names.map(
                (_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="${SHEET_TYPE}.worksheet+xml"/>`
            ),
            '</Types>'
        ].join(''),
        '_rels/.rels': `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELATIONS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
        'xl/workbook.xml': [
            `<workbook xmlns="${MAIN}" xmlns:r="${RELATIONS}"><sheets>`,
            ...names.map(
                (name, index) =>
                    `<sheet name="${escapeXml(name)}" sheetId="${index + 1}"${isHidden(index) ? ' state="hidden"' : ''} r:id="rId${index + 1}"/>`
            ),
            '</sheets></workbook>'
        ].join(''),
        'xl/_rels/workbook.xml.rels': [
            `<Relationships xmlns="${PACKAGE}/relationships">`,
            ...names.map(
                (_, index) => `<Relationship Id="rId${index + 1}" Type="${RELATIONS}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
            ),
            `<Relationship Id="rId${names.length + 1}" Type="${RELATIONS}/styles" Target="styles.xml"/></Relationships>`
        ].join(''),
        'xl/styles.xml': STYLE_SHEET,
        ...Object.fromEntries(contents.map((xml, index) => [`xl/worksheets/sheet${index + 1}.xml`, xml]))
    };
    const encoder = new TextEncoder();
    return buildZip(
        Object.entries(parts).map(([name, xml]) => ({
            name,
            data: encoder.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${xml}`)
        }))
    );
}
