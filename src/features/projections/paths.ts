import { asAppPath } from '@/features/demo/session';

/** Page Projections, dans Outils. La fiche : `/app/planning/projections/:publicId`. */
export const PROJECTIONS_PATH = '/app/planning/projections';

export function projectionDetailPath(publicId: string): string {
    const id = publicId.trim();
    return id ? `${PROJECTIONS_PATH}/${encodeURIComponent(id)}` : PROJECTIONS_PATH;
}

export function projectionPublicIdFromPath(path: string): string | null {
    const trimmed = asAppPath(path);
    if (!trimmed.startsWith(`${PROJECTIONS_PATH}/`)) return null;
    const rest = trimmed.slice(`${PROJECTIONS_PATH}/`.length).split(/[/?#]/)[0] ?? '';
    const decoded = decodeURIComponent(rest).trim();
    return decoded || null;
}
