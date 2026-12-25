<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { PlusIcon, Receipt2Icon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppAccordion from '@/components/shared/accordion/AppAccordion.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { getErrorMessage } from '@/utils/errors/app-error';
import { useAuthStore } from '@/features/auth';
import { formatAccountBalance, formatSnapshotDate, snapshotBalanceDiff, withAmountSign } from '@/features/accounts/format';
import { canManageShares, canRestoreAccount, isSharedAccount } from '@/features/accounts/rights';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import type { Account, AccountBalanceSnapshot } from '@/features/accounts/types';
import { usePeriodUnlock } from '@/features/accounts/composables/usePeriodUnlock';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';
import AccountReconciliationModal from '@/features/accounts/components/modals/AccountReconciliationModal.vue';
import PeriodUnlockModal from '@/features/accounts/components/modals/PeriodUnlockModal.vue';
import AccountSnapshotAddModal from '@/features/accounts/components/modals/AccountSnapshotAddModal.vue';
import AccountBalanceSnapshotItem from '@/features/accounts/components/panels/AccountBalanceSnapshotItem.vue';

const props = defineProps<{
    account: Account;
    canWrite: boolean;
}>();

const { t, locale } = useI18n();
const store = useAccountsStore();
const auth = useAuthStore();
const settings = useUserSettingsStore();
const periodUnlock = usePeriodUnlock();

const formOpen = ref(false);
const editTarget = ref<AccountBalanceSnapshot | null>(null);
const summaryOpen = ref(false);
const deleteTarget = ref<AccountBalanceSnapshot | null>(null);
/** Relevé dont on pointe la période. */
const reconcileTarget = ref<AccountBalanceSnapshot | null>(null);
const localError = ref<string | null>(null);

const deleteOpen = computed({
    get: () => !!deleteTarget.value,
    set: (v: boolean) => {
        if (!v) deleteTarget.value = null;
    }
});

const reconcileOpen = computed({
    get: () => !!reconcileTarget.value,
    set: (v: boolean) => {
        if (!v) reconcileTarget.value = null;
    }
});

const latestSnapshot = computed(() => store.balanceSnapshots[0] ?? null);

const showAuthors = computed(() => isSharedAccount(props.account, store.shares));
const canRestore = computed(() => canRestoreAccount(props.account));

const balanceDiff = computed(() => snapshotBalanceDiff(latestSnapshot.value, props.account.currentBalance));

const isMatched = computed(() => balanceDiff.value !== null && Math.abs(balanceDiff.value) < 0.005);

watch(
    isMatched,
    (matched) => {
        // Ouvre la synthèse si un écart est détecté (sinon reste replié pour laisser place à l’historique).
        if (latestSnapshot.value && matched === false) {
            summaryOpen.value = true;
        }
    },
    { immediate: true }
);

/** Ton de l'écart : concordance en bleu (donnée clé), écart en violet (alerte), inconnu en gris. */
const diffTone = computed(() => {
    if (balanceDiff.value === null) return 'is-unknown';
    if (isMatched.value) return 'is-matched';
    return 'is-mismatch';
});

function formatDate(value: string) {
    return formatSnapshotDate(value, locale.value, settings.current.timezone);
}

function authorLabel(snapshot: AccountBalanceSnapshot) {
    const mine = auth.user?.userPublicId;
    if (mine && snapshot.createdByUserPublicId === mine) {
        return t('comptesPage.snapshots.createdByMe');
    }
    const name = snapshot.createdByDisplayName;
    return name?.trim() ? t('comptesPage.snapshots.createdBy', { name }) : t('comptesPage.snapshots.createdByUnknown');
}

watch(
    () => props.account.publicId,
    (id) => {
        if (!id) return;
        void store.loadBalanceSnapshots(id).catch(() => undefined);
        // Owner : charger les shares pour savoir si le compte est partagé (affichage auteur).
        if (canManageShares(props.account)) {
            void store.loadShares(id).catch(() => undefined);
        }
    },
    { immediate: true }
);

watch(formOpen, (open) => {
    if (!open) editTarget.value = null;
});

function openAdd() {
    editTarget.value = null;
    formOpen.value = true;
}

function openEdit(snapshot: AccountBalanceSnapshot) {
    editTarget.value = snapshot;
    formOpen.value = true;
}

/** Filet si SignalR off / event manqué : refetch à la reprise de visibilité. */
function onVisibilityChange() {
    if (document.visibilityState !== 'visible') return;
    const id = props.account.publicId;
    if (!id) return;
    void store.loadBalanceSnapshots(id, true).catch(() => undefined);
}

onMounted(() => {
    document.addEventListener('visibilitychange', onVisibilityChange);
});

onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
});

async function confirmDelete() {
    const target = deleteTarget.value;
    if (!target) return;
    localError.value = null;
    try {
        await periodUnlock.run((unlockPeriod) => store.deleteBalanceSnapshot(props.account.publicId, target.publicId, unlockPeriod));
        deleteTarget.value = null;
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
}

async function onLoadMore() {
    localError.value = null;
    try {
        await store.loadMoreBalanceSnapshots(props.account.publicId);
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
}
</script>

<template>
    <div class="snapshots-panel">
        <header class="snapshots-panel__header su-section__head">
            <div class="min-width-0">
                <h2>{{ t('comptesPage.snapshots.title') }}</h2>
                <p>{{ t('comptesPage.snapshots.subtitle') }}</p>
            </div>
            <button v-if="canWrite" type="button" class="su-btn su-btn--ink" @click="openAdd">
                <PlusIcon :size="16" stroke-width="1.6" />
                {{ t('comptesPage.snapshots.add') }}
            </button>
        </header>

        <div class="snapshots-panel__body">
            <AppAlert
                v-if="localError || store.error"
                type="error"
                class="mb-3"
                closable
                :dismiss-ms="6000"
                @dismiss="
                    localError = null;
                    store.clearError();
                "
            >
                {{ localError || store.error }}
            </AppAlert>

            <AppAccordion
                v-if="latestSnapshot"
                v-model="summaryOpen"
                class="mb-4"
                :title="t('comptesPage.snapshots.summaryTitle')"
                :subtitle="t('comptesPage.snapshots.summarySubtitle')"
            >
                <template #extra>
                    <span class="su-chip" :style="{ '--chip-color': isMatched ? 'var(--blue)' : 'var(--violet)' }">
                        {{ isMatched ? t('comptesPage.snapshots.matched') : t('comptesPage.snapshots.mismatch') }}
                    </span>
                </template>

                <!-- Synthèse en chiffres clés : dernier relevé déclaré, écart avec le solde courant -->
                <div class="su-figs snapshots-summary">
                    <div class="su-fig">
                        <p class="su-fig__label">{{ t('comptesPage.snapshots.latestDeclared') }}</p>
                        <p class="su-fig__num snapshots-summary__num">
                            {{ formatAccountBalance(latestSnapshot.balance, account.currency, locale) }}
                        </p>
                        <p class="su-fig__note">
                            {{ formatDate(latestSnapshot.snapshotAt) }}
                            <template v-if="showAuthors"> · {{ authorLabel(latestSnapshot) }}</template>
                        </p>
                    </div>

                    <div v-if="balanceDiff !== null" class="su-fig">
                        <p class="su-fig__label">{{ t('comptesPage.snapshots.diffShort') }}</p>
                        <p class="su-fig__num snapshots-summary__num" :class="diffTone">
                            <template v-if="isMatched">
                                {{ formatAccountBalance(0, account.currency, locale) }}
                            </template>
                            <template v-else>
                                {{
                                    withAmountSign(balanceDiff >= 0 ? '+' : '', formatAccountBalance(balanceDiff, account.currency, locale))
                                }}
                            </template>
                        </p>
                        <p class="su-fig__note">{{ t('comptesPage.snapshots.diff') }}</p>
                    </div>
                </div>
            </AppAccordion>

            <AppLoading v-if="store.loadingSnapshots && !store.balanceSnapshots.length" />

            <div v-else-if="!store.balanceSnapshots.length" class="su-empty">
                <span class="su-empty__mark"><Receipt2Icon :size="22" stroke-width="1.5" /></span>
                <p class="snapshots-empty__title">{{ t('comptesPage.snapshots.empty') }}</p>
                <p class="snapshots-empty__hint">{{ t('comptesPage.snapshots.emptyHint') }}</p>
                <button v-if="canWrite" type="button" class="su-btn su-btn--ink" @click="openAdd">
                    <PlusIcon :size="16" stroke-width="1.6" />
                    {{ t('comptesPage.snapshots.add') }}
                </button>
            </div>

            <template v-else>
                <p class="su-section-label snapshots-history__title">{{ t('comptesPage.snapshots.history') }}</p>
                <div class="snapshots-list">
                    <AccountBalanceSnapshotItem
                        v-for="(snapshot, index) in store.balanceSnapshots"
                        :key="snapshot.publicId"
                        :snapshot="snapshot"
                        :currency="account.currency"
                        :can-write="canWrite"
                        :show-author="showAuthors"
                        :acting="store.acting"
                        :latest="index === 0"
                        @reconcile="reconcileTarget = $event"
                        @edit="openEdit"
                        @delete="deleteTarget = $event"
                    />
                    <div v-if="store.hasMoreSnapshots" class="su-more">
                        <button type="button" class="su-btn su-btn--ghost" :disabled="store.loadingMoreSnapshots" @click="onLoadMore">
                            {{ t('comptesPage.snapshots.loadMore') }}
                        </button>
                    </div>
                </div>
            </template>
        </div>

        <AccountSnapshotAddModal
            v-model="formOpen"
            :account-public-id="account.publicId"
            :snapshot="editTarget"
            :can-restore="canRestore"
        />

        <AccountReconciliationModal v-model="reconcileOpen" :account="account" :snapshot="reconcileTarget" :can-write="canWrite" />

        <AppConfirmationModal
            v-model="deleteOpen"
            :title="t('comptesPage.snapshots.deleteModal.title')"
            :message="
                t('comptesPage.snapshots.deleteModal.body', {
                    balance: deleteTarget ? formatAccountBalance(deleteTarget.balance, account.currency, locale) : '',
                    date: deleteTarget ? formatDate(deleteTarget.snapshotAt) : ''
                })
            "
            :confirm-label="t('comptesPage.snapshots.deleteModal.confirm')"
            confirm-color="error"
            :loading="store.acting"
            @confirm="confirmDelete"
        />

        <PeriodUnlockModal :unlock="periodUnlock" />
    </div>
</template>

<style scoped>
/* Relevés : en-tête de section, synthèse en chiffres clés, historique en lignes à filet fin. La page défile, pas le panneau. */
.snapshots-panel__header {
    align-items: center;
}

.snapshots-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding-bottom: 8px;
}

.snapshots-summary__num {
    font-size: 22px;
}

.snapshots-summary__num.is-matched {
    color: var(--blue-ink);
}

.snapshots-summary__num.is-mismatch {
    color: var(--violet-ink);
}

.snapshots-summary__num.is-unknown {
    color: var(--gray);
}

@media (max-width: 479.98px) {
    .snapshots-summary {
        grid-template-columns: minmax(0, 1fr);
    }
}

.snapshots-empty__title {
    margin: 0;
    color: var(--ink);
    font-weight: 700;
}

.snapshots-empty__hint {
    margin: 0 0 8px;
}

.snapshots-history__title {
    margin-bottom: 4px;
}

.snapshots-list {
    display: flex;
    flex-direction: column;
}
</style>
