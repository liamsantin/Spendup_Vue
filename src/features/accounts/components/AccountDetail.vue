<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { DotsVerticalIcon, LockIcon } from 'vue-tabler-icons';
import { useBreakpoints } from '@/app/composables/useBreakpoints';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import { isAccountFieldHidden, isBalanceHidden, resolveAccountBalanceDisplay } from '@/features/accounts/format';
import { isCipher } from '@/features/vault/crypto';
import {
    canArchiveAccount,
    canDeleteAccount,
    canEditAccount,
    canLeaveAccountShare,
    canManageShares,
    canRestoreAccount,
    canSetPrimaryAccount,
    canWriteBalanceSnapshots,
    isPrimaryActionBlocked
} from '@/features/accounts/rights';
import { ACCOUNTS_BASE, type AccountDetailTab } from '@/features/accounts/paths';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { entityAttachmentSource } from '@/features/attachments/api';
import EntityAttachmentsPanel from '@/features/attachments/components/EntityAttachmentsPanel.vue';
import AccountBalanceSnapshotsPanel from '@/features/accounts/components/panels/AccountBalanceSnapshotsPanel.vue';
import AccountSharesPanel from '@/features/accounts/components/panels/AccountSharesPanel.vue';
import AccountFormModal from '@/features/accounts/components/modals/AccountFormModal.vue';
import { AccountPaymentMethodsPanel } from '@/features/payment-methods';
import { recurringExpensesApi, recurringIncomesApi } from '@/features/recurring-payments/api';
import { AccountLinkedSavingsGoalsModal, isLinkedSavingsGoalAccountError, useSavingsGoalsStore } from '@/features/savings-goals';
import AppList from '@/components/shared/list/AppList.vue';
import AppListItem from '@/components/shared/list/AppListItem.vue';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppProgressLinear from '@/components/shared/progress/AppProgressLinear.vue';
import AppTooltip from '@/components/shared/tooltip/AppTooltip.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';

defineOptions({ name: 'AccountDetail' });

const props = defineProps<{
    publicId: string;
    tab: AccountDetailTab;
}>();

const emit = defineEmits<{
    'not-found': [];
    'select-tab': [tab: AccountDetailTab];
}>();

const { t, locale } = useI18n();
const { smAndDown } = useBreakpoints();
const router = useRouter();
const store = useAccountsStore();
const savingsGoalsStore = useSavingsGoalsStore();

const editOpen = ref(false);
const archiveOpen = ref(false);
const restoreOpen = ref(false);
const deleteOpen = ref(false);
const leaveOpen = ref(false);
const suggestArchiveOpen = ref(false);
const linkedGoalsOpen = ref(false);
const pendingAccountAction = ref<'archive' | 'delete' | null>(null);
const localError = ref<string | null>(null);
const linkedRecurrenceNames = ref<string[]>([]);

const deleteMessage = computed(() => {
    const names = linkedRecurrenceNames.value;
    if (!names.length) return t('comptesPage.modals.delete.body');
    return `${t('comptesPage.modals.delete.body')} ${t('comptesPage.modals.delete.linkedRecurrences', { names: names.join(', ') })}`;
});

const account = computed(() => store.selectedAccount);

const balanceHidden = computed(() => (account.value ? isBalanceHidden(account.value) : false));

const currentBalanceDisplay = computed(() =>
    account.value
        ? resolveAccountBalanceDisplay(account.value.currentBalance, account.value.currency, balanceHidden.value, locale.value)
        : { text: '', hidden: false }
);

const initialBalanceDisplay = computed(() =>
    account.value
        ? resolveAccountBalanceDisplay(account.value.initialBalance, account.value.currency, balanceHidden.value, locale.value)
        : { text: '', hidden: false }
);

/** Nom officiel SIX, affiché en sous-titre quand le tier banque a été renommé. */
const bankOfficialName = computed(() => {
    const bank = account.value?.bank;
    if (!bank?.bankName || bank.bankName.trim().toLowerCase() === bank.name.trim().toLowerCase()) return null;
    return bank.bankName;
});
const showIban = computed(() => {
    if (!account.value) return false;
    if (isAccountFieldHidden(account.value, 'iban')) return true;
    return !!account.value.iban;
});

/** Chiffré resté tel quel après `decrypt` : illisible (ma clé) ou chiffré par le propriétaire (partage). */
const cipherLabel = computed(() =>
    t(account.value?.isOwned === false ? 'comptesPage.detail.fieldForeign' : 'comptesPage.detail.fieldUnreadable')
);

const showAccountNumber = computed(() => {
    if (!account.value) return false;
    if (isAccountFieldHidden(account.value, 'accountNumber')) return true;
    return !!account.value.accountNumber;
});

const hasOverflowActions = computed(() => {
    const current = account.value;
    if (!current) return false;
    return (
        isPrimaryActionBlocked(current) ||
        canArchiveAccount(current) ||
        canRestoreAccount(current) ||
        canDeleteAccount(current) ||
        canLeaveAccountShare(current)
    );
});

function backToList() {
    void router.push({ path: ACCOUNTS_BASE, query: { tab: 'Accounts' } });
}

watch(
    () => props.publicId,
    async (id) => {
        if (!id) return;
        localError.value = null;
        store.clearError();
        try {
            await store.loadAccountDetail(id);
        } catch (e: unknown) {
            if (props.publicId !== id) return;
            const err = AppError.fromUnknown(e);
            localError.value = err.message;
            if (err.status === 404) {
                store.clearSelected();
                store.clearError();
                emit('not-found');
            }
        }
    },
    { immediate: true }
);

onBeforeUnmount(() => {
    store.clearSelected();
    store.clearError();
});

/** Replie sur Détails un onglet devenu indisponible (solde masqué, partage retiré…). */
watch([balanceHidden, account], () => {
    const current = account.value;
    const unavailable =
        (props.tab === 'snapshots' && balanceHidden.value) ||
        (props.tab === 'shares' && !!current && !canManageShares(current)) ||
        (props.tab === 'documents' && !!current && !current.isOwned);
    if (unavailable) emit('select-tab', 'details');
});

/** Retour à la liste si le compte a disparu (revoke / amitié rompue) après sync. */
watch(
    () => [store.selectedAccount, store.loadingDetail, store.accounts] as const,
    ([selected, loadingDetail]) => {
        if (loadingDetail || selected?.publicId === props.publicId) return;
        if (!store.accounts.some((a) => a.publicId === props.publicId)) emit('not-found');
    }
);

watch(deleteOpen, async (value) => {
    if (!value || !account.value) {
        linkedRecurrenceNames.value = [];
        return;
    }
    const accountPublicId = account.value.publicId;
    try {
        const [expenses, incomes] = await Promise.all([
            recurringExpensesApi.list({ accountPublicId, pageSize: 50 }),
            recurringIncomesApi.list({ accountPublicId, pageSize: 50 })
        ]);
        linkedRecurrenceNames.value = [
            ...(expenses.items ?? []).map((item) => item.name),
            ...(incomes.items ?? []).map((item) => item.name)
        ];
    } catch {
        linkedRecurrenceNames.value = [];
    }
});

async function hasLinkedSavingsGoals(): Promise<boolean> {
    const id = account.value?.publicId;
    if (!id) return false;
    try {
        const linked = await savingsGoalsStore.listLinkedToAccount(id);
        return linked.length > 0;
    } catch {
        return false;
    }
}

async function requestArchive() {
    if (!account.value) return;
    if (await hasLinkedSavingsGoals()) {
        pendingAccountAction.value = 'archive';
        linkedGoalsOpen.value = true;
        return;
    }
    archiveOpen.value = true;
}

async function requestDelete() {
    if (!account.value) return;
    if (await hasLinkedSavingsGoals()) {
        pendingAccountAction.value = 'delete';
        linkedGoalsOpen.value = true;
        return;
    }
    deleteOpen.value = true;
}

function onLinkedGoalsCleared() {
    const action = pendingAccountAction.value;
    linkedGoalsOpen.value = false;
    pendingAccountAction.value = null;
    if (action === 'archive') archiveOpen.value = true;
    if (action === 'delete') deleteOpen.value = true;
}

async function onSetPrimary() {
    if (!account.value) return;
    localError.value = null;
    try {
        await store.setPrimary(account.value.publicId);
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
}

async function confirmArchive() {
    if (!account.value) return;
    localError.value = null;
    try {
        await store.archiveAccount(account.value.publicId);
        archiveOpen.value = false;
        suggestArchiveOpen.value = false;
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        localError.value = err.message;
        archiveOpen.value = false;
        if (isLinkedSavingsGoalAccountError(err)) {
            pendingAccountAction.value = 'archive';
            linkedGoalsOpen.value = true;
        }
    }
}

async function confirmRestore() {
    if (!account.value) return;
    localError.value = null;
    try {
        await store.restoreAccount(account.value.publicId);
        restoreOpen.value = false;
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
}

async function confirmDelete() {
    if (!account.value) return;
    localError.value = null;
    try {
        await store.deleteAccount(account.value.publicId);
        deleteOpen.value = false;
        backToList();
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        localError.value = err.message;
        deleteOpen.value = false;
        if (isLinkedSavingsGoalAccountError(err)) {
            pendingAccountAction.value = 'delete';
            linkedGoalsOpen.value = true;
        } else if (err.status === 400 && canArchiveAccount(account.value)) {
            suggestArchiveOpen.value = true;
        }
    }
}

async function confirmLeave() {
    if (!account.value) return;
    localError.value = null;
    try {
        await store.leaveShare(account.value.publicId);
        leaveOpen.value = false;
        backToList();
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
}

const canEdit = computed(() => !!account.value && canEditAccount(account.value));

function openEdit() {
    if (canEdit.value) editOpen.value = true;
}

defineExpose({ openEdit, canEdit });

function seeAllTransactions() {
    if (!account.value) return;
    const accountPublicId = account.value.publicId;
    void router.push({ path: '/app/finances/transactions', query: { account: accountPublicId } });
}
</script>

<template>
    <div class="account-detail">
        <AppProgressLinear v-if="store.loadingDetail && account" indeterminate color="primary" class="mb-3 flex-shrink-0" height="2" />

        <AppLoading v-if="store.loadingDetail && !account" />

        <AppAlert
            v-else-if="localError || store.error"
            type="error"
            class="mb-4"
            closable
            @dismiss="
                localError = null;
                store.clearError();
            "
        >
            {{ localError || store.error }}
        </AppAlert>

        <template v-if="account && tab === 'details'">
            <div>
                <!-- Soldes en chiffres clés, puis lignes libellé / valeur sur filets fins -->
                <div class="su-figs account-detail__figs">
                    <div class="su-fig">
                        <p class="su-fig__label">{{ t('comptesPage.detail.currentBalance') }}</p>
                        <p class="su-fig__num account-detail__num">
                            <LockIcon v-if="currentBalanceDisplay.hidden" :size="18" stroke-width="1.5" aria-hidden="true" />
                            <span>{{ currentBalanceDisplay.text }}</span>
                        </p>
                        <p v-if="currentBalanceDisplay.hidden" class="su-fig__note">{{ t('comptesPage.detail.fieldHidden') }}</p>
                    </div>
                    <div class="su-fig">
                        <p class="su-fig__label">{{ t('comptesPage.detail.initialBalance') }}</p>
                        <p class="su-fig__num account-detail__num account-detail__num--secondary">
                            <LockIcon v-if="initialBalanceDisplay.hidden" :size="16" stroke-width="1.5" aria-hidden="true" />
                            <span>{{ initialBalanceDisplay.text }}</span>
                        </p>
                    </div>
                </div>

                <dl class="account-detail__kv">
                    <div v-if="account.bank || account.institutionName" class="su-kv">
                        <dt>{{ t('comptesPage.form.fields.bank') }}</dt>
                        <dd :title="bankOfficialName ?? undefined">
                            {{ account.bank?.name ?? account.institutionName }}
                            <span v-if="bankOfficialName" class="account-detail__official">{{ bankOfficialName }}</span>
                        </dd>
                    </div>
                    <div v-if="showIban" class="su-kv">
                        <dt>{{ t('comptesPage.form.fields.iban') }}</dt>
                        <dd v-if="isAccountFieldHidden(account, 'iban')" class="account-detail__hidden">
                            <LockIcon :size="14" stroke-width="1.5" aria-hidden="true" />
                            <span>{{ t('comptesPage.detail.fieldHidden') }}</span>
                        </dd>
                        <dd v-else-if="isCipher(account.iban)" class="account-detail__hidden" data-test="account-detail-iban-cipher">
                            <LockIcon :size="14" stroke-width="1.5" aria-hidden="true" />
                            <span>{{ cipherLabel }}</span>
                        </dd>
                        <dd v-else class="account-detail__mono">{{ account.iban }}</dd>
                    </div>
                    <div v-if="showAccountNumber" class="su-kv">
                        <dt>{{ t('comptesPage.form.fields.accountNumber') }}</dt>
                        <dd v-if="isAccountFieldHidden(account, 'accountNumber')" class="account-detail__hidden">
                            <LockIcon :size="14" stroke-width="1.5" aria-hidden="true" />
                            <span>{{ t('comptesPage.detail.fieldHidden') }}</span>
                        </dd>
                        <dd v-else-if="isCipher(account.accountNumber)" class="account-detail__hidden">
                            <LockIcon :size="14" stroke-width="1.5" aria-hidden="true" />
                            <span>{{ cipherLabel }}</span>
                        </dd>
                        <dd v-else class="account-detail__mono">{{ account.accountNumber }}</dd>
                    </div>
                </dl>

                <div v-if="account.isPrimary || !account.isActive || !account.isOwned" class="account-detail__tags">
                    <span v-if="account.isPrimary" class="su-chip" style="--chip-color: var(--blue)">
                        {{ t('comptesPage.badges.primary') }}
                    </span>
                    <span v-if="!account.isActive" class="su-chip" style="--chip-color: var(--gray)">
                        {{ t('comptesPage.badges.archived') }}
                    </span>
                    <span v-if="!account.isOwned" class="su-chip" style="--chip-color: var(--violet)">
                        {{ t(`comptesPage.roles.${account.myRole}`) }}
                    </span>
                </div>

                <div class="account-detail__actions">
                    <button
                        v-if="canSetPrimaryAccount(account)"
                        type="button"
                        class="su-btn"
                        :disabled="store.acting"
                        @click="onSetPrimary"
                    >
                        {{ t('comptesPage.actions.setPrimary') }}
                    </button>

                    <template v-if="!smAndDown">
                        <!-- bouton inactif mais focalisable (aria-disabled) : la raison s'affiche aussi au clavier -->
                        <AppTooltip v-if="isPrimaryActionBlocked(account)" location="top" interactive>
                            <template #activator="{ props: tip }">
                                <button v-bind="tip" type="button" class="su-btn" aria-disabled="true">
                                    {{ t('comptesPage.actions.archive') }}
                                </button>
                            </template>
                            <span>{{ t('comptesPage.hints.primaryNoArchive') }}</span>
                        </AppTooltip>
                        <button
                            v-else-if="canArchiveAccount(account)"
                            type="button"
                            class="su-btn"
                            :disabled="store.acting"
                            @click="requestArchive"
                        >
                            {{ t('comptesPage.actions.archive') }}
                        </button>
                        <button
                            v-if="canRestoreAccount(account)"
                            type="button"
                            class="su-btn su-btn--ink"
                            :disabled="store.acting"
                            @click="restoreOpen = true"
                        >
                            {{ t('comptesPage.actions.restore') }}
                        </button>
                        <AppTooltip v-if="isPrimaryActionBlocked(account) && account.isOwned" location="top" interactive>
                            <template #activator="{ props: tip }">
                                <button v-bind="tip" type="button" class="su-btn su-btn--danger" aria-disabled="true">
                                    {{ t('comptesPage.actions.delete') }}
                                </button>
                            </template>
                            <span>{{ t('comptesPage.hints.primaryNoDelete') }}</span>
                        </AppTooltip>
                        <button
                            v-else-if="canDeleteAccount(account)"
                            type="button"
                            class="su-btn su-btn--danger"
                            :disabled="store.acting"
                            @click="requestDelete"
                        >
                            {{ t('comptesPage.actions.delete') }}
                        </button>
                        <button
                            v-if="canLeaveAccountShare(account)"
                            type="button"
                            class="su-btn su-btn--danger"
                            :disabled="store.acting"
                            @click="leaveOpen = true"
                        >
                            {{ t('comptesPage.actions.leave') }}
                        </button>
                    </template>

                    <AppMenu v-else-if="hasOverflowActions" location="bottom end">
                        <template #activator="{ props: menuProps }">
                            <button v-bind="menuProps" type="button" class="su-orb" :aria-label="t('common.more')" :disabled="store.acting">
                                <DotsVerticalIcon size="18" stroke-width="1.75" />
                            </button>
                        </template>
                        <AppList density="compact" min-width="220">
                            <AppListItem
                                v-if="isPrimaryActionBlocked(account)"
                                disabled
                                :title="t('comptesPage.actions.archive')"
                                :subtitle="t('comptesPage.hints.primaryNoArchive')"
                            />
                            <AppListItem
                                v-else-if="canArchiveAccount(account)"
                                :title="t('comptesPage.actions.archive')"
                                @click="requestArchive"
                            />
                            <AppListItem
                                v-if="canRestoreAccount(account)"
                                :title="t('comptesPage.actions.restore')"
                                @click="restoreOpen = true"
                            />
                            <AppListItem
                                v-if="isPrimaryActionBlocked(account) && account.isOwned"
                                disabled
                                :title="t('comptesPage.actions.delete')"
                                :subtitle="t('comptesPage.hints.primaryNoDelete')"
                            />
                            <AppListItem
                                v-else-if="canDeleteAccount(account)"
                                class="text-error"
                                :title="t('comptesPage.actions.delete')"
                                @click="requestDelete"
                            />
                            <AppListItem
                                v-if="canLeaveAccountShare(account)"
                                class="text-error"
                                :title="t('comptesPage.actions.leave')"
                                @click="leaveOpen = true"
                            />
                        </AppList>
                    </AppMenu>
                </div>

                <div class="account-detail__link">
                    <button type="button" class="su-link account-detail__link-btn" @click="seeAllTransactions">
                        {{ t('comptesPage.detail.seeAllTransactions') }}
                    </button>
                </div>
            </div>
        </template>

        <template v-if="account && tab === 'snapshots'">
            <AccountBalanceSnapshotsPanel v-if="!balanceHidden" :account="account" :can-write="canWriteBalanceSnapshots(account)" />
        </template>

        <template v-if="account && tab === 'paymentMethods'">
            <AccountPaymentMethodsPanel :account="account" />
        </template>

        <template v-if="account && tab === 'documents'">
            <EntityAttachmentsPanel v-if="account.isOwned" :source="entityAttachmentSource('account', account.publicId)" />
            <div v-else class="su-empty">
                {{ t('comptesPage.detail.documentsUnavailable') }}
            </div>
        </template>

        <template v-if="account && tab === 'shares'">
            <AccountSharesPanel v-if="canManageShares(account)" :account-public-id="account.publicId" />
            <div v-else class="su-empty">
                {{ t('comptesPage.detail.shareUnavailable') }}
            </div>
        </template>
    </div>

    <AccountFormModal v-if="account" v-model="editOpen" :account="account" />

    <AppConfirmationModal
        v-model="archiveOpen"
        :title="t('comptesPage.modals.archive.title')"
        :message="t('comptesPage.modals.archive.body')"
        :confirm-label="t('comptesPage.actions.archive')"
        :loading="store.acting"
        @confirm="confirmArchive"
    />

    <AppConfirmationModal
        v-model="restoreOpen"
        :title="t('comptesPage.modals.restore.title')"
        :message="t('comptesPage.modals.restore.body')"
        :confirm-label="t('comptesPage.actions.restore')"
        confirm-color="success"
        :loading="store.acting"
        @confirm="confirmRestore"
    />

    <AppConfirmationModal
        v-model="deleteOpen"
        :title="t('comptesPage.modals.delete.title')"
        :message="deleteMessage"
        :confirm-label="t('comptesPage.actions.delete')"
        confirm-color="error"
        :loading="store.acting"
        @confirm="confirmDelete"
    />

    <AppConfirmationModal
        v-model="leaveOpen"
        :title="t('comptesPage.modals.leave.title')"
        :message="t('comptesPage.modals.leave.body')"
        :confirm-label="t('comptesPage.actions.leave')"
        confirm-color="error"
        :loading="store.acting"
        @confirm="confirmLeave"
    />

    <AppConfirmationModal
        v-model="suggestArchiveOpen"
        :title="t('comptesPage.modals.deleteBlocked.title')"
        :message="localError || t('comptesPage.modals.deleteBlocked.body')"
        :confirm-label="t('comptesPage.actions.archive')"
        :loading="store.acting"
        @confirm="confirmArchive"
    />

    <AccountLinkedSavingsGoalsModal
        v-model="linkedGoalsOpen"
        :account-public-id="account?.publicId ?? null"
        @cleared="onLinkedGoalsCleared"
    />
</template>

<style scoped>
/* Détail : chiffres clés sur filet 2 px, lignes libellé / valeur sur filets fins, pastilles carrées. */
.account-detail__figs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-bottom: 24px;
}

.account-detail__num {
    display: flex;
    align-items: center;
    gap: 8px;
}

.account-detail__num--secondary {
    font-size: 20px;
    font-weight: 400;
}

.account-detail__kv {
    margin: 0 0 20px;
}

.account-detail__kv dd {
    margin: 0;
}

.account-detail__official {
    display: block;
    color: var(--gray);
    font-size: 13px;
}

.account-detail__mono {
    font-family: var(--font-mono);
    font-size: 13px;
    letter-spacing: 0.02em;
}

.account-detail__hidden {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--gray);
}

.account-detail__tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin-bottom: 24px;
}

.account-detail__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.account-detail__link {
    margin-top: 24px;
}

.account-detail__link-btn {
    appearance: none;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    font: inherit;
    font-weight: 700;
    font-size: 14px;
}

@media (max-width: 479.98px) {
    .account-detail__figs {
        grid-template-columns: minmax(0, 1fr);
    }
}
</style>
