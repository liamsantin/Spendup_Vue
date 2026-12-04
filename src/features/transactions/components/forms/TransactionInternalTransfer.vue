<script setup lang="ts">
/**
 * Virement interne d'une transaction existante : une dépense et un revenu de même montant sur deux comptes du même titulaire
 * (typiquement les deux relevés importés). Reliées, les deux jambes ne comptent plus comme dépense ni comme revenu dans
 * « Mon mois », les budgets et les prévisions. Chaque geste est enregistré tout de suite, à part du formulaire.
 */
import { onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { transactionsApi } from '@/features/transactions/api';
import { formatOperationDate } from '@/features/transactions/format';
import type { InternalTransferLeg, TransactionInternalTransfer } from '@/features/transactions/internal-transfers';
import { useTransactionsStore } from '@/features/transactions/stores/transactions-store';
import { useTaxMoney } from '@/features/tax/composables/useTaxMoney';

const props = defineProps<{
    publicId: string;
    disabled?: boolean;
}>();

const { t, locale } = useI18n();
const money = useTaxMoney();
const accounts = useAccountsStore();
const transactions = useTransactionsStore();
const data = ref<TransactionInternalTransfer | null>(null);
const busy = ref(false);
const failed = ref(false);

async function load() {
    failed.value = false;
    try {
        data.value = await transactionsApi.internalTransfer(props.publicId);
    } catch {
        failed.value = true;
        data.value = null;
    }
}

async function act(run: () => Promise<TransactionInternalTransfer>) {
    busy.value = true;
    failed.value = false;
    try {
        data.value = await run();
        void transactions.refetchActive().catch(() => undefined);
    } catch {
        failed.value = true;
    } finally {
        busy.value = false;
    }
}

function accountName(leg: InternalTransferLeg): string | null {
    if (!leg.accountPublicId) return null;
    return accounts.accounts.find((account) => account.publicId === leg.accountPublicId)?.name ?? null;
}

function legText(leg: InternalTransferLeg): string {
    const date = formatOperationDate(leg.operationDate, locale.value);
    const account = accountName(leg);
    return account ? `${leg.label} · ${account} · ${date}` : `${leg.label} · ${date}`;
}

onMounted(load);
watch(() => props.publicId, load);
</script>

<template>
    <section
        v-if="data && (data.counterpart || data.candidates.length)"
        class="tx-internal"
        :aria-label="t('transactionsPage.internalTransfer.title')"
        data-test="tx-internal-transfer"
    >
        <span class="tx-internal__title">{{ t('transactionsPage.internalTransfer.title') }}</span>

        <template v-if="data.counterpart">
            <p class="tx-internal__line" data-test="tx-internal-transfer-counterpart">
                {{ t('transactionsPage.internalTransfer.linked', { leg: legText(data.counterpart) }) }}
            </p>
            <p class="tx-internal__hint">{{ t('transactionsPage.internalTransfer.linkedHint') }}</p>
            <div>
                <button
                    type="button"
                    class="su-btn su-btn--ghost su-btn--sm"
                    :disabled="disabled || busy"
                    data-test="tx-internal-transfer-unlink"
                    @click="act(() => transactionsApi.unlinkInternalTransfer(publicId))"
                >
                    {{ t('transactionsPage.internalTransfer.unlink') }}
                </button>
            </div>
        </template>

        <template v-else>
            <p class="tx-internal__hint">{{ t('transactionsPage.internalTransfer.candidates') }}</p>
            <ul class="tx-internal__list" data-test="tx-internal-transfer-candidates">
                <li v-for="leg in data.candidates" :key="leg.publicId">
                    {{ legText(leg) }} · {{ money(leg.amount) }}
                    <button
                        type="button"
                        class="su-btn su-btn--ink su-btn--sm"
                        :disabled="disabled || busy"
                        @click="act(() => transactionsApi.linkInternalTransfer(publicId, leg.publicId))"
                    >
                        {{ t('transactionsPage.internalTransfer.link') }}
                    </button>
                </li>
            </ul>
        </template>

        <p v-if="failed" class="tx-internal__hint">{{ t('transactionsPage.internalTransfer.failed') }}</p>
    </section>
</template>

<style scoped>
.tx-internal {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid var(--line);
}

.tx-internal__title {
    font-size: 14px;
    color: var(--ink);
}

.tx-internal__line {
    margin: 0;
    font-size: 14px;
    color: var(--ink);
}

.tx-internal__hint {
    margin: 0;
    font-size: 13px;
    color: var(--gray);
}

.tx-internal__list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 13px;
    color: var(--ink);
}
</style>
