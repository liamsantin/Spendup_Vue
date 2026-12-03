<script setup lang="ts">
/**
 * Export des données du compte (art. 28 LPD) : un ZIP avec toutes les données, champs du Coffre déchiffrés sur l'appareil.
 */
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import { useAccountExport } from '@/features/user-settings/composables/useAccountExport';

const { t } = useI18n();
const { running, error, state, stats, progress, documents, run } = useAccountExport();
</script>

<template>
    <section class="su-settings account-export">
        <div class="su-settings__lead">
            <h2>{{ t('userSettings.accountExport.title') }}</h2>
            <p>{{ t('userSettings.accountExport.subtitle') }}</p>
        </div>
        <AppAlert v-if="error" type="error" class="mb-3" closable @dismiss="error = null">{{ error }}</AppAlert>
        <AppAlert v-else-if="state === 'vaultLocked'" type="warning" class="mb-3">
            {{ t('userSettings.accountExport.vaultLocked') }}
        </AppAlert>
        <AppAlert v-else-if="state === 'done'" type="success" class="mb-3">
            {{ t('userSettings.accountExport.done') }}
            <template v-if="stats?.unreadable"> {{ t('userSettings.accountExport.unreadable', { count: stats.unreadable }) }}</template>
            <template v-if="documents?.skipped">
                {{ t('userSettings.accountExport.documentsSkipped', { count: documents.skipped }) }}</template
            >
        </AppAlert>
        <ul class="account-export__list">
            <li>{{ t('userSettings.accountExport.contentJson') }}</li>
            <li>{{ t('userSettings.accountExport.contentCsv') }}</li>
            <li>{{ t('userSettings.accountExport.contentFiles') }}</li>
        </ul>
        <p class="account-export__note">{{ t('userSettings.accountExport.limit') }}</p>
        <button type="button" class="su-btn su-btn--ink" :disabled="running" data-testid="account-export-button" @click="run">
            <span v-if="running" class="su-spin" />
            <template v-if="progress">{{ t('userSettings.accountExport.progress', progress) }}</template>
            <template v-else>{{ t('userSettings.accountExport.button') }}</template>
        </button>
    </section>
</template>

<style scoped>
.account-export__list {
    margin: 0 0 12px;
    padding-left: 20px;
}

.account-export__note {
    margin: 0 0 12px;
    font-size: 0.875rem;
    opacity: 0.8;
}
</style>
