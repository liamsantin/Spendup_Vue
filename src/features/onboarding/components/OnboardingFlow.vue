<script setup lang="ts">
/**
 * Accueil guidé : cinq étapes facultatives, une seule ouverte à la fois, cochées d'après les données de l'utilisateur.
 * Chaque étape ouvre la fenêtre de sa page (compte, catégories, import, transaction, budget).
 */
defineOptions({ name: 'OnboardingFlow' });

import { computed, nextTick, onMounted, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRouter } from 'vue-router';
import { CheckIcon } from 'vue-tabler-icons';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import AccountFormModal from '@/features/accounts/components/modals/AccountFormModal.vue';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import BudgetFormModal from '@/features/budgets/components/modals/BudgetFormModal.vue';
import CategoryPlanModal from '@/features/categories/components/modals/CategoryPlanModal.vue';
import { HELP_PATH } from '@/features/glossary/paths';
import ImportUploadModal from '@/features/imports/components/modals/ImportUploadModal.vue';
import { IMPORTS_PATHS, importDetailPath } from '@/features/imports/paths';
import type { Import } from '@/features/imports/types';
import OnboardingRegionStep from '@/features/onboarding/components/OnboardingRegionStep.vue';
import { useOnboarding } from '@/features/onboarding/composables/useOnboarding';
import { firstPendingStep, pendingStepAfter } from '@/features/onboarding/progress';
import { ONBOARDING_STEPS, type OnboardingStep } from '@/features/onboarding/types';
import TransactionFormModal from '@/features/transactions/components/modals/TransactionFormModal.vue';

const props = defineProps<{
    /** Étape demandée par l'adresse ; sinon la première à faire. */
    requestedStep?: OnboardingStep | null;
}>();

const { t } = useI18n();
const router = useRouter();
const accounts = useAccountsStore();
const { ready, progress, doneCount, complete, load } = useOnboarding();

const uid = useId();
const root = ref<HTMLElement | null>(null);
const openStep = ref<OnboardingStep | null>(null);
/** La dernière étape est passée ou faite : la conclusion s'affiche. */
const ended = ref(false);
const loading = ref(true);

const accountOpen = ref(false);
const planOpen = ref(false);
const uploadOpen = ref(false);
const transactionOpen = ref(false);
const budgetOpen = ref(false);

const accountNames = computed(() => accounts.accounts.map((account) => account.name).join(', '));

const headId = (step: OnboardingStep) => `${uid}-${step}`;
const panelId = (step: OnboardingStep) => `${uid}-${step}-panel`;

function toggle(step: OnboardingStep) {
    openStep.value = openStep.value === step ? null : step;
}

/** Ouvre la prochaine étape à faire (ou la conclusion) et y amène le clavier. */
async function goNext(from: OnboardingStep) {
    const next = pendingStepAfter(from, progress.value);
    openStep.value = next;
    ended.value = next === null;
    await nextTick();
    const target = next ? document.getElementById(headId(next)) : root.value?.querySelector<HTMLElement>('.onboarding__end h2');
    target?.focus();
}

async function goTo(step: OnboardingStep) {
    openStep.value = step;
    await nextTick();
    document.getElementById(headId(step))?.focus();
}

function onImported(created: Import) {
    void router.push(importDetailPath(created.publicId));
}

onMounted(async () => {
    await load();
    loading.value = false;
    openStep.value = props.requestedStep ?? firstPendingStep(progress.value);
});
</script>

<template>
    <AppLoading v-if="loading" />
    <div v-else ref="root" class="onboarding">
        <p class="onboarding__progress" role="status">
            {{
                ready
                    ? t('onboarding.progress', { done: doneCount, total: ONBOARDING_STEPS.length }, doneCount)
                    : t('onboarding.loadFailed')
            }}
        </p>
        <p class="onboarding__note onboarding__file">
            {{ t('onboarding.fromFile.text') }}
            <RouterLink :to="IMPORTS_PATHS.newData" class="su-link">{{ t('onboarding.fromFile.action') }}</RouterLink>
        </p>

        <ol class="onboarding__steps">
            <li v-for="(step, index) in ONBOARDING_STEPS" :key="step" class="onboarding__step" :class="{ 'is-done': progress[step] }">
                <h2 class="onboarding__head">
                    <button
                        :id="headId(step)"
                        type="button"
                        class="onboarding__toggle"
                        :aria-expanded="openStep === step"
                        :aria-controls="panelId(step)"
                        @click="toggle(step)"
                    >
                        <span class="onboarding__mark" aria-hidden="true">
                            <CheckIcon v-if="progress[step]" :size="16" stroke-width="2" />
                            <template v-else>{{ index + 1 }}</template>
                        </span>
                        <span class="onboarding__title">{{ t(`onboarding.steps.${step}.title`) }}</span>
                        <span v-if="progress[step]" class="onboarding__state">{{ t('onboarding.done') }}</span>
                    </button>
                </h2>

                <div v-if="openStep === step" :id="panelId(step)" class="onboarding__panel">
                    <p class="onboarding__text">{{ t(`onboarding.steps.${step}.text`) }}</p>

                    <OnboardingRegionStep v-if="step === 'region'" :done="progress.region" @next="goNext('region')" />

                    <template v-else>
                        <p v-if="step === 'account' && accountNames" class="onboarding__note">
                            {{ t('onboarding.steps.account.list', { names: accountNames }) }}
                        </p>
                        <p v-if="step === 'transactions' && !progress.account" class="onboarding__note">
                            {{ t('onboarding.steps.transactions.needAccount') }}
                            <button type="button" class="su-link" @click="goTo('account')">
                                {{ t('onboarding.steps.account.add') }}
                            </button>
                        </p>

                        <div class="onboarding__actions">
                            <button v-if="progress[step]" type="button" class="su-btn su-btn--ink" @click="goNext(step)">
                                {{ t('common.continue') }}
                            </button>

                            <button
                                v-if="step === 'account'"
                                type="button"
                                class="su-btn"
                                :class="{ 'su-btn--ink': !progress.account }"
                                @click="accountOpen = true"
                            >
                                {{ t(progress.account ? 'onboarding.steps.account.addOther' : 'onboarding.steps.account.add') }}
                            </button>
                            <button
                                v-else-if="step === 'categories'"
                                type="button"
                                class="su-btn"
                                :class="{ 'su-btn--ink': !progress.categories }"
                                @click="planOpen = true"
                            >
                                {{ t('onboarding.steps.categories.choose') }}
                            </button>
                            <template v-else-if="step === 'transactions'">
                                <button
                                    type="button"
                                    class="su-btn"
                                    :class="{ 'su-btn--ink': !progress.transactions }"
                                    :disabled="!progress.account"
                                    @click="uploadOpen = true"
                                >
                                    {{ t('onboarding.steps.transactions.import') }}
                                </button>
                                <button type="button" class="su-btn" :disabled="!progress.account" @click="transactionOpen = true">
                                    {{ t('onboarding.steps.transactions.create') }}
                                </button>
                            </template>
                            <button
                                v-else
                                type="button"
                                class="su-btn"
                                :class="{ 'su-btn--ink': !progress.budget }"
                                @click="budgetOpen = true"
                            >
                                {{ t('onboarding.steps.budget.create') }}
                            </button>

                            <button v-if="!progress[step]" type="button" class="su-btn su-btn--ghost" @click="goNext(step)">
                                {{ t('onboarding.skip') }}
                            </button>
                        </div>
                    </template>
                </div>
            </li>
        </ol>

        <section v-if="ended || complete" class="onboarding__end">
            <h2 tabindex="-1">{{ t('onboarding.end.title') }}</h2>
            <p class="onboarding__text">{{ t(complete ? 'onboarding.end.complete' : 'onboarding.end.partial') }}</p>
            <div class="onboarding__actions">
                <RouterLink to="/app" class="su-btn su-btn--ink">{{ t('onboarding.end.dashboard') }}</RouterLink>
                <RouterLink :to="HELP_PATH" class="su-btn">{{ t('onboarding.end.help') }}</RouterLink>
            </div>
        </section>

        <AccountFormModal v-model="accountOpen" />
        <CategoryPlanModal v-model="planOpen" />
        <ImportUploadModal v-model="uploadOpen" @created="onImported" />
        <TransactionFormModal v-model="transactionOpen" />
        <BudgetFormModal v-model="budgetOpen" />
    </div>
</template>

<style scoped>
.onboarding {
    max-width: 760px;
}

.onboarding__progress {
    margin: 0 0 12px;
    color: var(--gray);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
}

.onboarding__steps {
    margin: 0;
    padding: 0;
    border-bottom: 1px solid var(--line);
    list-style: none;
}

.onboarding__step {
    border-top: 1px solid var(--line);
}

.onboarding__head {
    margin: 0;
    font-size: 16px;
}

/* ligne entière cliquable : numéro ou coche | titre | état */
.onboarding__toggle {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px;
    width: 100%;
    min-height: 56px;
    padding: 12px 0;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
}

.onboarding__toggle:hover {
    background: var(--soft);
}

.onboarding__toggle:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
}

.onboarding__mark {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 1px solid var(--ink);
    font-size: 13px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}

.is-done .onboarding__mark {
    border-color: transparent;
    background: var(--blue-soft);
    color: var(--blue-ink);
}

.onboarding__title {
    font-weight: 700;
    letter-spacing: -0.025em;
}

.onboarding__state {
    color: var(--gray);
    font-size: 13px;
    font-weight: 400;
}

/* contenu aligné sur le titre, sous le numéro */
.onboarding__panel {
    display: grid;
    gap: 16px;
    padding: 4px 0 24px 42px;
}

.onboarding__text,
.onboarding__note {
    margin: 0;
    max-width: 60ch;
    font-size: 14px;
    line-height: 1.5;
}

.onboarding__note {
    color: var(--gray);
}

.onboarding__file {
    margin: 0 0 20px;
}

.onboarding__note .su-link {
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
}

.onboarding :deep(.onboarding__actions) {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.onboarding__end {
    display: grid;
    gap: 12px;
    padding-top: 32px;
}

.onboarding__end h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    letter-spacing: -0.03em;
}

.onboarding__end h2:focus {
    outline: none;
}

@media (max-width: 599px) {
    .onboarding__panel {
        padding-left: 0;
    }
}
</style>
