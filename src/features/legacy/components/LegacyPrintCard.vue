<script setup lang="ts">
/**
 * Impression du dossier et kit de récupération du Coffre (roadmap phase 3) : conseils de rangement, rappel que
 * l'impression vieillit, état du code de récupération. Jamais soumis à l'offre (principe 10) ; fonctionne aussi quand la
 * clé est illisible (les champs restent marqués illisibles).
 */
defineOptions({ name: 'LegacyPrintCard' });

import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { FileTextIcon, KeyIcon, PrinterIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import LegacyDossierPrint from '@/features/legacy/components/print/LegacyDossierPrint.vue';
import LegacyVaultKitPrint from '@/features/legacy/components/print/LegacyVaultKitPrint.vue';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import { SETTINGS_PATHS } from '@/features/user-settings/settings-paths';
import { useVaultStore } from '@/features/vault/stores/vault-store';

const { t } = useI18n();
const store = useLegacyStore();
const vault = useVaultStore();

const dossierOpen = ref(false);
const notaryOpen = ref(false);
const kitOpen = ref(false);
/** En démo il n'y a pas de Coffre : pas d'alerte sur le code de récupération. */
const missingRecovery = computed(() => vault.exists && !vault.hasRecovery);
</script>

<template>
    <section v-if="store.dossier" class="su-section" data-test="legacy-print-card">
        <header class="su-section__head">
            <div>
                <h2>{{ t('legacyPage.print.title') }}</h2>
                <p>{{ t('legacyPage.print.text') }}</p>
            </div>
        </header>
        <ul class="legacy-print-card__tips" data-test="legacy-print-tips">
            <li>{{ t('legacyPage.print.tips.testament') }}</li>
            <li>{{ t('legacyPage.print.tips.notary') }}</li>
            <li>{{ t('legacyPage.print.tips.relative') }}</li>
            <li>{{ t('legacyPage.print.tips.aging') }}</li>
        </ul>
        <div class="legacy-print-card__actions">
            <button type="button" class="su-btn su-btn--ink" data-test="legacy-print-open" @click="dossierOpen = true">
                <PrinterIcon size="16" aria-hidden="true" />
                {{ t('legacyPage.print.openDossier') }}
            </button>
            <button type="button" class="su-btn" data-test="legacy-print-notary-open" @click="notaryOpen = true">
                <FileTextIcon size="16" aria-hidden="true" />
                {{ t('legacyPage.print.openNotary') }}
            </button>
        </div>
        <p class="legacy-print-card__text legacy-print-card__note">{{ t('legacyPage.print.notaryText') }}</p>

        <h3 class="legacy-print-card__subtitle">{{ t('legacyPage.print.kitTitle') }}</h3>
        <p class="legacy-print-card__text">{{ t('legacyPage.print.kitText') }}</p>
        <AppAlert v-if="missingRecovery" type="warning" class="mb-3" data-test="legacy-print-no-recovery">
            {{ t('legacyPage.print.noRecovery') }}
            <RouterLink :to="SETTINGS_PATHS.security" class="su-link">{{ t('legacyPage.vault.securityLink') }}</RouterLink>
        </AppAlert>
        <div class="legacy-print-card__actions">
            <button type="button" class="su-btn" data-test="legacy-print-kit-open" @click="kitOpen = true">
                <KeyIcon size="16" aria-hidden="true" />
                {{ t('legacyPage.print.openKit') }}
            </button>
        </div>

        <LegacyDossierPrint v-model="dossierOpen" />
        <LegacyDossierPrint v-model="notaryOpen" notary />
        <LegacyVaultKitPrint v-model="kitOpen" />
    </section>
</template>

<style scoped>
.legacy-print-card__tips {
    margin: 0 0 12px;
    padding-left: 20px;
    color: var(--gray);
    font-size: 14px;
}

.legacy-print-card__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
}

.legacy-print-card__note {
    margin: 8px 0 0;
}

.legacy-print-card__subtitle {
    margin: 20px 0 4px;
    font-size: 15px;
}

.legacy-print-card__text {
    margin: 0 0 12px;
    color: var(--gray);
    font-size: 14px;
}
</style>
