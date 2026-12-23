<script setup lang="ts">
/**
 * Bouton « Continuer avec Infomaniak » : ouvre la page d'Infomaniak dans une fenêtre et émet le code obtenu
 * (connexion, inscription ou confirmation d'identité). Rien n'est chargé d'Infomaniak avant le clic.
 * Masqué si la connexion n'est pas configurée ou dans l'app de bureau ; `showUnavailable` affiche alors une phrase
 * (confirmation d'identité, où le bouton est la seule issue).
 */
import { computed, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { LoginIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import { cancelInfomaniakOAuth, infomaniakErrorKey, isInfomaniakConfigured, requestInfomaniakCode } from '@/features/auth/infomaniak-oauth';
import type { InfomaniakCodeProof } from '@/features/auth/types';
import AppButton from '@/components/shared/button/AppButton.vue';

const props = withDefaults(defineProps<{ label?: string; showUnavailable?: boolean }>(), {
    label: undefined,
    showUnavailable: false
});

const emit = defineEmits<{ code: [proof: InfomaniakCodeProof] }>();

const { t } = useI18n();
const configured = isInfomaniakConfigured();
const waiting = ref(false);
const error = ref<string | null>(null);
const displayLabel = computed(() => props.label ?? t('auth.infomaniak.signIn'));

/** Ouvre la fenêtre dans le clic lui-même (sinon le navigateur la bloque), puis attend le code. */
function onClick() {
    if (waiting.value) return;
    error.value = null;
    waiting.value = true;
    requestInfomaniakCode()
        .then((proof) => emit('code', proof))
        .catch((e: unknown) => {
            const key = infomaniakErrorKey(e);
            error.value = key ? t(key) : null;
        })
        .finally(() => {
            waiting.value = false;
        });
}

onUnmounted(() => {
    if (waiting.value) cancelInfomaniakOAuth();
});
</script>

<template>
    <div v-if="configured" class="infomaniak-signin">
        <button type="button" class="su-btn auth-submit" :disabled="waiting" data-testid="infomaniak-signin" @click="onClick">
            <span v-if="waiting" class="su-spin" aria-hidden="true" />
            <LoginIcon v-else :size="18" stroke-width="1.8" />
            {{ displayLabel }}
        </button>
        <div v-if="waiting" class="infomaniak-signin__status d-flex align-center ga-3 mt-3 pa-3 rounded" role="status" aria-live="polite">
            <span class="text-body-2">{{ t('auth.infomaniak.waiting') }}</span>
            <AppButton class="ms-auto text-none" variant="text" size="small" color="primary" @click="cancelInfomaniakOAuth">
                {{ t('common.cancel') }}
            </AppButton>
        </div>
        <AppAlert v-if="error" type="warning" class="mt-2">{{ error }}</AppAlert>
    </div>
    <p v-else-if="showUnavailable" class="text-subtitle-2 text-medium-emphasis mb-2">{{ t('auth.infomaniak.unavailable') }}</p>
</template>

<style scoped lang="scss">
.infomaniak-signin__status {
    background: rgba(var(--app-theme-primary), 0.08);
    border: 1px solid rgba(var(--app-theme-primary), 0.2);
}
</style>
