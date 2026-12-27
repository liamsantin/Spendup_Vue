/** Raisons pour lesquelles un fichier ne peut pas être lu. Textes : `dataImport.fileErrors.<code>`. */
export type DataFileErrorCode =
    | 'empty'
    | 'tooLarge'
    | 'unsupported'
    | 'macros'
    | 'oldExcel'
    | 'protected'
    | 'damaged'
    | 'notText'
    | 'encodingMismatch'
    | 'tooManyRows'
    | 'nothingToRead';

export class DataFileError extends Error {
    constructor(
        readonly code: DataFileErrorCode,
        readonly params: Record<string, string | number> = {}
    ) {
        super(`Fichier refusé (${code}).`);
        this.name = 'DataFileError';
    }
}
