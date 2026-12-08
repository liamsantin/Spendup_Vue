import { foldSearchText, matchesSearchTokens } from '@/utils/helpers/text-search';
import {
    FILE_LINKED_MESSAGE_PREFIX,
    FILE_QUOTA_EXCEEDED_MESSAGE,
    FILE_SEARCH_MAX,
    type FileDto,
    type FileUsage
} from '@/features/files/types';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

export const FILE_SORTS = [
    'recent',
    'oldest',
    'nameAsc',
    'nameDesc',
    'sizeAsc',
    'sizeDesc',
    'documentDateAsc',
    'documentDateDesc'
] as const;
export type FileSort = (typeof FILE_SORTS)[number];
export const FILE_SORT_DEFAULT: FileSort = 'recent';

export function emptyToNull(value: string | null | undefined): string | null {
    if (value == null) return null;
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
}

export function isValidYmd(value: string | null | undefined): boolean {
    if (value == null) return false;
    const trimmed = value.trim();
    if (!YMD_RE.test(trimmed)) return false;
    const [y, m, d] = trimmed.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function isFileSort(value: unknown): value is FileSort {
    return typeof value === 'string' && FILE_SORTS.includes(value as FileSort);
}

export function parseFileSort(value: string | null | undefined): FileSort {
    return isFileSort(value) ? value : FILE_SORT_DEFAULT;
}

export function fileSearchHaystack(file: FileDto): string {
    return [file.nameOriginal, file.description ?? '', file.documentDate ?? ''].join(' ');
}

/**
 * Chaque mot cherché figure dans le nom, la description, la date ou, s'il est indexé sur l'appareil, le contenu du
 * document (lot 4, D2).
 * @param foldedContent Texte du document déjà passé par `foldSearchText` (index local), ou `null`.
 */
export function matchesFileSearch(file: FileDto, needle: string, foldedContent: string | null = null): boolean {
    const term = needle.trim().slice(0, FILE_SEARCH_MAX);
    if (!term) return true;
    if (!foldedContent) return matchesSearchTokens(fileSearchHaystack(file), term);
    const hay = foldSearchText(fileSearchHaystack(file));
    return foldSearchText(term)
        .split(/\s+/)
        .filter(Boolean)
        .every((token) => hay.includes(token) || foldedContent.includes(token));
}

function createdStamp(file: FileDto): number {
    const time = Date.parse(file.createdAt);
    return Number.isFinite(time) ? time : 0;
}

function documentStamp(file: FileDto): number | null {
    if (!file.documentDate || !isValidYmd(file.documentDate)) return null;
    const time = Date.parse(`${file.documentDate}T00:00:00Z`);
    return Number.isFinite(time) ? time : null;
}

export function sortFiles(files: FileDto[], sort: FileSort = FILE_SORT_DEFAULT): FileDto[] {
    const copy = [...files];
    copy.sort((a, b) => {
        switch (sort) {
            case 'nameAsc':
            case 'nameDesc': {
                const byName = a.nameOriginal.localeCompare(b.nameOriginal, undefined, { sensitivity: 'base' });
                if (byName !== 0) return sort === 'nameAsc' ? byName : -byName;
                break;
            }
            case 'oldest': {
                const byDate = createdStamp(a) - createdStamp(b);
                if (byDate !== 0) return byDate;
                break;
            }
            case 'sizeAsc':
            case 'sizeDesc': {
                const bySize = a.sizeBytes - b.sizeBytes;
                if (bySize !== 0) return sort === 'sizeAsc' ? bySize : -bySize;
                break;
            }
            case 'documentDateAsc':
            case 'documentDateDesc': {
                const aStamp = documentStamp(a);
                const bStamp = documentStamp(b);
                if (aStamp == null && bStamp == null) break;
                if (aStamp == null) return 1;
                if (bStamp == null) return -1;
                const byDate = aStamp - bStamp;
                if (byDate !== 0) return sort === 'documentDateAsc' ? byDate : -byDate;
                break;
            }
            case 'recent':
            default: {
                const byDate = createdStamp(b) - createdStamp(a);
                if (byDate !== 0) return byDate;
                break;
            }
        }
        return a.publicId.localeCompare(b.publicId);
    });
    return copy;
}

export type FileSizeUnit = 'bytes' | 'kb' | 'mb';

export function fileSizeParts(bytes: number): { unit: FileSizeUnit; n: string } {
    const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
    if (safe < 1024) return { unit: 'bytes', n: String(Math.round(safe)) };
    if (safe < 1024 * 1024) return { unit: 'kb', n: formatOneDecimal(safe / 1024) };
    return { unit: 'mb', n: formatOneDecimal(safe / (1024 * 1024)) };
}

function formatOneDecimal(value: number): string {
    const rounded = Math.round(value * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** Date calendaire `YYYY-MM-DD` en local (évite le décalage UTC). */
export function formatDocumentDate(ymd: string, locale: string): string {
    if (!isValidYmd(ymd)) return ymd;
    const [y, m, d] = ymd.split('-').map(Number);
    return new Intl.DateTimeFormat(resolveFormatLocale(locale), { dateStyle: 'medium' }).format(new Date(y, m - 1, d));
}

export function formatInstant(iso: string, locale: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat(resolveFormatLocale(locale), { dateStyle: 'medium' }).format(date);
}

export type FileUsageTone = 'ok' | 'warn' | 'danger';

/** Partie numérique pour `{n} Mo` : 1 décimale sous 10 Mo, sinon arrondi. */
export function formatStorageMo(bytes: number): string {
    const mo = bytes / (1024 * 1024);
    if (!Number.isFinite(mo) || mo <= 0) return '0.0';
    return mo < 10 ? mo.toFixed(1) : String(Math.round(mo));
}

export function usagePercent(usage: FileUsage): number {
    if (usage.isUnlimited || usage.quotaBytes <= 0) return 0;
    return Math.min(100, (usage.usedBytes / usage.quotaBytes) * 100);
}

export function usageTone(usage: FileUsage): FileUsageTone {
    if (usage.isUnlimited) return 'ok';
    if (usage.remainingBytes === 0 || usagePercent(usage) >= 95) return 'danger';
    if (usagePercent(usage) >= 80) return 'warn';
    return 'ok';
}

/** Estimé sans hash client : un doublon peut encore passer côté API. */
export function wouldExceedQuota(usage: FileUsage, fileSize: number): boolean {
    if (usage.isUnlimited) return false;
    if (!Number.isFinite(fileSize) || fileSize <= 0) return false;
    return fileSize > usage.remainingBytes;
}

export function isQuotaExceededMessage(message: string | null | undefined): boolean {
    return message === FILE_QUOTA_EXCEEDED_MESSAGE;
}

/** Fichier encore lié : comparé sur le début du message, que l'API complète à chaque nouveau type de lien. */
export function isFileLinkedToTransactionsMessage(message: string | null | undefined): boolean {
    return !!message?.startsWith(FILE_LINKED_MESSAGE_PREFIX);
}
