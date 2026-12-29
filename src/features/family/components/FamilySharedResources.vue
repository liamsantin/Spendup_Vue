<script setup lang="ts">
/**
 * Section « En commun » de /app/foyer (phase 6) : soldes des comptes communs, budgets communs du mois, objectifs communs.
 * Propriétaire et admins : créer un compte, un budget ou un objectif commun, ou mettre en commun un de leurs comptes.
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { bankPayloadFields } from '@/features/accounts/account-form-payload';
import { accountsApi } from '@/features/accounts/api';
import type { Account } from '@/features/accounts/types';
import { openForFamily } from '@/features/accounts/vault-fields';
import BankPicker from '@/features/banks/components/BankPicker.vue';
import type { BankChoice } from '@/features/banks/types';
import { budgetsApi } from '@/features/budgets/api';
import type { Budget } from '@/features/budgets/types';
import { balancesByCurrency, movableAccounts, pickFamilyResources } from '@/features/family/resources';
import { useFamilyStore } from '@/features/family/stores/family-store';
import { savingsGoalsApi } from '@/features/savings-goals/api';
import type { SavingsGoal } from '@/features/savings-goals/types';
import { useNotificationsStore } from '@/features/notifications';
import { useLiveReload } from '@/features/notifications/composables/useLiveReload';
import { recurrencesOnAccount } from '@/features/recurring-payments/api';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { getErrorMessage } from '@/utils/errors/app-error';
import { resolveFormatLocale, userCurrency } from '@/features/user-settings/display-preferences';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

type Kind = 'account' | 'budget' | 'goal';

const { t, locale } = useI18n();
const vault = useVaultStore();
const store = useFamilyStore();
const notifications = useNotificationsStore();

const accounts = ref<Account[]>([]);
const budgets = ref<Budget[]>([]);
const goals = ref<SavingsGoal[]>([]);
const loading = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);

const kind = ref<Kind>('account');
const name = ref('');
const amount = ref<string>('');
/** Compte courant : banque obligatoire (API). Référentiel seulement : la banque est rattachée au propriétaire du foyer. */
const bank = ref<BankChoice | null>(null);
const holding = ref<{ publicId: string; name: string; action: 'convertir' | 'detacher' | '' }[]>([]);
const moveId = ref<string | null>(null);

const canManage = computed(() => store.family?.permissions.canManageResources === true);
const currency = computed(() => store.family?.currency ?? userCurrency());
const shared = computed(() => pickFamilyResources(accounts.value, budgets.value, goals.value));
const totals = computed(() => balancesByCurrency(shared.value.accounts));
const isEmpty = computed(() => !shared.value.accounts.length && !shared.value.budgets.length && !shared.value.goals.length);
const kindItems = computed(() =>
    (['account', 'budget', 'goal'] as Kind[]).map((value) => ({ value, title: t(`familyPage.shared.kinds.${value}`) }))
);
const moveItems = computed(() => movableAccounts(accounts.value).map((a) => ({ value: a.publicId, title: a.name })));
const parsedAmount = computed(() => {
    const value = Number(String(amount.value).replace(',', '.'));
    return Number.isFinite(value) ? value : NaN;
});
const canCreate = computed(() => {
    if (!name.value.trim() || busy.value) return false;
    // compte : solde initial (0 accepté) ; budget et objectif : montant strictement positif
    return kind.value === 'account' ? !Number.isNaN(parsedAmount.value) && bank.value !== null : parsedAmount.value > 0;
});

function money(value: number, code: string) {
    return new Intl.NumberFormat(resolveFormatLocale(locale.value), { style: 'currency', currency: code }).format(value);
}

function firstOfMonth() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
}

async function load() {
    loading.value = true;
    error.value = null;
    try {
        const [accountList, budgetList, goalList] = await Promise.all([
            accountsApi.list(),
            budgetsApi.list({ isActive: true }),
            savingsGoalsApi.list()
        ]);
        accounts.value = accountList.items ?? [];
        budgets.value = budgetList.items ?? [];
        goals.value = goalList.items ?? [];
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
    } finally {
        loading.value = false;
    }
}

// Un autre membre crée, modifie ou alimente une ressource commune.
const reload = useLiveReload(load, [
    notifications.subscribeToAccountChanged,
    notifications.subscribeToBudgetChanged,
    notifications.subscribeToSavingsGoalChanged
]);

/** L’API n’annonce un compte qu’aux autres membres : ici, on l’annonce soi-même aux listes de comptes déjà chargées. */
async function announced(account: Promise<Account>) {
    notifications.dispatchLocalAccountChanged({ change: 'updated', accountPublicId: (await account).publicId });
}

async function act(action: () => Promise<unknown>) {
    busy.value = true;
    error.value = null;
    try {
        await action();
        await reload();
        return true;
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
        return false;
    } finally {
        busy.value = false;
    }
}

async function create() {
    if (!canCreate.value) return;
    const label = name.value.trim();
    const value = kind.value === 'account' ? parsedAmount.value || 0 : parsedAmount.value;
    const done = await act(() => {
        if (kind.value === 'account') {
            return announced(
                accountsApi.create({
                    name: label,
                    type: 'courant',
                    currency: currency.value as Account['currency'],
                    initialBalance: value,
                    ...bankPayloadFields(bank.value),
                    family: true
                })
            );
        }
        if (kind.value === 'budget') {
            return budgetsApi.create({ name: label, limitAmount: value, periode: 'mensuel', startDate: firstOfMonth(), family: true });
        }
        return savingsGoalsApi.create({ name: label, targetAmount: value, family: true });
    });
    if (done) {
        name.value = '';
        amount.value = '';
        bank.value = null;
    }
}

watch(moveId, async (id) => {
    holding.value = [];
    if (!id) return;
    try {
        holding.value = (await recurrencesOnAccount(id)).map((item) => ({
            publicId: item.publicId,
            name: item.name,
            action: ''
        }));
    } catch {
        holding.value = [];
    }
});

async function move() {
    const id = moveId.value;
    if (!id) return;
    if (holding.value.some((item) => !item.action)) return;
    const recurrences = holding.value.map((item) => ({
        publicId: item.publicId,
        action: item.action as 'convertir' | 'detacher'
    }));
    const account = accounts.value.find((item) => item.publicId === id);
    const opened = async () => (account ? openForFamily(account) : {});
    if (await act(async () => announced(accountsApi.moveToFamily(id, recurrences, await opened())))) {
        moveId.value = null;
        holding.value = [];
        // les pièces de ses opérations deviennent communes : leurs noms et leurs contenus s'ouvrent en arrière-plan
        await vault.loadStatus().catch(() => null);
        vault.startBackgroundMigration();
    }
}

onMounted(load);
</script>

<template>
    <section class="su-section family-shared" data-test="family-shared">
        <header class="su-section__head">
            <div>
                <h2>{{ t('familyPage.shared.title') }}</h2>
                <p>{{ t('familyPage.shared.subtitle') }}</p>
            </div>
        </header>

        <p v-if="error" class="family-shared__error" role="alert">{{ error }}</p>
        <p v-if="loading && isEmpty" class="family-shared__muted">{{ t('familyPage.shared.loading') }}</p>
        <p v-else-if="isEmpty" class="family-shared__muted" data-test="family-shared-empty">
            {{ canManage ? t('familyPage.shared.emptyManager') : t('familyPage.shared.emptyMember') }}
        </p>

        <div v-if="!isEmpty" class="family-shared__grid">
            <div v-if="shared.accounts.length" class="family-shared__block" data-test="family-shared-accounts">
                <h3>{{ t('familyPage.shared.accounts') }}</h3>
                <ul>
                    <li v-for="account in shared.accounts" :key="account.publicId">
                        <span>{{ account.name }}</span>
                        <strong v-if="account.currentBalance != null">{{ money(account.currentBalance, account.currency) }}</strong>
                    </li>
                </ul>
                <p v-for="total in totals" :key="total.currency" class="family-shared__total">
                    {{ t('familyPage.shared.total') }} <strong>{{ money(total.amount, total.currency) }}</strong>
                </p>
            </div>
            <div v-if="shared.budgets.length" class="family-shared__block" data-test="family-shared-budgets">
                <h3>{{ t('familyPage.shared.budgets') }}</h3>
                <ul>
                    <li v-for="budget in shared.budgets" :key="budget.publicId">
                        <span>{{ budget.name }}</span>
                        <strong>{{ money(budget.spentAmount, budget.currency) }} / {{ money(budget.limitAmount, budget.currency) }}</strong>
                    </li>
                </ul>
            </div>
            <div v-if="shared.goals.length" class="family-shared__block" data-test="family-shared-goals">
                <h3>{{ t('familyPage.shared.goals') }}</h3>
                <ul>
                    <li v-for="goal in shared.goals" :key="goal.publicId">
                        <span>{{ goal.name }}</span>
                        <strong>{{ Math.round(goal.percentReached) }} %</strong>
                    </li>
                </ul>
            </div>
        </div>

        <template v-if="canManage">
            <form class="family-shared__form" data-test="family-shared-create" @submit.prevent="create">
                <h3>{{ t('familyPage.shared.createTitle') }}</h3>
                <div class="family-shared__row">
                    <AppSelect
                        v-model="kind"
                        :items="kindItems"
                        item-title="title"
                        item-value="value"
                        :label="t('familyPage.shared.kind')"
                        hide-details
                    />
                    <AppTextField
                        v-model="name"
                        variant="outlined"
                        hide-details="auto"
                        :maxlength="150"
                        :label="t('familyPage.shared.name')"
                    />
                    <AppTextField
                        v-model="amount"
                        variant="outlined"
                        hide-details="auto"
                        inputmode="decimal"
                        :label="t(`familyPage.shared.amount.${kind}`, { currency })"
                    />
                    <BankPicker
                        v-if="kind === 'account'"
                        v-model="bank"
                        :show-my-banks="false"
                        :allow-none="false"
                        :label="t('familyPage.shared.bank')"
                        hide-details
                    />
                    <button type="submit" class="su-btn su-btn--ink" :disabled="!canCreate">{{ t('familyPage.shared.create') }}</button>
                </div>
                <p class="family-shared__muted">{{ t(`familyPage.shared.hint.${kind}`) }}</p>
            </form>

            <div v-if="moveItems.length" class="family-shared__form" data-test="family-shared-move">
                <h3>{{ t('familyPage.shared.moveTitle') }}</h3>
                <div class="family-shared__row">
                    <AppSelect
                        v-model="moveId"
                        :items="moveItems"
                        item-title="title"
                        item-value="value"
                        :label="t('familyPage.shared.moveLabel')"
                        hide-details
                    />
                    <button type="button" class="su-btn" :disabled="!moveId || busy || holding.some((item) => !item.action)" @click="move">
                        {{ t('familyPage.shared.move') }}
                    </button>
                </div>
                <ul v-if="holding.length" class="family-shared__choices" data-test="family-shared-move-recurrences">
                    <li v-for="item in holding" :key="item.publicId">
                        <span>{{ item.name }}</span>
                        <AppSelect
                            v-model="item.action"
                            :items="[
                                { title: t('familyPage.shared.convert'), value: 'convertir' },
                                { title: t('familyPage.shared.detach'), value: 'detacher' }
                            ]"
                            item-title="title"
                            item-value="value"
                            :label="item.name"
                            hide-details
                        />
                    </li>
                </ul>
                <p class="family-shared__muted">{{ t('familyPage.shared.moveHint') }}</p>
            </div>
        </template>
    </section>
</template>

<style scoped>
.family-shared__grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 16px;
}

.family-shared__block h3,
.family-shared__form h3 {
    margin: 0 0 8px;
    font-size: 15px;
    font-weight: 600;
}

.family-shared__block ul {
    margin: 0;
    padding: 0;
    list-style: none;
}

.family-shared__block li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 0;
    border-bottom: 1px solid var(--line, rgba(0, 0, 0, 0.08));
    font-size: 14px;
}

.family-shared__total {
    margin: 8px 0 0;
    font-size: 13px;
}

.family-shared__form {
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid var(--line, rgba(0, 0, 0, 0.08));
}

.family-shared__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
}

.family-shared__row > * {
    flex: 1 1 160px;
}

.family-shared__row > button {
    flex: 0 0 auto;
}

.family-shared__muted {
    margin: 6px 0 0;
    color: var(--gray);
    font-size: 13px;
}

.family-shared__choices {
    margin: 10px 0 0;
    padding: 0;
    list-style: none;
}

.family-shared__choices li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-top: 8px;
}

.family-shared__error {
    margin: 0 0 12px;
    color: var(--danger);
    font-size: 13px;
}
</style>
