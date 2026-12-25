<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppDataTable, { type AppDataTableSort } from '@/components/shared/data-table/AppDataTable.vue';
import type { Tier } from '@/features/tiers/types';
import type { TierSort } from '@/features/tiers/format';
import TierTableRow from '@/features/tiers/components/list/TierTableRow.vue';

/* Colonnes du tableau éditorial, dans l’ordre d’affichage : nom, type, rôle, puis les coordonnées. */
const COLUMN_SORT = {
    name: { asc: 'nameAsc', desc: 'nameDesc' },
    nature: { asc: 'natureAsc', desc: 'natureDesc' },
    roles: { asc: 'rolesAsc', desc: 'rolesDesc' },
    email: { asc: 'emailAsc', desc: 'emailDesc' },
    phone: { asc: 'phoneAsc', desc: 'phoneDesc' },
    website: { asc: 'websiteAsc', desc: 'websiteDesc' }
} as const satisfies Record<string, { asc: TierSort; desc: TierSort }>;

const props = defineProps<{
    items: Tier[];
    acting?: boolean;
    sort?: TierSort;
}>();

const emit = defineEmits<{
    open: [tier: Tier];
    edit: [tier: Tier];
    delete: [tier: Tier];
    sort: [value: TierSort];
}>();

const { t } = useI18n();

const COLUMN_WIDTH = {
    name: '27%',
    nature: '14%',
    roles: '15%',
    email: '20%',
    phone: '12%',
    website: '12%'
} as const;

const columns = computed(() =>
    (Object.keys(COLUMN_SORT) as Array<keyof typeof COLUMN_SORT>).map((key) => ({
        key,
        label: t(`tiersPage.columns.${key}`),
        sortable: true,
        width: COLUMN_WIDTH[key]
    }))
);

const sortKey = computed(() => {
    const current = props.sort ?? 'nameAsc';
    return (
        (Object.keys(COLUMN_SORT) as Array<keyof typeof COLUMN_SORT>).find((key) => {
            const pair = COLUMN_SORT[key];
            return pair.asc === current || pair.desc === current;
        }) ?? null
    );
});

const sortDirection = computed<'asc' | 'desc' | null>(() => {
    if (!sortKey.value) return null;
    return COLUMN_SORT[sortKey.value].desc === props.sort ? 'desc' : 'asc';
});

function onSort(value: AppDataTableSort) {
    const pair = COLUMN_SORT[value.key as keyof typeof COLUMN_SORT];
    if (!pair) return;
    emit('sort', pair[value.direction]);
}
</script>

<template>
    <AppDataTable
        :caption="t('tiersPage.title')"
        :columns="columns"
        :sort-key="sortKey"
        :sort-direction="sortDirection"
        :sort-asc-label="t('tiersPage.sort.asc')"
        :sort-desc-label="t('tiersPage.sort.desc')"
        @sort="onSort"
    >
        <template #head-end />
        <TierTableRow
            v-for="(tier, index) in items"
            :key="tier.publicId"
            :tier="tier"
            :acting="acting"
            :style="{ '--i': index }"
            @open="emit('open', $event)"
            @edit="emit('edit', $event)"
            @delete="emit('delete', $event)"
        />
    </AppDataTable>
</template>

<style scoped>
/* tableau étroit (tablette, menu latéral ouvert) : nom, nature et rôles restent lisibles, les coordonnées sont dans la fiche */
@container tiers (max-width: 799.98px) {
    :deep(:is(col, th, td):nth-child(n + 4):nth-child(-n + 6)) {
        display: none;
    }

    /* la place rendue va aux trois colonnes restantes (leur largeur est posée en ligne par le tableau) */
    :deep(col:nth-child(1)) {
        width: 41% !important;
    }

    :deep(col:nth-child(2)) {
        width: 22% !important;
    }

    :deep(col:nth-child(3)) {
        width: 20.5% !important;
    }
}
</style>
