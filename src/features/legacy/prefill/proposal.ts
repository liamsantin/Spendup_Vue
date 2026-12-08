import { buildLegacySnapshot, type LegacySnapshotInput } from '@/features/legacy/snapshot';
import type { LegacyProposal } from '@/features/legacy/prefill/types';
import type { LegacyEntityType, LegacySection } from '@/features/legacy/types';
import { LEGACY_TITLE_MAX } from '@/features/legacy/payload';

/**
 * Proposition d'une entité, ou `null` sans nom lisible (une valeur du Coffre illisible n'est jamais copiée).
 * @param entityType Nature de l'entité.
 * @param entityPublicId Identifiant public de l'entité.
 * @param section Partie du dossier.
 * @param input Champs utiles de la copie.
 */
export function legacyProposal(
    entityType: LegacyEntityType,
    entityPublicId: string | null | undefined,
    section: LegacySection,
    input: LegacySnapshotInput,
    suggested = true
): LegacyProposal | null {
    const id = String(entityPublicId ?? '').trim();
    if (!id) return null;
    const snapshot = buildLegacySnapshot(input);
    if (!snapshot) return null;
    return {
        section,
        entityType,
        entityPublicId: id,
        title: snapshot.name.slice(0, LEGACY_TITLE_MAX),
        snapshot,
        ...(suggested ? {} : { suggested: false })
    };
}

/** Propositions non nulles. */
export function compact(proposals: (LegacyProposal | null)[]): LegacyProposal[] {
    return proposals.filter((proposal): proposal is LegacyProposal => proposal != null);
}
