<script setup lang="ts">
/**
 * « Pour bien démarrer » : les étapes de l'accueil guidé, cochées au fil de l'usage. Chaque ligne ouvre son étape ;
 * « Masquer » retire le bloc du tableau de bord (réglage des widgets, à rétablir dans les Préférences).
 */
defineOptions({ name: 'DashboardGettingStartedCard' });

import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { CheckIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import { useOnboarding } from '@/features/onboarding/composables/useOnboarding';
import { onboardingStepPath } from '@/features/onboarding/paths';
import { ONBOARDING_STEPS } from '@/features/onboarding/types';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';
import { getErrorMessage } from '@/utils/errors/app-error';

const { t } = useI18n();
const settings = useUserSettingsStore();
const { ready, progress, doneCount, complete } = useOnboarding();

const hiding = ref(false);
const error = ref<string | null>(null);

async function hide() {
    if (hiding.value) return;
    hiding.value = true;
    error.value = null;
    try {
        await settings.patchSettings({
            dashboardHiddenWidgets: [...settings.current.dashboardHiddenWidgets, 'getting-started']
        });
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
    } finally {
        hiding.value = false;
    }
}
</script>

<template>
    <section v-if="ready" class="su-section getting-started">
        <header class="su-section__head">
            <h2>{{ t('dashboard.gettingStarted.title') }}</h2>
            <p>{{ t('dashboard.gettingStarted.progress', { done: doneCount, total: ONBOARDING_STEPS.length }) }}</p>
        </header>

        <AppAlert v-if="error" type="error" class="su-alert" closable @dismiss="error = null">{{ error }}</AppAlert>

        <p v-if="complete" class="getting-started__complete">{{ t('dashboard.gettingStarted.complete') }}</p>
        <ul v-else class="getting-started__list">
            <li v-for="step in ONBOARDING_STEPS" :key="step">
                <span v-if="progress[step]" class="getting-started__row is-done">
                    <span class="getting-started__mark" aria-hidden="true"><CheckIcon :size="14" stroke-width="2" /></span>
                    <span class="getting-started__name">{{ t(`onboarding.steps.${step}.title`) }}</span>
                    <span class="getting-started__state">{{ t('onboarding.done') }}</span>
                </span>
                <RouterLink v-else :to="onboardingStepPath(step)" class="getting-started__row">
                    <span class="getting-started__mark" aria-hidden="true" />
                    <span class="getting-started__name">{{ t(`onboarding.steps.${step}.title`) }}</span>
                    <span class="getting-started__arrow" aria-hidden="true">→</span>
                </RouterLink>
            </li>
        </ul>

        <button type="button" class="su-btn su-btn--ghost su-btn--sm" :disabled="hiding" @click="hide">
            {{ t('dashboard.gettingStarted.hide') }}
        </button>
    </section>
</template>

<style scoped>
.getting-started__list {
    margin: 0 0 12px;
    padding: 0;
    border-bottom: 1px solid var(--line);
    list-style: none;
}

.getting-started__row {
    display: grid;
    grid-template-columns: 20px minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    min-height: 44px;
    border-top: 1px solid var(--line);
    color: var(--ink);
    font-size: 14px;
    text-decoration: none;
}

a.getting-started__row:hover {
    background: var(--soft);
}

.getting-started__mark {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border: 1px solid var(--ink);
}

.is-done .getting-started__mark {
    border-color: transparent;
    background: var(--blue-soft);
    color: var(--blue-ink);
}

.getting-started__name {
    font-weight: 700;
}

.is-done .getting-started__name {
    color: var(--gray);
    font-weight: 400;
}

.getting-started__state,
.getting-started__arrow {
    color: var(--gray);
    font-size: 13px;
}

.getting-started__complete {
    margin: 0 0 12px;
    font-size: 14px;
}
</style>
