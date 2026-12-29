/**
 * Point d'entrée de la lecture d'un import de données : CSV, classeur Excel, ou ZIP de fichiers CSV et de classeurs.
 * Le fichier est lu dans l'onglet et n'est jamais envoyé.
 */
import { readCsv, rowIsBlank } from '@/features/imports/reading/csv';
import { DataFileError, type DataFileErrorCode } from '@/features/data-imports/reading/errors';
import {
    DATA_CELL_MAX_LENGTH,
    DATA_FILE_MAX_BYTES,
    DATA_FILE_MAX_ENTRIES,
    DATA_FILE_MAX_UNPACKED_BYTES,
    DATA_TABLE_EXTRA_ROWS,
    DATA_TABLE_MAX_COLUMNS,
    DATA_TABLE_MAX_ROWS,
    type SourceFile,
    type SourceTable
} from '@/features/data-imports/reading/table';
import { isWorkbook, readWorkbook } from '@/features/data-imports/reading/xlsx';
import { AppError } from '@/utils/errors/app-error';
import { isZip, openZip, ZipError, type ZipFile } from '@/utils/helpers/unzip-helpers';

export const DATA_FILE_ACCEPT =
    '.csv,.txt,.xlsx,.zip,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/zip';

type Table = Omit<SourceTable, 'id'>;

const TEXT_EXTENSIONS = ['', 'csv', 'txt', 'tsv', 'tab'];

function baseName(path: string): string {
    return path.split(/[\\/]/).pop() ?? '';
}

function extensionOf(path: string): string {
    const name = baseName(path);
    const dot = name.lastIndexOf('.');
    return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

function withoutExtension(path: string): string {
    const name = baseName(path);
    const extension = extensionOf(name);
    return extension ? name.slice(0, -extension.length - 1) : name;
}

/** Lit un CSV, avec l'encodage et le séparateur imposés s'il y en a. */
export function readCsvTable(
    bytes: Uint8Array,
    name: string,
    options: { encoding?: string | null; separator?: string | null } = {}
): Table {
    try {
        const table = readCsv(
            bytes,
            options.encoding,
            options.separator,
            DATA_TABLE_MAX_ROWS + DATA_TABLE_EXTRA_ROWS,
            DATA_TABLE_MAX_COLUMNS,
            DATA_CELL_MAX_LENGTH
        );
        return { name, kind: 'csv', rows: table.rows, encoding: table.encoding, separator: table.separator, bytes };
    } catch (error: unknown) {
        if (error instanceof AppError && error.code) {
            throw new DataFileError(error.code as DataFileErrorCode, error.code === 'tooManyRows' ? { max: DATA_TABLE_MAX_ROWS } : {});
        }
        throw error;
    }
}

async function readArchive(files: readonly ZipFile[], nested = false): Promise<Table[]> {
    if (isWorkbook(files)) {
        return (await readWorkbook(files)).map((sheet) => ({ ...sheet, kind: 'excel', encoding: null, separator: null, bytes: null }));
    }
    if (nested) return [];
    const tables: Table[] = [];
    for (const file of files) {
        // Fichiers cachés ajoutés par macOS (`__MACOSX/`, `._x`).
        if (file.name.startsWith('__MACOSX/') || baseName(file.name).startsWith('.')) continue;
        const extension = extensionOf(file.name);
        if (extension && TEXT_EXTENSIONS.includes(extension)) {
            tables.push(readCsvTable(await file.read(), withoutExtension(file.name)));
        } else if (extension === 'xlsx') {
            tables.push(...(await readArchive(open(await file.read()), true)));
        }
    }
    return tables;
}

function open(bytes: Uint8Array): ZipFile[] {
    return openZip(bytes, { maxEntries: DATA_FILE_MAX_ENTRIES, maxBytes: DATA_FILE_MAX_UNPACKED_BYTES });
}

function maxMegabytes(bytes: number): number {
    return Math.round(bytes / (1024 * 1024));
}

/**
 * Lit toutes les feuilles d'un fichier. Les feuilles vides sont laissées de côté.
 * @throws DataFileError fichier vide, trop grand, abîmé, protégé, ou d'un format non pris en charge.
 */
export async function readDataFile(file: { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }): Promise<SourceFile> {
    if (file.size === 0) throw new DataFileError('empty');
    if (file.size > DATA_FILE_MAX_BYTES) throw new DataFileError('tooLarge', { max: maxMegabytes(DATA_FILE_MAX_BYTES) });
    const extension = extensionOf(file.name);
    if (['xlsm', 'xltm', 'xlsb'].includes(extension)) throw new DataFileError('macros');
    const bytes = new Uint8Array(await file.arrayBuffer());

    // Ancien format Excel, et classeur protégé par un mot de passe : même enveloppe.
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
        throw new DataFileError(extension === 'xlsx' ? 'protected' : 'oldExcel');
    }

    let tables: Table[];
    if (isZip(bytes)) {
        try {
            tables = await readArchive(open(bytes));
        } catch (error: unknown) {
            if (!(error instanceof ZipError)) throw error;
            if (error.code === 'tooLarge') throw new DataFileError('tooLarge', { max: maxMegabytes(DATA_FILE_MAX_UNPACKED_BYTES) });
            throw new DataFileError(error.code === 'encrypted' ? 'protected' : 'damaged');
        }
    } else if (TEXT_EXTENSIONS.includes(extension)) {
        tables = [readCsvTable(bytes, withoutExtension(file.name))];
    } else {
        throw new DataFileError(['xlsx', 'zip'].includes(extension) ? 'damaged' : 'unsupported');
    }

    const filled = tables.filter((table) => table.rows.some((row) => !rowIsBlank(row)));
    if (!filled.length) throw new DataFileError('nothingToRead');
    return { name: file.name, tables: filled.map((table, id) => ({ id, ...table })) };
}
