<script setup lang="ts">
/**
 * Copie datée de l'entité liée à un élément (champs utiles + « au <date> »), écarts avec l'entité actuelle et bouton
 * « mettre à jour » (écriture : seulement si le dossier est modifiable).
 */
defineOptions({ name: 'LegacyItemSnapshot' });

import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { LinkIcon, LockIcon, RefreshIcon } from 'vue-tabler-icons';
import { isLegacyCipher } from '@/features/legacy/cipher';
import { formatLegacyDate } from '@/features/legacy/format';
import type { LegacyItemGap } from '@/features/legacy/prefill/gaps';
import { parseLegacySnapshot } from '@/features/legacy/snapshot';
import { legacySnapshotRows } from '@/features/legacy/snapshot-rows';
import type { LegacyItem } from '@/features/legacy/types';

const props = defineProps<{
    item: LegacyItem;
    gap?: LegacyItemGap | null;
    canWrite: boolean;
    acting: boolean;
}>();

const emit = defineEmits<{ refresh: [item: LegacyItem] }>();

const { t, locale } = useI18n();

const linked = computed(() => !!props.item.entityType && !!props.item.entityPublicId);
const unreadable = computed(() => isLegacyCipher(props.item.snapshot));
const snapshot = computed(() => parseLegacySnapshot(props.item.snapshot));
const asOf = computed(() => formatLegacyDate(props.item.snapshotAt, locale.value));
const canRefresh = computed(() => props.canWrite && !!props.gap?.proposal);

const rows = computed(() => legacySnapshotRows(snapshot.value, t, locale.value));
</script>

<template>
    <div v-if="linked" class="legacy-snapshot" :data-test="`legacy-snapshot-${item.publicId}`">
        <p class="legacy-snapshot__head">
            <LinkIcon size="14" aria-hidden="true" />
            <span>{{ t(`legacyPage.entityTypes.${item.entityType}`) }}</span>
            <span v-if="asOf" class="legacy-snapshot__date">· {{ t('legacyPage.snapshot.asOf', { date: asOf }) }}</span>
        </p>
        <p v-if="unreadable" class="legacy-snapshot__locked"><LockIcon size="14" aria-hidden="true" /> {{ t('legacyPage.locked') }}</p>
        <dl v-else-if="rows.length" class="legacy-snapshot__rows">
            <div v-for="row in rows" :key="row.key" class="legacy-snapshot__row">
                <dt>{{ row.label }}</dt>
                <dd>{{ row.value }}</dd>
            </div>
        </dl>
        <div v-if="gap" class="legacy-snapshot__gaps">
            <span
                v-for="kind in gap.kinds"
                :key="kind"
                class="su-chip"
                :style="{ '--chip-color': kind === 'removed' ? 'var(--danger)' : 'var(--violet)' }"
                :data-test="`legacy-gap-${item.publicId}-${kind}`"
            >
                {{ t(`legacyPage.gaps.kinds.${kind}`) }}
            </span>
            <button
                v-if="canRefresh"
                type="button"
                class="su-btn su-btn--sm"
                :disabled="acting"
                :data-test="`legacy-gap-refresh-${item.publicId}`"
                @click="emit('refresh', item)"
            >
                <RefreshIcon size="14" aria-hidden="true" />
                {{ t('legacyPage.gaps.refresh') }}
            </button>
        </div>
    </div>
</template>

<style scoped>
.legacy-snapshot {
    margin-top: 6px;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: 8px;
    font-size: 13px;
}

.legacy-snapshot__head,
.legacy-snapshot__locked {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: var(--gray);
}

.legacy-snapshot__date {
    white-space: nowrap;
}

.legacy-snapshot__rows {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 2px 12px;
    margin: 6px 0 0;
}

.legacy-snapshot__row {
    display: contents;
}

.legacy-snapshot__row dt {
    color: var(--gray);
}

.legacy-snapshot__row dd {
    margin: 0;
    overflow-wrap: anywhere;
}

.legacy-snapshot__gaps {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: 8px;
}
</style>
