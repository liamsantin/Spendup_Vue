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
import { formatLegacyAmount, formatLegacyDate } from '@/features/legacy/format';
import type { LegacyItemGap } from '@/features/legacy/prefill/gaps';
import { parseLegacySnapshot } from '@/features/legacy/snapshot';
import type { LegacyItem } from '@/features/legacy/types';

const props = defineProps<{
    item: LegacyItem;
    gap?: LegacyItemGap | null;
    canWrite: boolean;
    acting: boolean;
}>();

const emit = defineEmits<{ refresh: [item: LegacyItem] }>();

const { t, locale } = useI18n();

/** Détails connus (libellé traduit) ; une clé inconnue s'affiche telle quelle. */
const DETAIL_KEYS = new Set([
    'account',
    'symbol',
    'quantity',
    'pillar',
    'model',
    'endDate',
    'renewalDate',
    'dueDate',
    'documentDate',
    'direction',
    'phone',
    'email',
    'avsMonthlyPension',
    'lppCapital',
    'lppAnnualPension',
    'pillar3aCapital'
]);
const DATE_KEYS = new Set(['endDate', 'renewalDate', 'dueDate', 'documentDate']);
const AMOUNT_KEYS = new Set(['avsMonthlyPension', 'lppCapital', 'lppAnnualPension', 'pillar3aCapital']);

const linked = computed(() => !!props.item.entityType && !!props.item.entityPublicId);
const unreadable = computed(() => isLegacyCipher(props.item.snapshot));
const snapshot = computed(() => parseLegacySnapshot(props.item.snapshot));
const asOf = computed(() => formatLegacyDate(props.item.snapshotAt, locale.value));
const canRefresh = computed(() => props.canWrite && !!props.gap?.proposal);

function detailValue(key: string, value: string): string {
    if (DATE_KEYS.has(key)) return formatLegacyDate(value, locale.value);
    if (AMOUNT_KEYS.has(key) && Number.isFinite(Number(value))) return formatLegacyAmount(Number(value), 'CHF', locale.value);
    if (key === 'direction' && (value === 'lent' || value === 'borrowed')) return t(`legacyPage.snapshot.direction.${value}`);
    return value;
}

const rows = computed(() => {
    const current = snapshot.value;
    if (!current) return [];
    const list: { key: string; label: string; value: string }[] = [];
    if (current.institution) list.push({ key: 'institution', label: t('legacyPage.snapshot.institution'), value: current.institution });
    if (current.reference) list.push({ key: 'reference', label: t('legacyPage.snapshot.reference'), value: current.reference });
    if (current.amount != null) {
        list.push({
            key: 'amount',
            label: t('legacyPage.snapshot.amount'),
            value: formatLegacyAmount(current.amount, current.currency, locale.value)
        });
    }
    for (const [key, value] of Object.entries(current.details ?? {})) {
        list.push({ key, label: DETAIL_KEYS.has(key) ? t(`legacyPage.snapshot.details.${key}`) : key, value: detailValue(key, value) });
    }
    return list;
});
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
