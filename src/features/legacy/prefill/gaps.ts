/**
 * Écarts entre le dossier et le compte (objectif O4), calculés à chaque ouverture : pour chaque élément lié, sa copie
 * est comparée à l'entité actuelle. Fonction pure.
 */
import { parseLegacySnapshot } from '@/features/legacy/snapshot';
import { legacyEntityKey, type LegacyProposal } from '@/features/legacy/prefill/types';
import type { LegacyEntityType, LegacyItem } from '@/features/legacy/types';

export type LegacyGapKind = 'removed' | 'renamed' | 'institutionChanged';

export type LegacyItemGap = {
    publicId: string;
    kinds: LegacyGapKind[];
    /** Entité actuelle (pour « mettre à jour ») ; `null` si elle a disparu. */
    proposal: LegacyProposal | null;
};

export type LegacyGaps = {
    byItem: Record<string, LegacyItemGap>;
    /** Entités proposées qu'aucun élément ne lie encore. */
    newProposals: LegacyProposal[];
    counts: Record<LegacyGapKind, number>;
};

/** Natures dont le nom est un libellé fixe de l'écran (pas un nom saisi) : un changement de langue n'est pas un écart. */
const GENERATED_NAME_TYPES: ReadonlySet<LegacyEntityType> = new Set(['retirementProfile']);

type LinkedItem = Pick<LegacyItem, 'publicId' | 'entityType' | 'entityPublicId' | 'snapshot'>;

/**
 * @param items Éléments du dossier (copies déchiffrées).
 * @param proposals Toutes les entités actuelles du compte (proposées ou seulement connues).
 * @param loadedTypes Natures effectivement lues ; une entité d'une autre nature n'est jamais dite disparue. Absent : toutes.
 */
export function computeLegacyGaps(
    items: readonly LinkedItem[],
    proposals: readonly LegacyProposal[],
    loadedTypes?: readonly LegacyEntityType[]
): LegacyGaps {
    const current = new Map(proposals.map((proposal) => [legacyEntityKey(proposal.entityType, proposal.entityPublicId), proposal]));
    const loaded = loadedTypes ? new Set(loadedTypes) : null;
    const linked = new Set<string>();
    const byItem: Record<string, LegacyItemGap> = {};
    const counts: Record<LegacyGapKind, number> = { removed: 0, renamed: 0, institutionChanged: 0 };

    for (const item of items) {
        if (!item.entityType || !item.entityPublicId) continue;
        const key = legacyEntityKey(item.entityType, item.entityPublicId);
        linked.add(key);
        const proposal = current.get(key) ?? null;
        const kinds: LegacyGapKind[] = [];
        if (!proposal) {
            if (!loaded || loaded.has(item.entityType)) kinds.push('removed');
        } else {
            const saved = parseLegacySnapshot(item.snapshot);
            if (saved) {
                if (!GENERATED_NAME_TYPES.has(item.entityType) && saved.name !== proposal.snapshot.name) kinds.push('renamed');
                if ((saved.institution ?? '') !== (proposal.snapshot.institution ?? '')) kinds.push('institutionChanged');
            }
        }
        if (!kinds.length) continue;
        kinds.forEach((kind) => (counts[kind] += 1));
        byItem[item.publicId] = { publicId: item.publicId, kinds, proposal };
    }

    const newProposals = proposals.filter(
        (proposal) => proposal.suggested !== false && !linked.has(legacyEntityKey(proposal.entityType, proposal.entityPublicId))
    );
    return { byItem, newProposals, counts };
}
