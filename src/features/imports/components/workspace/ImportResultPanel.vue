<script setup lang="ts">
/** Import clos : `valide` (transactions créées, revert possible) ou `annule` (abandonné / expiré / reverté). */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { ArrowBackUpIcon, CircleCheckIcon, InfoCircleIcon, TemplateIcon, TrashIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import { getErrorMessage } from '@/utils/errors/app-error';
import PeriodUnlockModal from '@/features/accounts/components/modals/PeriodUnlockModal.vue';
import { usePeriodUnlock } from '@/features/accounts/composables/usePeriodUnlock';
import { accountDetailPath } from '@/features/accounts/paths';
import RecurringSuggestionsPanel from '@/features/recurring-payments/components/RecurringSuggestionsPanel.vue';
import ImportTemplateFormModal from '@/features/imports/components/modals/ImportTemplateFormModal.vue';
import {
    canDeleteImport,
    canRevertImport,
    canSaveImportAsTemplate,
    formatImportAmount,
    formatImportTimestamp
} from '@/features/imports/format';
import { useImportsStore } from '@/features/imports/stores/imports-store';
import type { Import, ImportCommitSummary } from '@/features/imports/types';

const props = defineProps<{
    item: Import;
    /** Renvoyé par le commit qui vient d’avoir lieu (sinon : lignes validées). */
    summary?: ImportCommitSummary | null;
}>();

const emit = defineEmits<{
    deleted: [];
}>();

const { t, locale } = useI18n();
const store = useImportsStore();
const periodUnlock = usePeriodUnlock();

const revertOpen = ref(false);
const deleteOpen = ref(false);
const templateOpen = ref(false);
const notice = ref<string | null>(null);
const localError = ref<string | null>(null);

const isValid = computed(() => props.item.status === 'valide');
const created = computed(() => props.summary?.createdTransactions ?? props.item.counts.validated);

/** « 5 tiers et 1 moyen de paiement créés » : seulement juste après le commit. */
const createdEntitiesText = computed(() => {
    const tiers = props.summary?.createdTiers ?? 0;
    const paymentMethods = props.summary?.createdPaymentMethods ?? 0;
    if (!tiers && !paymentMethods) return null;
    const parts: string[] = [];
    if (tiers) parts.push(t('importsPage.commit.entities.tiers', { count: tiers }, tiers));
    if (paymentMethods) parts.push(t('importsPage.commit.entities.paymentMethods', { count: paymentMethods }, paymentMethods));
    return t('importsPage.result.entitiesCreated', { list: parts.join(t('importsPage.commit.entities.and')) }, tiers + paymentMethods);
});

/** « 2 récurrences détectées » : seulement juste après le commit (la liste ci-dessous reste la référence). */
const detectedRecurrencesText = computed(() => {
    const detected = props.summary?.detectedRecurrences ?? 0;
    return detected ? t('importsPage.result.recurrencesDetected', { count: detected }, detected) : null;
});

/** « 1 virement interne reconnu » : lignes reliées à leur contrepartie sur un autre compte, hors revenus et dépenses. */
const internalTransfersText = computed(() => {
    const linked = props.summary?.linkedInternalTransfers ?? 0;
    return linked ? t('importsPage.result.internalTransfersLinked', { count: linked }, linked) : null;
});

/** Relevé camt : solde de clôture gardé, écart restant et opérations pointées, juste après le commit. */
const statementTexts = computed(() => {
    const summary = props.summary;
    if (!summary || props.item.sourceType !== 'camt') return [];
    const texts: string[] = [];
    if (summary.balanceSnapshotCreated) texts.push(t('importsPage.result.snapshotKept'));
    if (summary.balanceDifference === 0) texts.push(t('importsPage.result.balanceMatch'));
    else if (summary.balanceDifference != null) {
        const difference = formatImportAmount(summary.balanceDifference, props.item.accountCurrency, locale.value);
        texts.push(t('importsPage.result.balanceDifference', { difference }));
    }
    const pointed = summary.pointedTransactions ?? 0;
    if (pointed) texts.push(t('importsPage.result.pointed', { count: pointed }, pointed));
    return texts;
});

/** Vers les relevés de solde du compte, où se pointe la période du relevé. */
const snapshotsLink = computed(() => {
    const { accountPublicId, analysis } = props.item;
    const hasSnapshot = !!analysis.statement?.balanceSnapshotPublicId || !!props.summary?.pointedTransactions;
    if (!isValid.value || !accountPublicId || !hasSnapshot) return null;
    return { path: accountDetailPath(accountPublicId), query: { tab: 'snapshots' } };
});

const revertMessage = computed(() =>
    [
        t('importsPage.revertModal.body', { count: created.value }, created.value),
        t('importsPage.revertModal.keepsEntities'),
        ...(props.item.analysis.statement?.balanceSnapshotPublicId ? [t('importsPage.revertModal.removesSnapshot')] : [])
    ].join(' ')
);

const transactionsLink = computed(() => {
    const query: Record<string, string> = {};
    if (props.item.accountPublicId) query.account = props.item.accountPublicId;
    if (props.item.periodFrom) query.from = props.item.periodFrom;
    if (props.item.periodTo) query.to = props.item.periodTo;
    return { path: '/app/finances/transactions', query };
});

const templateDefaultName = computed(() => {
    const base = props.item.fileName.replace(/\.(csv|xlsx)$/i, '');
    return props.item.accountName ? `${props.item.accountName} · ${base}` : base;
});

async function confirmRevert() {
    localError.value = null;
    try {
        const done = await periodUnlock.run((unlockPeriod) => store.revertImport(props.item.publicId, { unlockPeriod }));
        if (!done) return;
        const count = done.value.revertedTransactions;
        notice.value = t('importsPage.result.reverted', { count }, count);
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    } finally {
        revertOpen.value = false;
    }
}

async function confirmDelete() {
    localError.value = null;
    try {
        await store.deleteImport(props.item.publicId);
        deleteOpen.value = false;
        emit('deleted');
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
        deleteOpen.value = false;
    }
}

function onTemplateSaved() {
    notice.value = t('importsPage.result.templateSaved');
}
</script>

<template>
    <section class="import-result">
        <AppAlert v-if="localError" type="error" closable @dismiss="localError = null">{{ localError }}</AppAlert>
        <AppAlert v-if="notice" type="success" closable @dismiss="notice = null">{{ notice }}</AppAlert>

        <!-- Résultat : bloc sur filet 2 px, pictogramme dans un carré teinté, titre 16 px 700, notes grises -->
        <div class="su-section import-result__block" :class="isValid ? 'is-valid' : 'is-cancelled'">
            <span class="su-tile import-result__icon" :class="isValid ? 'su-tile--blue' : ''">
                <CircleCheckIcon v-if="isValid" :size="18" stroke-width="1.6" />
                <InfoCircleIcon v-else :size="18" stroke-width="1.6" />
            </span>
            <div class="import-result__body">
                <template v-if="isValid">
                    <h2 class="su-h2">{{ t('importsPage.result.createdTitle', { count: created }, created) }}</h2>
                    <p class="import-result__text">
                        {{
                            t('importsPage.result.validatedOn', { date: formatImportTimestamp(item.validatedAt ?? item.updatedAt, locale) })
                        }}
                        <span v-if="item.counts.ignored">
                            · {{ t('importsPage.result.ignored', { count: item.counts.ignored }, item.counts.ignored) }}</span
                        >
                    </p>
                    <p v-if="createdEntitiesText" class="import-result__text">{{ createdEntitiesText }}</p>
                    <p v-if="detectedRecurrencesText" class="import-result__text">{{ detectedRecurrencesText }}</p>
                    <p v-if="internalTransfersText" class="import-result__text" data-test="import-result-internal-transfers">
                        {{ internalTransfersText }}
                    </p>
                    <p v-if="statementTexts.length" class="import-result__text" data-test="import-result-statement">
                        {{ statementTexts.join(' ') }}
                    </p>
                </template>
                <template v-else>
                    <h2 class="su-h2">{{ t('importsPage.result.cancelledTitle') }}</h2>
                    <p class="import-result__text">{{ t('importsPage.result.cancelledBody') }}</p>
                </template>
            </div>
        </div>

        <div class="import-result__actions">
            <RouterLink v-if="isValid && item.accountPublicId" :to="transactionsLink" class="su-btn su-btn--ink">
                {{ t('importsPage.result.viewTransactions') }}
            </RouterLink>
            <RouterLink v-if="snapshotsLink" :to="snapshotsLink" class="su-btn">{{ t('importsPage.result.viewSnapshots') }}</RouterLink>
            <button v-if="canSaveImportAsTemplate(item)" type="button" class="su-btn" :disabled="store.acting" @click="templateOpen = true">
                <TemplateIcon :size="16" stroke-width="1.6" />
                {{ t('importsPage.actions.saveAsTemplate') }}
            </button>
            <button
                v-if="canRevertImport(item)"
                type="button"
                class="su-btn su-btn--danger"
                :disabled="store.acting"
                @click="revertOpen = true"
            >
                <ArrowBackUpIcon :size="16" stroke-width="1.6" />
                {{ t('importsPage.actions.revert') }}
            </button>
            <button
                v-if="canDeleteImport(item)"
                type="button"
                class="su-btn su-btn--danger"
                :disabled="store.acting"
                @click="deleteOpen = true"
            >
                <TrashIcon :size="16" stroke-width="1.6" />
                {{ t('importsPage.actions.delete') }}
            </button>
        </div>

        <RecurringSuggestionsPanel v-if="isValid" :import-public-id="item.publicId" hide-when-empty class="import-result__suggestions">
            <template #header="{ count }">
                <div>
                    <h3 class="su-h2">{{ t('importsPage.result.recurrencesTitle', { count }, count) }}</h3>
                    <p class="import-result__text">{{ t('importsPage.result.recurrencesHint') }}</p>
                </div>
            </template>
        </RecurringSuggestionsPanel>

        <AppConfirmationModal
            v-model="revertOpen"
            :title="t('importsPage.revertModal.title')"
            :message="revertMessage"
            :confirm-label="t('importsPage.actions.revert')"
            confirm-color="error"
            :loading="store.acting"
            @confirm="confirmRevert"
        />
        <AppConfirmationModal
            v-model="deleteOpen"
            :title="t('importsPage.deleteModal.title')"
            :message="t('importsPage.deleteModal.body')"
            :confirm-label="t('importsPage.actions.delete')"
            confirm-color="error"
            :loading="store.acting"
            @confirm="confirmDelete"
        />
        <PeriodUnlockModal :unlock="periodUnlock" />
        <ImportTemplateFormModal
            v-model="templateOpen"
            :import-public-id="item.publicId"
            :default-name="templateDefaultName"
            @saved="onTemplateSaved"
        />
    </section>
</template>

<style scoped>
.import-result {
    display: flex;
    flex-direction: column;
    gap: 24px;
    max-width: 720px;
    padding: 0 0 24px;
}

.import-result__block {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding-top: 16px;
    border-radius: 0;
    background: transparent;
}

.import-result__icon {
    flex: none;
}

.import-result__body {
    min-width: 0;
}

.import-result__text {
    margin: 4px 0 0;
    font-size: 14px;
    color: var(--gray);
}

.import-result__suggestions {
    margin-top: 16px;
}

.import-result__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.import-result__actions .su-btn {
    text-decoration: none;
}

@media (max-width: 767px) {
    .import-result {
        padding: 0 0 8px;
    }
}
</style>
