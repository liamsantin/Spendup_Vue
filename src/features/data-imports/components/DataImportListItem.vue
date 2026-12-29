<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { ArrowBackUpIcon, DatabaseImportIcon, TrashIcon } from 'vue-tabler-icons';
import type { DataImport } from '@/features/data-imports/api';
import { contentSummary } from '@/features/data-imports/format';
import { formatImportTimestamp } from '@/features/imports/format';
import ImportStatusChip from '@/features/imports/components/list/ImportStatusChip.vue';
import { importDetailPath } from '@/features/imports/paths';

const props = defineProps<{ item: DataImport; acting?: boolean }>();
const emit = defineEmits<{ revert: []; remove: [] }>();

const { t, locale } = useI18n();

/** Comptes dont les transactions attendent encore une décision. */
const pending = computed(() => props.item.statements.filter(({ status }) => status === 'aValider' || status === 'erreur'));
</script>

<template>
    <div class="su-person data-import-row" :data-import-id="item.publicId">
        <span class="su-person__avatar su-person__avatar--tile su-tile--blue">
            <DatabaseImportIcon :size="18" stroke-width="1.7" aria-hidden="true" />
        </span>
        <div class="su-person__meta">
            <p class="su-person__name">{{ item.fileName }}</p>
            <p class="su-person__sub">{{ formatImportTimestamp(item.createdAt, locale) }}</p>
            <p class="su-person__sub">{{ contentSummary(item, locale) || t('dataImport.history.nothing') }}</p>
            <p v-for="statement in pending" :key="statement.publicId" class="su-person__sub">
                <RouterLink :to="importDetailPath(statement.publicId)" class="su-link">
                    {{ t('dataImport.history.pending', { name: statement.accountName }) }}
                </RouterLink>
            </p>
        </div>
        <ImportStatusChip :status="item.status" kind="import" />
        <div class="su-person__actions">
            <button v-if="item.revertableUntil" type="button" class="su-btn su-btn--sm" :disabled="acting" @click="emit('revert')">
                <ArrowBackUpIcon :size="16" stroke-width="1.6" aria-hidden="true" />
                {{ t('common.cancel') }}
            </button>
            <button
                type="button"
                class="su-orb su-orb--danger"
                :disabled="acting"
                :aria-label="t('dataImport.actions.removeNamed', { name: item.fileName })"
                @click="emit('remove')"
            >
                <TrashIcon :size="16" stroke-width="1.6" aria-hidden="true" />
            </button>
        </div>
    </div>
</template>

<style scoped>
.data-import-row {
    cursor: default;
}

.data-import-row .su-person__sub {
    white-space: normal;
}

@media (max-width: 767px) {
    .data-import-row {
        flex-wrap: wrap;
        gap: 8px 14px;
    }

    .data-import-row .su-person__meta {
        flex-basis: calc(100% - 50px);
    }
}
</style>
