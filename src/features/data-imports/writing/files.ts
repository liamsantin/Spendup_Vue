/** Fichiers à remplir et export de ses données : les mêmes feuilles, relues telles quelles par l'import. */
import { DEFINITIONS, fieldsOf, TYPE_NAMES, type AnyField } from '@/features/data-imports/definitions';
import { matchKey, World, type KnownData } from '@/features/data-imports/definitions/world';
import {
    DATA_TYPES,
    ELEMENT_TYPES,
    labelOf,
    type DataType,
    type ElementType,
    type FieldValue,
    type Labels
} from '@/features/data-imports/types';
import { joinList } from '@/features/data-imports/values';
import { buildWorkbook, type WorkbookColumn, type WorkbookSheetContent } from '@/features/data-imports/writing/workbook';
import { isCipher } from '@/features/vault/crypto';
import { buildCsv } from '@/utils/helpers/csv';

/** Feuille d'explications d'un classeur à remplir : l'import la laisse de côté, dans toutes les langues. */
const HELP_SHEET: Labels = ['Aide', 'Help', 'Hilfe', 'Aiuto'];

export function isHelpSheet(name: string): boolean {
    return HELP_SHEET.some((label) => matchKey(label) === matchKey(name));
}

/** Traduction d'un texte de l'interface (`t` de vue-i18n). */
type Translate = (key: string) => string;

function headerOf(field: AnyField, locale: string): string {
    return `${labelOf(field.labels, locale)}${field.required ? ' *' : ''}`;
}

function exampleOf({ example, choices, kind }: AnyField, locale: string): string {
    if (example) return typeof example === 'string' ? example : labelOf(example, locale);
    if (choices && kind !== 'choices') return labelOf(choices[0].labels, locale);
    return '';
}

function columnOf(field: AnyField, locale: string): WorkbookColumn {
    const header = headerOf(field, locale);
    const kind =
        field.kind === 'amount' || field.kind === 'number' ? 'number' : field.kind === 'date' || field.kind === 'expiry' ? 'date' : 'text';
    return {
        header,
        width: Math.min(40, Math.max(14, header.length + 4)),
        kind,
        ...(field.choices && field.kind !== 'choices' ? { choices: field.choices.map((choice) => labelOf(choice.labels, locale)) } : {})
    };
}

function sheetOf(type: DataType, locale: string, rows: readonly (readonly string[])[] = []): WorkbookSheetContent {
    return { name: labelOf(TYPE_NAMES[type].labels, locale), columns: fieldsOf(type).map((field) => columnOf(field, locale)), rows };
}

function helpSheet(types: readonly DataType[], locale: string, t: Translate): WorkbookSheetContent {
    const column = (key: string, width: number): WorkbookColumn => ({ header: t(`dataImport.files.help.${key}`), width, kind: 'wrapped' });
    return {
        name: labelOf(HELP_SHEET, locale),
        columns: [column('sheet', 24), column('column', 26), column('required', 13), column('content', 70), column('example', 26)],
        rows: types.flatMap((type) =>
            fieldsOf(type).map((field) => [
                labelOf(TYPE_NAMES[type].labels, locale),
                labelOf(field.labels, locale),
                field.required ? t('common.yes') : t('common.no'),
                field.choices
                    ? field.choices.map((choice) => labelOf(choice.labels, locale)).join(', ')
                    : t(`dataImport.files.help.kinds.${field.kind}`),
                exampleOf(field, locale)
            ])
        )
    };
}

/** Classeur vide : une feuille par type, et l'aide en première page. */
export function blankWorkbook(locale: string, t: Translate): Uint8Array<ArrayBuffer> {
    return buildWorkbook([helpSheet(DATA_TYPES, locale, t), ...DATA_TYPES.map((type) => sheetOf(type, locale))]);
}

/** Fichier CSV vide d'un type : ses en-têtes. */
export function blankCsv(type: DataType, locale: string): string {
    return `\uFEFF${buildCsv(
        fieldsOf(type).map((field) => headerOf(field, locale)),
        []
    )}\r\n`;
}

export interface DataExport {
    bytes: Uint8Array<ArrayBuffer>;
    /** Champs du Coffre illisibles sur cet appareil, laissés vides. */
    unreadable: number;
}

/** Données de l'utilisateur, hors transactions, dans le classeur que l'import sait relire. */
export function exportWorkbook(known: KnownData, locale: string): DataExport {
    const world = new World(known);
    let unreadable = 0;

    const written = (field: AnyField, value: FieldValue): string => {
        const { link, choices } = field;
        if (typeof value === 'string' && isCipher(value)) {
            unreadable += 1;
            return '';
        }
        const one = (item: string): string => {
            if (link) return world.nameOf(link, item);
            const choice = choices?.find(({ value: code }) => code === item);
            return choice ? labelOf(choice.labels, locale) : item;
        };
        return typeof value === 'string' ? value && one(value) : joinList(value.map(one));
    };
    const itemsOf = (type: ElementType): readonly { publicId: string }[] =>
        type === 'category' ? world.data.category.flatMap((root) => [root, ...root.children]) : world.data[type];

    const sheets = ELEMENT_TYPES.map((type) => {
        const definition = DEFINITIONS[type];
        const rows = itemsOf(type).map((item) => {
            const form = definition.toForm(item, world);
            return definition.fields.map((field) => written(field, field.get(form)));
        });
        return sheetOf(type, locale, rows);
    });
    return { bytes: buildWorkbook(sheets), unreadable };
}
