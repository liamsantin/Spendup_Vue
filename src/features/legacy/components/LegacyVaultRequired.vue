<script setup lang="ts">
/**
 * Coffre requis : absent (invitation à l'activer, gratuit, ou lien vers les paramètres de sécurité) ou fermé sur cet
 * appareil (demande de la phrase, prise en charge par `VaultHost`).
 */
defineOptions({ name: 'LegacyVaultRequired' });

import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { LockIcon } from 'vue-tabler-icons';
import VaultSetupDialog from '@/features/vault/components/VaultSetupDialog.vue';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { SETTINGS_PATHS } from '@/features/user-settings/settings-paths';

defineProps<{ mode: 'noVault' | 'locked' }>();
const emit = defineEmits<{ ready: [] }>();

const { t } = useI18n();
const vault = useVaultStore();
const setupOpen = ref(false);

function onCreated() {
    emit('ready');
}
</script>

<template>
    <section class="su-section legacy-vault" :data-test="`legacy-vault-${mode}`">
        <header class="su-section__head">
            <div>
                <h2>
                    <LockIcon size="18" aria-hidden="true" class="legacy-vault__icon" />
                    {{ mode === 'noVault' ? t('legacyPage.vault.noVaultTitle') : t('legacyPage.vault.lockedTitle') }}
                </h2>
                <p>{{ mode === 'noVault' ? t('legacyPage.vault.noVaultText') : t('legacyPage.vault.lockedText') }}</p>
            </div>
        </header>
        <div class="legacy-vault__actions">
            <template v-if="mode === 'noVault'">
                <button type="button" class="su-btn su-btn--ink" data-test="legacy-vault-activate" @click="setupOpen = true">
                    {{ t('legacyPage.vault.activate') }}
                </button>
                <RouterLink :to="SETTINGS_PATHS.security" class="su-link">{{ t('legacyPage.vault.securityLink') }}</RouterLink>
            </template>
            <button v-else type="button" class="su-btn su-btn--ink" data-test="legacy-vault-unlock" @click="vault.requestPhraseUnlock()">
                {{ t('legacyPage.vault.unlock') }}
            </button>
        </div>
        <VaultSetupDialog v-model="setupOpen" @created="onCreated" />
    </section>
</template>

<style scoped>
.legacy-vault__icon {
    vertical-align: -3px;
    margin-right: 4px;
}

.legacy-vault__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 16px;
}
</style>
