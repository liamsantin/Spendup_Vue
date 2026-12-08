import { computed, ref, shallowRef, type Ref } from 'vue';
import { computeLegacyGaps } from '@/features/legacy/prefill/gaps';
import { loadLegacyEntities } from '@/features/legacy/prefill/loader';
import { legacyEntityKey, type LegacyEntityCatalog, type LegacyPrefillLabels, type LegacyProposal } from '@/features/legacy/prefill/types';
import type { LegacyItem, LegacySection } from '@/features/legacy/types';

/**
 * Propositions et écarts du dossier : entités du compte lues à l'ouverture, écarts recalculés à chaque changement des
 * éléments, propositions écartées pour la session seulement (jamais enregistrées).
 */
export function createLegacyPrefill(items: Ref<LegacyItem[]>) {
    const catalog = shallowRef<LegacyEntityCatalog | null>(null);
    const entitiesLoading = ref(false);
    const dismissed = ref(new Set<string>());
    let seq = 0;

    const gaps = computed(() => computeLegacyGaps(items.value, catalog.value?.proposals ?? [], catalog.value?.loadedTypes ?? []));
    const proposals = computed(() =>
        gaps.value.newProposals.filter((proposal) => !dismissed.value.has(legacyEntityKey(proposal.entityType, proposal.entityPublicId)))
    );
    const proposalsBySection = computed(() => {
        const map = new Map<LegacySection, LegacyProposal[]>();
        for (const proposal of proposals.value) map.set(proposal.section, [...(map.get(proposal.section) ?? []), proposal]);
        return map;
    });
    /** Fichiers de la bibliothèque connus (lien depuis l'éditeur). */
    const fileEntities = computed(() => (catalog.value?.proposals ?? []).filter((proposal) => proposal.entityType === 'file'));

    /** Relit les entités du compte (jamais d'erreur : une source en échec est ignorée). */
    async function loadEntities(labels: LegacyPrefillLabels): Promise<void> {
        const current = ++seq;
        entitiesLoading.value = true;
        try {
            const next = await loadLegacyEntities(labels);
            if (current === seq) catalog.value = next;
        } catch {
            if (current === seq) catalog.value = null;
        } finally {
            if (current === seq) entitiesLoading.value = false;
        }
    }

    /** Écarte une proposition pour la session. */
    function dismissProposal(proposal: Pick<LegacyProposal, 'entityType' | 'entityPublicId'>): void {
        dismissed.value = new Set([...dismissed.value, legacyEntityKey(proposal.entityType, proposal.entityPublicId)]);
    }

    function resetPrefill(): void {
        seq += 1;
        catalog.value = null;
        entitiesLoading.value = false;
        dismissed.value = new Set();
    }

    return { catalog, entitiesLoading, gaps, proposals, proposalsBySection, fileEntities, loadEntities, dismissProposal, resetPrefill };
}
