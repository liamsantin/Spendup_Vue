<script setup lang="ts">
/** Assistant d'import de données : Fichier → Colonnes → Revue → Résultat. Rien n'est enregistré avant la revue. */
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { ArrowLeftIcon, DatabaseImportIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import AppTitleTile from '@/components/shared/page-shell/AppTitleTile.vue';
import DataImportColumnsStep from '@/features/data-imports/components/DataImportColumnsStep.vue';
import DataImportFilesStep from '@/features/data-imports/components/DataImportFilesStep.vue';
import DataImportResultStep from '@/features/data-imports/components/DataImportResultStep.vue';
import DataImportReviewStep from '@/features/data-imports/components/DataImportReviewStep.vue';
import { IMPORT_STEPS, useDataImportDraftStore, type ImportStep } from '@/features/data-imports/stores/data-import-draft-store';
import { IMPORTS_PATHS } from '@/features/imports/paths';
import { getErrorMessage } from '@/utils/errors/app-error';

const { t } = useI18n();
const draft = useDataImportDraftStore();

const localError = ref<string | null>(null);
const body = ref<HTMLElement | null>(null);
const steps = ref<HTMLElement | null>(null);

const STEPS = {
    files: DataImportFilesStep,
    columns: DataImportColumnsStep,
    review: DataImportReviewStep,
    result: DataImportResultStep
} as const;

const current = computed(() => STEPS[draft.step]);

/** Un import enregistré ne se modifie plus : on l'annule, ou on en commence un autre. */
function reachable(step: ImportStep): boolean {
    if (draft.step === 'result' || draft.submitting) return step === draft.step;
    if (step === 'files') return true;
    if (step === 'columns') return draft.tables.length > 0;
    return step === 'review' && draft.columnsReady;
}

async function go(step: ImportStep) {
    localError.value = null;
    try {
        if (step === 'review') await draft.openReview();
        else draft.step = step;
    } catch (error: unknown) {
        localError.value = getErrorMessage(error);
    }
}

/** Un fichier entièrement reconnu mène droit à la revue. */
const next = () => go(draft.step === 'files' && draft.needsColumns ? 'columns' : 'review');

// L'étape suivante commence à son début : page remontée, puis clavier et lecteur d'écran sur son contenu.
watch(
    () => draft.step,
    async () => {
        await nextTick();
        // Le corps défile en desktop, la page entière en mobile.
        for (let scroller = body.value?.parentElement; scroller; scroller = scroller.parentElement) scroller.scrollTop = 0;
        body.value?.focus({ preventScroll: true });
        // Étapes plus larges que l'écran d'un téléphone : celle en cours reste visible.
        steps.value?.querySelector('.is-active')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
);
</script>

<template>
    <AppPageShell class="data-import-page" :title="t('dataImport.title')" :subtitle="t('dataImport.subtitle')">
        <template #title-icon>
            <AppTitleTile :icon="DatabaseImportIcon" />
        </template>
        <template #actions>
            <RouterLink :to="IMPORTS_PATHS.data" class="su-btn su-btn--ghost data-import-page__back">
                <ArrowLeftIcon :size="16" stroke-width="1.7" aria-hidden="true" />
                {{ t('importsPage.detail.back') }}
            </RouterLink>
        </template>
        <template #tabs>
            <nav ref="steps" class="su-tabs su-tabs--links" :aria-label="t('dataImport.steps.label')">
                <button
                    v-for="(step, index) in IMPORT_STEPS"
                    :key="step"
                    type="button"
                    class="su-tab"
                    :class="{ 'is-active': draft.step === step }"
                    :disabled="!reachable(step)"
                    :aria-current="draft.step === step ? 'step' : undefined"
                    @click="go(step)"
                >
                    <span class="su-tab__label" :data-label="`${index + 1}. ${t(`dataImport.steps.${step}`)}`">
                        {{ index + 1 }}. {{ t(`dataImport.steps.${step}`) }}
                    </span>
                </button>
            </nav>
        </template>

        <div ref="body" class="data-import" tabindex="-1" role="group" :aria-label="t(`dataImport.steps.${draft.step}`)">
            <AppAlert v-if="localError" type="error" class="su-alert" closable @dismiss="localError = null">{{ localError }}</AppAlert>
            <component :is="current" @next="next" />
        </div>
    </AppPageShell>
</template>

<style scoped>
.data-import-page__back {
    text-decoration: none;
}

.data-import:focus {
    outline: none;
}

.data-import :deep(.data-import__footer) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding-top: 4px;
}

.data-import :deep(.data-import__footer .su-btn) {
    text-decoration: none;
}

.data-import :deep(.data-import__footer-note) {
    margin: 0 0 0 8px;
    color: var(--gray);
    font-size: 13px;
}
</style>
