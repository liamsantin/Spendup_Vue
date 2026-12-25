<script setup lang="ts">
/**
 * Une partie du dossier : complétude, éléments dans leur ordre, monter / descendre (boutons natifs, donc au clavier),
 * modifier, supprimer. Un texte resté chiffré (illisible sur cet appareil) s'affiche avec un cadenas. Phase 2 : copie
 * de l'entité liée et ses écarts, propositions de la partie.
 */
defineOptions({ name: 'LegacySectionCard' });

import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { ArrowDownIcon, ArrowUpIcon, LockIcon, PencilIcon, PlusIcon, TrashIcon } from 'vue-tabler-icons';
import LegacyItemSnapshot from '@/features/legacy/components/LegacyItemSnapshot.vue';
import LegacySectionProposals from '@/features/legacy/components/LegacySectionProposals.vue';
import { isLegacyCipher } from '@/features/legacy/cipher';
import type { LegacyItemGap } from '@/features/legacy/prefill/gaps';
import type { LegacyProposal } from '@/features/legacy/prefill/types';
import { LEGACY_SECTION_ICONS } from '@/features/legacy/sections';
import type { LegacyItem, LegacySection } from '@/features/legacy/types';

const props = defineProps<{
    section: LegacySection;
    items: LegacyItem[];
    canWrite: boolean;
    acting: boolean;
    /** Entités proposées pour cette partie. */
    proposals?: LegacyProposal[];
    /** Écarts par élément (`publicId`). */
    gaps?: Record<string, LegacyItemGap>;
}>();

const emit = defineEmits<{
    add: [section: LegacySection];
    edit: [item: LegacyItem];
    remove: [item: LegacyItem];
    move: [item: LegacyItem, direction: -1 | 1];
    addProposal: [proposal: LegacyProposal];
    dismissProposal: [proposal: LegacyProposal];
    refresh: [item: LegacyItem];
}>();

const { t } = useI18n();

const icon = computed(() => LEGACY_SECTION_ICONS[props.section]);
const headingId = computed(() => `legacy-section-${props.section}`);
const filled = computed(() => props.items.length > 0);

/** Libellé lisible d'un titre (cadenas si illisible) pour les noms accessibles des boutons. */
function titleOf(item: LegacyItem): string {
    return isLegacyCipher(item.title) ? t('legacyPage.locked') : item.title;
}
</script>

<template>
    <section class="su-section legacy-section" :aria-labelledby="headingId" :data-test="`legacy-section-${section}`">
        <header class="su-section__head">
            <div class="legacy-section__heading">
                <component :is="icon" size="20" aria-hidden="true" class="legacy-section__icon" />
                <div>
                    <h2 :id="headingId">{{ t(`legacyPage.sections.${section}.label`) }}</h2>
                    <p>{{ t(`legacyPage.sections.${section}.hint`) }}</p>
                </div>
            </div>
            <div class="legacy-section__meta">
                <span
                    class="su-chip"
                    :style="{ '--chip-color': filled ? 'var(--green)' : 'var(--gray)' }"
                    :data-test="`legacy-section-${section}-status`"
                >
                    {{ filled ? t('legacyPage.section.filled') : t('legacyPage.section.toFill') }}
                </span>
                <span class="legacy-section__count">{{ t('legacyPage.section.count', { count: items.length }, items.length) }}</span>
            </div>
        </header>

        <ol v-if="items.length" class="legacy-section__list">
            <li v-for="(item, index) in items" :key="item.publicId" class="legacy-item" :data-test="`legacy-item-${item.publicId}`">
                <div class="legacy-item__content">
                    <p class="legacy-item__title">
                        <template v-if="isLegacyCipher(item.title)">
                            <LockIcon size="14" aria-hidden="true" /> {{ t('legacyPage.locked') }}
                        </template>
                        <template v-else>{{ item.title }}</template>
                    </p>
                    <p v-if="item.location" class="legacy-item__location">
                        <template v-if="isLegacyCipher(item.location)">
                            <LockIcon size="14" aria-hidden="true" /> {{ t('legacyPage.locked') }}
                        </template>
                        <template v-else>{{ t('legacyPage.item.location', { location: item.location }) }}</template>
                    </p>
                    <p v-if="item.body" class="legacy-item__body">
                        <template v-if="isLegacyCipher(item.body)">
                            <LockIcon size="14" aria-hidden="true" /> {{ t('legacyPage.locked') }}
                        </template>
                        <template v-else>{{ item.body }}</template>
                    </p>
                    <LegacyItemSnapshot
                        :item="item"
                        :gap="gaps?.[item.publicId] ?? null"
                        :can-write="canWrite"
                        :acting="acting"
                        @refresh="emit('refresh', $event)"
                    />
                </div>
                <div class="legacy-item__actions">
                    <button
                        v-if="canWrite"
                        type="button"
                        class="su-btn su-btn--sm su-btn--ghost"
                        :disabled="acting || index === 0"
                        :aria-label="t('legacyPage.item.moveUp', { title: titleOf(item) })"
                        :title="t('legacyPage.item.moveUp', { title: titleOf(item) })"
                        :data-test="`legacy-item-up-${item.publicId}`"
                        @click="emit('move', item, -1)"
                    >
                        <ArrowUpIcon size="16" aria-hidden="true" />
                    </button>
                    <button
                        v-if="canWrite"
                        type="button"
                        class="su-btn su-btn--sm su-btn--ghost"
                        :disabled="acting || index === items.length - 1"
                        :aria-label="t('legacyPage.item.moveDown', { title: titleOf(item) })"
                        :title="t('legacyPage.item.moveDown', { title: titleOf(item) })"
                        :data-test="`legacy-item-down-${item.publicId}`"
                        @click="emit('move', item, 1)"
                    >
                        <ArrowDownIcon size="16" aria-hidden="true" />
                    </button>
                    <button
                        v-if="canWrite"
                        type="button"
                        class="su-btn su-btn--sm su-btn--ghost"
                        :disabled="acting"
                        :aria-label="t('legacyPage.item.edit', { title: titleOf(item) })"
                        :title="t('legacyPage.item.edit', { title: titleOf(item) })"
                        :data-test="`legacy-item-edit-${item.publicId}`"
                        @click="emit('edit', item)"
                    >
                        <PencilIcon size="16" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        class="su-btn su-btn--sm su-btn--ghost"
                        :disabled="acting"
                        :aria-label="t('legacyPage.item.delete', { title: titleOf(item) })"
                        :title="t('legacyPage.item.delete', { title: titleOf(item) })"
                        :data-test="`legacy-item-delete-${item.publicId}`"
                        @click="emit('remove', item)"
                    >
                        <TrashIcon size="16" aria-hidden="true" />
                    </button>
                </div>
            </li>
        </ol>
        <p v-else class="legacy-section__empty">{{ t('legacyPage.section.empty') }}</p>

        <LegacySectionProposals
            :section="section"
            :proposals="proposals ?? []"
            :can-write="canWrite"
            :acting="acting"
            @add="emit('addProposal', $event)"
            @dismiss="emit('dismissProposal', $event)"
        />

        <button
            v-if="canWrite"
            type="button"
            class="su-btn su-btn--sm legacy-section__add"
            :disabled="acting"
            :data-test="`legacy-section-${section}-add`"
            @click="emit('add', section)"
        >
            <PlusIcon size="16" aria-hidden="true" />
            {{ t('legacyPage.section.add') }}
        </button>
    </section>
</template>

<style scoped>
/* étroit : l'état passe sous le titre, les boutons sous le texte */
.legacy-section .su-section__head {
    flex-wrap: wrap;
    gap: 8px 16px;
}

.legacy-section__heading {
    display: flex;
    flex: 1 1 14rem;
    align-items: flex-start;
    gap: 10px;
    min-width: 0;
}

.legacy-section__icon {
    flex: none;
    margin-top: 1px;
    color: var(--ink);
}

.legacy-section__meta {
    display: flex;
    flex: none;
    align-items: center;
    gap: 10px;
}

.legacy-section__count {
    color: var(--gray);
    font-size: 13px;
    white-space: nowrap;
}

.legacy-section__list {
    margin: 0 0 12px;
    padding: 0;
    list-style: none;
}

.legacy-item {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px 12px;
    padding: 10px 0;
    border-top: 1px solid var(--line);
}

.legacy-item:first-child {
    border-top: 0;
}

.legacy-item__content {
    flex: 1 1 12rem;
    min-width: 0;
}

.legacy-item__title {
    margin: 0;
    font-weight: 600;
}

.legacy-item__location,
.legacy-item__body {
    margin: 4px 0 0;
    color: var(--gray);
    font-size: 13px;
    white-space: pre-line;
    overflow-wrap: anywhere;
}

.legacy-item__actions {
    display: flex;
    flex: none;
    gap: 4px;
    margin-left: auto;
}

.legacy-section__empty {
    margin: 0 0 12px;
    color: var(--gray);
    font-size: 13px;
}
</style>
