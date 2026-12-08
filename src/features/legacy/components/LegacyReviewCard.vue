<script setup lang="ts">
/**
 * Revue périodique du dossier : dernière revue, prochaine échéance, période du rappel (6, 12, 24 mois ou aucun) et
 * « marquer comme revu ». Jamais soumis à l'offre (aucun contenu ne change).
 */
defineOptions({ name: 'LegacyReviewCard' });

import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { CalendarCheckIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { formatLegacyDate, isLegacyDue } from '@/features/legacy/format';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import { LEGACY_REVIEW_MONTHS, type LegacyReviewMonths } from '@/features/legacy/types';

/** Valeur du sélecteur pour « pas de rappel » (un `null` ne passe pas bien dans une liste de choix). */
const NONE = 0;

const { t, locale } = useI18n();
const store = useLegacyStore();
const fieldId = useId();

const period = ref<number>(NONE);
const dossier = computed(() => store.dossier);

watch(
    () => dossier.value?.reviewMonths,
    (months) => {
        period.value = months ?? NONE;
    },
    { immediate: true }
);

const periodItems = computed(() => [
    ...LEGACY_REVIEW_MONTHS.map((months) => ({ title: t('legacyPage.review.months', { count: months }, months), value: months })),
    { title: t('legacyPage.review.none'), value: NONE }
]);
const lastReview = computed(() => formatLegacyDate(dossier.value?.reviewedAt, locale.value));
const nextReview = computed(() => formatLegacyDate(dossier.value?.reviewDueAt, locale.value));
const due = computed(() => isLegacyDue(dossier.value?.reviewDueAt));

async function markReviewed() {
    const months = period.value === NONE ? null : (period.value as LegacyReviewMonths);
    try {
        await store.reviewDossier(months);
    } catch {
        // erreur exposée par le store
    }
}
</script>

<template>
    <section v-if="dossier" class="su-section" data-test="legacy-review">
        <header class="su-section__head">
            <div>
                <h2>{{ t('legacyPage.review.title') }}</h2>
                <p>{{ t('legacyPage.review.text') }}</p>
            </div>
        </header>
        <AppAlert v-if="due" type="warning" class="mb-3" data-test="legacy-review-due">
            {{ t('legacyPage.review.due') }}
        </AppAlert>
        <dl class="legacy-review__dates">
            <div>
                <dt>{{ t('legacyPage.review.last') }}</dt>
                <dd data-test="legacy-review-last">{{ lastReview || t('legacyPage.review.never') }}</dd>
            </div>
            <div>
                <dt>{{ t('legacyPage.review.next') }}</dt>
                <dd data-test="legacy-review-next">{{ nextReview || t('legacyPage.review.noReminder') }}</dd>
            </div>
        </dl>
        <div class="legacy-review__actions">
            <label :for="`${fieldId}-period`" class="legacy-review__label">{{ t('legacyPage.review.period') }}</label>
            <AppSelect
                :id="`${fieldId}-period`"
                v-model="period"
                class="legacy-review__select"
                :items="periodItems"
                :label="t('legacyPage.review.period')"
                hide-details
            />
            <button type="button" class="su-btn su-btn--ink" data-test="legacy-review-mark" :disabled="store.acting" @click="markReviewed">
                <CalendarCheckIcon size="16" aria-hidden="true" />
                {{ t('legacyPage.review.mark') }}
            </button>
        </div>
    </section>
</template>

<style scoped>
.legacy-review__dates {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 32px;
    margin: 0 0 12px;
}

.legacy-review__dates dt {
    color: var(--gray);
    font-size: 13px;
}

.legacy-review__dates dd {
    margin: 0;
    font-weight: 600;
}

.legacy-review__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
}

.legacy-review__label {
    font-size: 14px;
}

.legacy-review__select {
    min-width: 180px;
    max-width: 240px;
}
</style>
