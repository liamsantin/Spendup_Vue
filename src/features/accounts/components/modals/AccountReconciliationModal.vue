<script setup lang="ts">
/**
 * Pointage d'un relevé de solde : on coche les opérations vues sur le relevé de la banque, jusqu'à expliquer l'écart avec
 * le relevé précédent. La période peut alors être verrouillée. Sans droit d'écriture, l'écran se consulte seulement.
 */
defineOptions({ name: 'AccountReconciliationModal' });

import { computed, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { vAnnounce } from '@/app/a11y/announcer';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppCheckbox from '@/components/shared/checkbox/AppCheckbox.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { usePeriodText } from '@/features/accounts/composables/usePeriodText';
import { useReconciliation } from '@/features/accounts/composables/useReconciliation';
import { formatAccountBalance, formatYmd, SWISS_MINUS, withAmountSign } from '@/features/accounts/format';
import type { Account, AccountBalanceSnapshot, ReconciliationItem } from '@/features/accounts/types';

const props = defineProps<{
    modelValue: boolean;
    account: Account;
    snapshot: AccountBalanceSnapshot | null;
    canWrite: boolean;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
}>();

const { t, locale } = useI18n();
const periodText = usePeriodText();
const uid = useId();
const { summary, items, error, loading, busy, hasMore, ...reconciliation } = useReconciliation();

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const locked = computed(() => !!summary.value?.lockedAt);
const balanced = computed(() => summary.value?.difference === 0);
const editable = computed(() => props.canWrite && !locked.value);

const allPointed = computed(
    () => items.value.length > 0 && items.value.every((item) => item.pointed) && (!hasMore.value || summary.value?.unpointedCount === 0)
);
const somePointed = computed(() => !allPointed.value && (!!summary.value?.pointedCount || items.value.some((item) => item.pointed)));

const subtitle = computed(() =>
    summary.value ? periodText(props.account.name, summary.value.from, summary.value.to) : props.account.name
);

/** Ce qu'il reste à faire, ou ce que l'état de la période veut dire. */
const hint = computed(() => {
    const current = summary.value;
    if (!current) return '';
    if (current.lockedAt) return t('comptesPage.reconciliation.hints.locked');
    if (current.difference !== 0) {
        if (!current.unpointedCount) return t('comptesPage.reconciliation.hints.gap');
        return props.canWrite ? t('comptesPage.reconciliation.hints.start') : '';
    }
    const texts = [t('comptesPage.reconciliation.hints.balanced')];
    if (current.unpointedCount) {
        texts.push(t('comptesPage.reconciliation.hints.unpointed', { count: current.unpointedCount }, current.unpointedCount));
    }
    if (props.canWrite) texts.push(t('comptesPage.reconciliation.hints.lock'));
    return texts.join(' ');
});

function money(amount: number): string {
    return formatAccountBalance(amount, props.account.currency, locale.value);
}

function signedMoney(amount: number): string {
    return withAmountSign(amount > 0 ? '+' : SWISS_MINUS, money(Math.abs(amount)));
}

function subLine(item: ReconciliationItem): string {
    const date = formatYmd(item.operationDate, locale.value);
    return item.carriedOver ? `${date} · ${t('comptesPage.reconciliation.carriedOver')}` : date;
}

function load() {
    if (props.snapshot) void reconciliation.open(props.account.publicId, props.snapshot.publicId);
}

watch(
    () => props.modelValue,
    (isOpen) => {
        if (isOpen) load();
        else reconciliation.close();
    },
    { immediate: true }
);
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="t('comptesPage.reconciliation.title')"
        :subtitle="subtitle"
        :max-width="640"
        :height="760"
        scrollable
        mobile-layout="fullscreen"
        :persistent="false"
    >
        <!-- Totaux hors du défilement : ils se lisent pendant qu'on coche. -->
        <template v-if="summary" #toolbar>
            <div class="reconciliation-totals">
                <div>
                    <p class="su-fig__label">
                        {{
                            t('comptesPage.reconciliation.pointed', {
                                pointed: summary.pointedCount,
                                total: summary.pointedCount + summary.unpointedCount
                            })
                        }}
                    </p>
                    <p class="reconciliation-totals__num" data-test="reconciliation-pointed">{{ money(summary.pointedTotal) }}</p>
                </div>
                <div v-announce>
                    <p class="su-fig__label">{{ t('comptesPage.reconciliation.remaining') }}</p>
                    <p class="reconciliation-totals__num" :class="balanced ? 'is-matched' : 'is-gap'" data-test="reconciliation-remaining">
                        {{ money(summary.difference) }}
                    </p>
                </div>
            </div>
        </template>

        <AppAlert v-if="error" type="error" class="mb-4" closable @dismiss="error = null">{{ error }}</AppAlert>

        <AppLoading v-if="loading" />

        <template v-else-if="summary">
            <div class="reconciliation-balances">
                <div class="su-kv su-kv--strong">
                    <span>{{
                        t(
                            summary.openingSnapshotPublicId
                                ? 'comptesPage.reconciliation.opening'
                                : 'comptesPage.reconciliation.openingInitial'
                        )
                    }}</span>
                    <span>{{ money(summary.openingBalance) }}</span>
                </div>
                <div class="su-kv su-kv--strong">
                    <span>{{ t('comptesPage.reconciliation.closing') }}</span>
                    <span>{{ money(summary.closingBalance) }}</span>
                </div>
                <div class="su-kv su-kv--strong">
                    <span>{{ t('comptesPage.reconciliation.expected') }}</span>
                    <span>{{ money(summary.expectedTotal) }}</span>
                </div>
            </div>

            <p v-if="hint" v-announce class="reconciliation-hint" data-test="reconciliation-hint">{{ hint }}</p>

            <p v-if="!items.length" class="reconciliation-hint">{{ t('comptesPage.reconciliation.empty') }}</p>
            <template v-else>
                <div v-if="editable" class="reconciliation-all">
                    <AppCheckbox
                        :model-value="allPointed"
                        :indeterminate="somePointed"
                        :label="t('comptesPage.reconciliation.pointAll')"
                        data-test="reconciliation-all"
                        @update:model-value="reconciliation.pointAll(!allPointed)"
                    />
                </div>
                <ul class="reconciliation-list" :aria-label="t('comptesPage.reconciliation.operations')">
                    <li v-for="item in items" :key="item.transactionPublicId" class="reconciliation-row">
                        <AppCheckbox
                            :id="`${uid}-${item.transactionPublicId}`"
                            class="reconciliation-row__check"
                            :model-value="item.pointed"
                            :disabled="!editable"
                            :data-test="`reconciliation-point-${item.transactionPublicId}`"
                            @update:model-value="reconciliation.point(item.transactionPublicId, !!$event)"
                        />
                        <label :for="`${uid}-${item.transactionPublicId}`" class="reconciliation-row__body">
                            <span class="reconciliation-row__text">
                                <span class="reconciliation-row__label">{{ item.label }}</span>
                                <span class="reconciliation-row__sub">{{ subLine(item) }}</span>
                            </span>
                            <span class="reconciliation-row__amount" :class="{ 'su-pos': item.amount > 0 }">{{
                                signedMoney(item.amount)
                            }}</span>
                        </label>
                    </li>
                </ul>
                <div v-if="hasMore" class="su-more">
                    <button type="button" class="su-btn su-btn--ghost" :disabled="busy" @click="reconciliation.loadMore()">
                        {{ t('comptesPage.snapshots.loadMore') }}
                    </button>
                </div>
            </template>
        </template>

        <button v-else type="button" class="su-btn" @click="load">{{ t('common.retry') }}</button>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.close') }}</button>
            <button
                v-if="canWrite && summary"
                type="button"
                class="su-btn su-btn--ink"
                :disabled="busy || (!locked && !balanced)"
                data-test="reconciliation-lock"
                @click="locked ? reconciliation.unlock() : reconciliation.lock()"
            >
                {{ t(locked ? 'comptesPage.reconciliation.removeLock' : 'comptesPage.reconciliation.lock') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.reconciliation-totals {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    padding: 14px 24px;
    border-bottom: 1px solid var(--line);
}

.reconciliation-totals__num {
    margin: 4px 0 0;
    font-size: 20px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.03em;
    line-height: 1.2;
}

.reconciliation-totals__num.is-matched {
    color: var(--blue-ink);
}

.reconciliation-totals__num.is-gap {
    color: var(--violet-ink);
}

.reconciliation-balances {
    border-bottom: 1px solid var(--line);
}

.reconciliation-balances > :first-child {
    border-top: 0;
}

.reconciliation-hint {
    margin: 14px 0;
    color: var(--ink);
    font-size: 14px;
    line-height: 1.45;
}

.reconciliation-list {
    margin: 0;
    padding: 0;
    list-style: none;
}

.reconciliation-row {
    display: flex;
    align-items: center;
    gap: 12px;
    border-top: 1px solid var(--line);
}

.reconciliation-row__check {
    flex: none;
}

/* tout le reste de la ligne coche aussi */
.reconciliation-row__body {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-width: 0;
    min-height: 52px;
    padding: 8px 0;
}

.reconciliation-row__check:not(.kit-input--disabled) + .reconciliation-row__body {
    cursor: pointer;
}

.reconciliation-row__text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
}

.reconciliation-row__label {
    overflow: hidden;
    font-size: 14px;
    font-weight: 700;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.reconciliation-row__sub {
    color: var(--gray);
    font-size: 13px;
}

.reconciliation-row__amount {
    flex: none;
    font-size: 14px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

@media (max-width: 599.98px) {
    .reconciliation-totals {
        padding: 12px 16px;
    }

    .reconciliation-totals__num {
        font-size: 17px;
    }
}
</style>
