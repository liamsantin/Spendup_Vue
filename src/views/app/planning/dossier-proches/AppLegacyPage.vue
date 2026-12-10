<script setup lang="ts">
import { onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import { LegacyDisclaimer, LegacyDossierView, LegacyEntrustedCard, LegacyVaultRequired, useLegacyStore } from '@/features/legacy';
import { useVaultStore } from '@/features/vault/stores/vault-store';

const { t } = useI18n();
const store = useLegacyStore();
const vault = useVaultStore();

onMounted(() => {
    void store.load();
});

// Coffre ouvert par la phrase (VaultHost) pendant que la page attend : on recharge.
watch(
    () => vault.locked,
    (locked, wasLocked) => {
        if (!locked && wasLocked && store.access !== 'ready') void store.load();
    }
);
</script>

<template>
    <AppPageShell :title="t('legacyPage.title')" :subtitle="t('legacyPage.subtitle')">
        <div class="legacy-page">
            <LegacyDisclaimer />
            <AppAlert v-if="store.error" type="error" class="su-alert" closable data-test="legacy-error" @dismiss="store.clearError()">
                {{ store.error }}
            </AppAlert>
            <div v-if="store.loading && !store.loaded" class="su-loading">
                <span class="su-spin" />
            </div>
            <template v-else-if="store.loaded">
                <LegacyVaultRequired
                    v-if="store.access === 'noVault' || store.access === 'locked'"
                    :mode="store.access"
                    @ready="store.load()"
                />
                <LegacyDossierView v-else-if="store.access === 'ready'" />
                <LegacyEntrustedCard />
            </template>
        </div>
    </AppPageShell>
</template>

<style scoped>
.legacy-page {
    display: flex;
    flex-direction: column;
    gap: 24px;
}
</style>
