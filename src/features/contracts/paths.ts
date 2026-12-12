import { asAppPath } from '@/features/demo/session';

/** Page Contrats, dans Gestion. La fiche : `/app/gestion/contrats/:publicId`. */
export const CONTRACTS_PATH = '/app/gestion/contrats';

export function contractDetailPath(publicId: string): string {
    const id = publicId.trim();
    return id ? `${CONTRACTS_PATH}/${encodeURIComponent(id)}` : CONTRACTS_PATH;
}

export function contractPublicIdFromPath(path: string): string | null {
    const trimmed = asAppPath(path);
    if (!trimmed.startsWith(`${CONTRACTS_PATH}/`)) return null;
    const rest = trimmed.slice(`${CONTRACTS_PATH}/`.length).split(/[/?#]/)[0] ?? '';
    const decoded = decodeURIComponent(rest).trim();
    return decoded || null;
}
