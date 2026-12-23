<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { BrandGoogleIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import {
    cancelGoogleDesktopOAuth,
    isGoogleDesktopBrowserOpenError,
    isGoogleDesktopCancelled,
    isGoogleDesktopConfigured,
    requestGoogleIdTokenDesktop
} from '@/features/auth/google-desktop-oauth';
import { isTauri } from '@/utils/helpers/platform-helpers';
import AppButton from '@/components/shared/button/AppButton.vue';
import AppProgressCircular from '@/components/shared/progress/AppProgressCircular.vue';

const props = defineProps<{
    label?: string;
}>();

const { t } = useI18n();
const displayLabel = computed(() => props.label || t('auth.google.signIn'));

const emit = defineEmits<{
    credential: [idToken: string];
}>();

const root = ref<HTMLElement | null>(null);
const container = ref<HTMLElement | null>(null);
const error = ref<string | null>(null);
const desktopBusy = ref(false);
/** `browser` = OAuth navigateur ; `session` = Google a validé, échange du token puis login API. */
const desktopPhase = ref<'browser' | 'session' | null>(null);
const desktopCancelling = ref(false);

const useDesktopFlow = isTauri();
const webClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const configured = computed(() => (useDesktopFlow ? isGoogleDesktopConfigured() : Boolean(webClientId)));

const desktopStatusText = computed(() => {
    if (desktopPhase.value === 'session') return t('auth.google.desktopWaitingSession');
    if (desktopPhase.value === 'browser') return t('auth.google.desktopWaitingBrowser');
    return '';
});

let resizeObserver: ResizeObserver | null = null;

/** Chargeur GIS partagé (évite des listeners `load` empilés à chaque mount). */
let gisScriptPromise: Promise<void> | null = null;

function isGisLoaded(): boolean {
    return typeof google !== 'undefined' && Boolean(google.accounts?.id);
}

/**
 * Web : le script Google n'est chargé qu'au clic (roadmap Conformité, P5). Aucun visiteur n'est envoyé chez
 * Google sans l'avoir choisi. Si le script est déjà chargé dans l'onglet, le bouton officiel s'affiche d'emblée.
 */
const webActivated = ref(!useDesktopFlow && isGisLoaded());
const webLoading = ref(false);

function loadGisScript(): Promise<void> {
    if (isGisLoaded()) {
        return Promise.resolve();
    }
    if (gisScriptPromise) return gisScriptPromise;

    gisScriptPromise = new Promise((resolve, reject) => {
        const fail = () => {
            const dead = document.getElementById('google-gis');
            dead?.remove();
            gisScriptPromise = null;
            reject(new Error(t('auth.google.scriptFailed')));
        };

        const existing = document.getElementById('google-gis') as HTMLScriptElement | null;
        if (existing) {
            if (typeof google !== 'undefined' && google.accounts?.id) {
                resolve();
                return;
            }
            // Script déjà en échec / bloqué : retirer et retenter un insert propre.
            if (existing.dataset.gisFailed === '1') {
                existing.remove();
            } else {
                existing.addEventListener('load', () => resolve(), { once: true });
                existing.addEventListener(
                    'error',
                    () => {
                        existing.dataset.gisFailed = '1';
                        fail();
                    },
                    { once: true }
                );
                return;
            }
        }
        const script = document.createElement('script');
        script.id = 'google-gis';
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.onload = () => resolve();
        script.onerror = () => {
            script.dataset.gisFailed = '1';
            fail();
        };
        document.head.appendChild(script);
    });

    return gisScriptPromise;
}

function buttonWidth(): number {
    const w = root.value?.clientWidth ?? 0;
    return Math.max(Math.round(w), 240);
}

async function renderGis() {
    error.value = null;
    if (!webClientId) return;
    try {
        await loadGisScript();
        await nextTick();
        if (!container.value || !root.value) return;

        container.value.innerHTML = '';
        google.accounts.id.initialize({
            client_id: webClientId,
            callback: (response) => {
                if (response.credential) {
                    emit('credential', response.credential);
                }
            }
        });

        google.accounts.id.renderButton(container.value, {
            theme: 'outline',
            size: 'large',
            width: buttonWidth(),
            text: 'continue_with',
            shape: 'pill'
        });
    } catch (e: unknown) {
        error.value = e instanceof Error ? e.message : String(e);
    }
}

async function onDesktopClick() {
    if (desktopBusy.value) return;
    error.value = null;
    desktopBusy.value = true;
    desktopPhase.value = 'browser';
    try {
        const idToken = await requestGoogleIdTokenDesktop({
            // Google a répondu : l'annulation n'a plus de sens, l'échange du token démarre.
            onAuthorized: () => {
                desktopPhase.value = 'session';
            }
        });
        // Annulation partie juste avant le retour de Google : on jette le token.
        if (desktopCancelling.value) return;
        emit('credential', idToken);
        // Laisse le parent démarrer loginWithGoogle avant de retirer le spinner.
        await new Promise((r) => setTimeout(r, 400));
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : String(e);
        if (isGoogleDesktopCancelled(e) || /access_denied/i.test(message)) {
            error.value = null;
        } else if (isGoogleDesktopBrowserOpenError(e)) {
            error.value = t('auth.google.desktopBrowserOpenFailed');
        } else if (/timed out/i.test(message)) {
            error.value = t('auth.google.desktopTimeout');
        } else if (/already in progress/i.test(message)) {
            error.value = t('auth.google.desktopInProgress');
        } else {
            error.value = import.meta.env.DEV ? `${t('auth.google.desktopFailed')} (${message})` : t('auth.google.desktopFailed');
        }
    } finally {
        desktopBusy.value = false;
        desktopPhase.value = null;
        desktopCancelling.value = false;
    }
}

/** Le navigateur ne signale pas la fermeture de l’onglet : l’abandon doit venir de l’utilisateur. */
async function cancelDesktopFlow() {
    if (desktopPhase.value !== 'browser' || desktopCancelling.value) return;
    desktopCancelling.value = true;
    try {
        await cancelGoogleDesktopOAuth();
    } catch {
        desktopCancelling.value = false;
    }
}

/** Clic sur le bouton Spend.Up : charge le script Google, puis affiche le bouton officiel à sa place. */
async function activateGis() {
    if (webLoading.value || webActivated.value) return;
    error.value = null;
    webLoading.value = true;
    try {
        await loadGisScript();
        webActivated.value = true;
        await renderGis();
        observeWidth();
    } catch (e: unknown) {
        error.value = e instanceof Error ? e.message : String(e);
    } finally {
        webLoading.value = false;
    }
}

/** Réaffiche le bouton officiel quand la largeur change (le bouton GIS a une largeur fixe). */
function observeWidth() {
    if (resizeObserver || !root.value || typeof ResizeObserver === 'undefined') return;
    let lastWidth = root.value.clientWidth;
    resizeObserver = new ResizeObserver(() => {
        const next = root.value?.clientWidth ?? 0;
        if (Math.abs(next - lastWidth) < 2) return;
        lastWidth = next;
        void renderGis();
    });
    resizeObserver.observe(root.value);
}

onMounted(() => {
    if (useDesktopFlow || !webActivated.value) return;
    void renderGis();
    observeWidth();
});

onUnmounted(() => {
    if (desktopPhase.value === 'browser') {
        void cancelGoogleDesktopOAuth().catch(() => undefined);
    }
    resizeObserver?.disconnect();
    resizeObserver = null;
    if (container.value) {
        container.value.innerHTML = '';
    }
});
</script>

<template>
    <div ref="root" class="google-signin">
        <div v-if="!configured" class="text-subtitle-2 text-medium-emphasis mb-2">
            {{ useDesktopFlow ? t('auth.google.desktopNotConfigured') : t('auth.google.notConfigured') }}
        </div>
        <template v-else-if="useDesktopFlow">
            <button type="button" class="su-btn auth-submit" :disabled="desktopBusy" @click="onDesktopClick">
                <span v-if="desktopBusy" class="su-spin" aria-hidden="true" />
                <BrandGoogleIcon v-else :size="18" stroke-width="1.8" />
                {{ displayLabel }}
            </button>

            <div
                v-if="desktopBusy"
                class="google-signin__desktop-status d-flex align-center ga-3 mt-4 pa-3 rounded"
                role="status"
                aria-live="polite"
            >
                <AppProgressCircular indeterminate size="22" width="2" color="primary" />
                <span class="text-body-2">{{ desktopStatusText }}</span>
                <AppButton
                    v-if="desktopPhase === 'browser'"
                    class="ms-auto text-none"
                    variant="text"
                    size="small"
                    color="primary"
                    :disabled="desktopCancelling"
                    @click="cancelDesktopFlow"
                >
                    {{ t('auth.google.desktopCancel') }}
                </AppButton>
            </div>
        </template>
        <template v-else>
            <button v-if="!webActivated" type="button" class="su-btn auth-submit" :disabled="webLoading" @click="activateGis">
                <span v-if="webLoading" class="su-spin" aria-hidden="true" />
                <BrandGoogleIcon v-else :size="18" stroke-width="1.8" />
                {{ displayLabel }}
            </button>
            <div v-show="webActivated" ref="container" class="google-signin__btn" />
        </template>
        <AppAlert v-if="error" type="warning" class="mt-2">{{ error }}</AppAlert>
    </div>
</template>

<style scoped lang="scss">
.google-signin__desktop-status {
    background: rgba(var(--app-theme-primary), 0.08);
    border: 1px solid rgba(var(--app-theme-primary), 0.2);
}
</style>
