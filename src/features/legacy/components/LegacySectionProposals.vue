<script setup lang="ts">
/**
 * Entités du compte proposées pour une partie (pas encore liées) : « ajouter » une par une (écriture, principe 6) ou
 * « écarter » pour la session (rien n'est enregistré).
 */
defineOptions({ name: 'LegacySectionProposals' });

import { useI18n } from 'vue-i18n';
import { PlusIcon, SparklesIcon, XIcon } from 'vue-tabler-icons';
import { formatLegacyAmount } from '@/features/legacy/format';
import { legacyEntityKey, type LegacyProposal } from '@/features/legacy/prefill/types';
import type { LegacySection } from '@/features/legacy/types';

defineProps<{
    section: LegacySection;
    proposals: LegacyProposal[];
    canWrite: boolean;
    acting: boolean;
}>();

const emit = defineEmits<{
    add: [proposal: LegacyProposal];
    dismiss: [proposal: LegacyProposal];
}>();

const { t, locale } = useI18n();

function summary(proposal: LegacyProposal): string {
    const parts = [t(`legacyPage.entityTypes.${proposal.entityType}`)];
    if (proposal.snapshot.institution) parts.push(proposal.snapshot.institution);
    if (proposal.snapshot.amount != null)
        parts.push(formatLegacyAmount(proposal.snapshot.amount, proposal.snapshot.currency, locale.value));
    return parts.join(' · ');
}
</script>

<template>
    <div v-if="proposals.length" class="legacy-proposals" :data-test="`legacy-proposals-${section}`">
        <p class="legacy-proposals__title">
            <SparklesIcon size="14" aria-hidden="true" />
            {{ t('legacyPage.proposals.title', { count: proposals.length }, proposals.length) }}
        </p>
        <ul class="legacy-proposals__list">
            <li
                v-for="proposal in proposals"
                :key="legacyEntityKey(proposal.entityType, proposal.entityPublicId)"
                class="legacy-proposals__item"
                :data-test="`legacy-proposal-${proposal.entityType}-${proposal.entityPublicId}`"
            >
                <div class="legacy-proposals__content">
                    <span class="legacy-proposals__name">{{ proposal.title }}</span>
                    <span class="legacy-proposals__meta">{{ summary(proposal) }}</span>
                </div>
                <div class="legacy-proposals__actions">
                    <button
                        v-if="canWrite"
                        type="button"
                        class="su-btn su-btn--sm"
                        :disabled="acting"
                        :aria-label="t('legacyPage.proposals.add', { title: proposal.title })"
                        :data-test="`legacy-proposal-add-${proposal.entityPublicId}`"
                        @click="emit('add', proposal)"
                    >
                        <PlusIcon size="14" aria-hidden="true" />
                        {{ t('legacyPage.proposals.addShort') }}
                    </button>
                    <button
                        type="button"
                        class="su-btn su-btn--sm su-btn--ghost"
                        :aria-label="t('legacyPage.proposals.dismiss', { title: proposal.title })"
                        :title="t('legacyPage.proposals.dismiss', { title: proposal.title })"
                        :data-test="`legacy-proposal-dismiss-${proposal.entityPublicId}`"
                        @click="emit('dismiss', proposal)"
                    >
                        <XIcon size="14" aria-hidden="true" />
                    </button>
                </div>
            </li>
        </ul>
    </div>
</template>

<style scoped>
.legacy-proposals {
    margin: 0 0 12px;
    padding: 10px 12px;
    border: 1px dashed var(--line);
    border-radius: 8px;
}

.legacy-proposals__title {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0 0 6px;
    color: var(--gray);
    font-size: 13px;
}

.legacy-proposals__list {
    margin: 0;
    padding: 0;
    list-style: none;
}

.legacy-proposals__item {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    padding: 6px 0;
}

.legacy-proposals__content {
    display: flex;
    flex: 1 1 10rem;
    flex-direction: column;
    min-width: 0;
}

.legacy-proposals__name {
    font-weight: 600;
    overflow-wrap: anywhere;
}

.legacy-proposals__meta {
    color: var(--gray);
    font-size: 13px;
}

.legacy-proposals__actions {
    display: flex;
    flex: none;
    gap: 4px;
    margin-left: auto;
}
</style>
