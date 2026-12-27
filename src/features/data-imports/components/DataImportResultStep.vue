<script setup lang="ts">
/** Étape 4 : ce qui a été enregistré, les transactions de chaque compte, et l'annulation de l'ensemble. */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { ArrowBackUpIcon, CircleCheckIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import PeriodUnlockModal from '@/features/accounts/components/modals/PeriodUnlockModal.vue';
import { usePeriodUnlock } from '@/features/accounts/composables/usePeriodUnlock';
import type { RevertDataImportResult } from '@/features/data-imports/api';
import DataImportKept from '@/features/data-imports/components/DataImportKept.vue';
import { typeName } from '@/features/data-imports/format';
import { useDataImportDraftStore, type StatementResult } from '@/features/data-imports/stores/data-import-draft-store';
import { useDataImportsStore } from '@/features/data-imports/stores/data-imports-store';
import { IMPORTS_PATHS, importDetailPath } from '@/features/imports/paths';
import { getErrorMessage } from '@/utils/errors/app-error';

const { t, locale } = useI18n();
const draft = useDataImportDraftStore();
const store = useDataImportsStore();
const periodUnlock = usePeriodUnlock();

const revertOpen = ref(false);
const reverted = ref<RevertDataImportResult | null>(null);
const localError = ref<string | null>(null);

const result = computed(() => draft.result);
const isReverted = computed(() => result.value?.dataImport.status === 'annule');

function statementText({ outcome }: StatementResult): string {
    if (!outcome) return t('dataImport.result.statement.running');
    if (outcome.state === 'failed') return outcome.message ?? '';
    if (outcome.state === 'review') return t('dataImport.result.statement.review', { count: outcome.toReview }, outcome.toReview);
    return [
        t('dataImport.result.statement.done', { count: outcome.created }, outcome.created),
        ...(outcome.duplicates ? [t('dataImport.result.statement.duplicates', { count: outcome.duplicates }, outcome.duplicates)] : [])
    ].join(' · ');
}

async function retry(index: number) {
    localError.value = null;
    try {
        await periodUnlock.run((unlockPeriod) => draft.retryStatement(index, unlockPeriod));
    } catch (error: unknown) {
        localError.value = getErrorMessage(error);
    }
}

async function confirmRevert() {
    if (!result.value) return;
    localError.value = null;
    const { publicId } = result.value.dataImport;
    try {
        const done = await periodUnlock.run((unlockPeriod) => store.revert(publicId, unlockPeriod));
        if (!done) return;
        reverted.value = done.value;
        draft.setRevertedImport(done.value.import);
    } catch (error: unknown) {
        localError.value = getErrorMessage(error);
    } finally {
        revertOpen.value = false;
    }
}
</script>

<template>
    <section v-if="result" class="data-import-result">
        <AppAlert v-if="localError" type="error" closable @dismiss="localError = null">{{ localError }}</AppAlert>
        <DataImportKept v-if="reverted" :result="reverted" @dismiss="reverted = null" />

        <div class="data-import-result__head">
            <span class="su-tile" :class="isReverted ? '' : 'su-tile--blue'">
                <component :is="isReverted ? ArrowBackUpIcon : CircleCheckIcon" :size="18" stroke-width="1.6" aria-hidden="true" />
            </span>
            <div>
                <h2 class="su-h2">{{ t(isReverted ? 'dataImport.result.reverted' : 'dataImport.result.done') }}</h2>
                <p class="data-import-result__text">{{ result.dataImport.fileName }}</p>
            </div>
        </div>

        <div v-if="result.dataImport.elements.length" class="su-table-wrap">
            <table class="su-table">
                <thead>
                    <tr>
                        <th scope="col">{{ t('dataImport.review.type') }}</th>
                        <th scope="col" class="is-num">{{ t('dataImport.result.created') }}</th>
                        <th scope="col" class="is-num">{{ t('dataImport.result.updated') }}</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="element in result.dataImport.elements" :key="element.type">
                        <td>{{ typeName(element.type, locale) }}</td>
                        <td class="is-num">{{ element.created }}</td>
                        <td class="is-num">{{ element.updated }}</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <div v-if="result.statements.length">
            <h3 class="data-import-result__subtitle">{{ typeName('transaction', locale) }}</h3>
            <ul class="data-import-result__statements">
                <li v-for="(statement, index) in result.statements" :key="index" class="data-import-result__statement">
                    <div>
                        <p class="data-import-result__account">{{ statement.batch.accountName }}</p>
                        <p class="data-import-result__text" :class="{ 'is-error': statement.outcome?.state === 'failed' }">
                            <span v-if="!statement.outcome" class="su-spin" />
                            {{ statementText(statement) }}
                        </p>
                    </div>
                    <RouterLink
                        v-if="!isReverted && statement.outcome?.state === 'review' && statement.outcome.importPublicId"
                        :to="importDetailPath(statement.outcome.importPublicId)"
                        class="su-btn su-btn--sm"
                    >
                        {{ t('dataImport.result.statement.check') }}
                    </RouterLink>
                    <button
                        v-else-if="!isReverted && statement.outcome?.state === 'failed'"
                        type="button"
                        class="su-btn su-btn--sm"
                        :disabled="draft.submitting"
                        @click="retry(index)"
                    >
                        {{ t(statement.outcome.locked ? 'comptesPage.reconciliation.unlock.confirm' : 'common.retry') }}
                    </button>
                </li>
            </ul>
        </div>

        <div class="data-import__footer">
            <RouterLink :to="IMPORTS_PATHS.data" class="su-btn su-btn--ink">{{ t('dataImport.result.history') }}</RouterLink>
            <button type="button" class="su-btn" :disabled="draft.submitting" @click="draft.reset()">
                {{ t('dataImport.result.again') }}
            </button>
            <button
                v-if="!isReverted"
                type="button"
                class="su-btn su-btn--danger"
                :disabled="draft.submitting || store.acting"
                @click="revertOpen = true"
            >
                <ArrowBackUpIcon :size="16" stroke-width="1.6" aria-hidden="true" />
                {{ t('dataImport.actions.revert') }}
            </button>
        </div>

        <AppConfirmationModal
            v-model="revertOpen"
            :title="t('dataImport.revertModal.title')"
            :message="t('dataImport.revertModal.body', { name: result.dataImport.fileName })"
            :confirm-label="t('dataImport.actions.revert')"
            confirm-color="error"
            :loading="store.acting"
            @confirm="confirmRevert"
        />
        <PeriodUnlockModal :unlock="periodUnlock" />
    </section>
</template>

<style scoped>
.data-import-result {
    display: flex;
    flex-direction: column;
    gap: 24px;
    max-width: 720px;
}

.data-import-result__head {
    display: flex;
    align-items: flex-start;
    gap: 14px;
}

.data-import-result__head .su-tile {
    flex: none;
}

.data-import-result__text {
    margin: 2px 0 0;
    color: var(--gray);
    font-size: 14px;
}

.data-import-result__text.is-error {
    color: var(--danger);
}

.data-import-result__subtitle {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 700;
}

.data-import-result__statements {
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
    list-style: none;
}

.data-import-result__statement {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 12px 0;
    border-bottom: 1px solid var(--line);
}

.data-import-result__account {
    margin: 0;
    font-weight: 700;
}
</style>
