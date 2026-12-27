<script setup lang="ts">
/**
 * Registre des accès déjà possibles : comptes, budgets et objectifs du foyer,
 * et comptes prêtés à un ami. Le contenu se modifie sur la page de la ressource.
 */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import { useNotificationsStore } from '@/features/notifications';
import { useLiveReload } from '@/features/notifications/composables/useLiveReload';
import { recurrencesOnAccount } from '@/features/recurring-payments/api';
import { fetchWrapper } from '@/utils/helpers/fetch-helpers';

type AccountRow = {
    publicId: string;
    name: string;
    isOwned?: boolean;
    isFamily?: boolean;
    familyCanManage?: boolean;
    myRole?: string;
};

type Named = { publicId: string; name: string; isFamily?: boolean };
type ShareRow = { userPublicId: string; displayName: string; role: string };

type Line = {
    key: string;
    kind: 'account' | 'budget' | 'goal' | 'friend';
    title: string;
    withWhom: string;
    right: string;
    mine: boolean;
    href: string;
    withdraw?: () => Promise<void>;
    /** Texte à confirmer avant le retrait ; par défaut, `confirmWithdraw`. */
    warning?: () => Promise<string>;
    revoke?: () => Promise<void>;
    leave?: () => Promise<void>;
};

const { t } = useI18n();
const router = useRouter();
const notifications = useNotificationsStore();
const loading = ref(true);
const busy = ref(false);
const error = ref<string | null>(null);
const lines = ref<Line[]>([]);

const mine = computed(() => lines.value.filter((line) => line.mine));
const theirs = computed(() => lines.value.filter((line) => !line.mine));

function roleLabel(role?: string): string {
    return role ? t(`comptesPage.roles.${role}`) : '';
}

function describe(line: Line): string {
    return [t(`sharesPage.kinds.${line.kind}`), line.withWhom, line.right].filter(Boolean).join(' · ');
}

/** L’API n’annonce un compte qu’aux autres : ici, on l’annonce soi-même aux listes de comptes et d’opérations déjà chargées. */
async function withdrawAccount(accountPublicId: string) {
    const { isOwned } = (await fetchWrapper.post(`/api/accounts/${accountPublicId}/personal`)) as AccountRow;
    notifications.dispatchLocalAccountChanged({ change: isOwned ? 'transactionUpdated' : 'revoked', accountPublicId });
}

/** Les récurrences du compte partent avec lui : elles sont nommées avant de confirmer. */
async function accountWarning(accountPublicId: string): Promise<string> {
    const names = (await recurrencesOnAccount(accountPublicId)).map((item) => item.name);
    const question = t('sharesPage.confirmWithdraw');
    return names.length ? `${question}\n\n${t('sharesPage.withdrawRecurrences', { names: names.join(', ') })}` : question;
}

async function leaveAccount(accountPublicId: string) {
    await fetchWrapper.post(`/api/accounts/${accountPublicId}/shares/leave`);
    notifications.dispatchLocalAccountChanged({ change: 'revoked', accountPublicId });
}

async function load() {
    loading.value = true;
    error.value = null;
    try {
        const [accounts, budgets, goals, family] = await Promise.all([
            fetchWrapper.get('/api/accounts') as Promise<{ items: AccountRow[] }>,
            fetchWrapper.get('/api/budgets') as Promise<{ items: Named[] }>,
            fetchWrapper.get('/api/savings-goals') as Promise<{ items: Named[] }>,
            fetchWrapper.get('/api/family').catch(() => null) as Promise<{ permissions?: { canManageResources?: boolean } } | null>
        ]);
        const canManage = family?.permissions?.canManageResources === true;
        const next: Line[] = [];
        for (const account of accounts.items ?? []) {
            if (account.isFamily) {
                const canWithdraw = account.familyCanManage === true;
                next.push({
                    key: `family-account-${account.publicId}`,
                    kind: 'account',
                    title: account.name,
                    withWhom: t('sharesPage.withFamily'),
                    right: roleLabel(account.myRole),
                    mine: canWithdraw,
                    href: '/app/finances/comptes',
                    withdraw: canWithdraw ? () => withdrawAccount(account.publicId) : undefined,
                    warning: () => accountWarning(account.publicId)
                });
                continue;
            }
            if (!account.isOwned) {
                next.push({
                    key: `lent-${account.publicId}`,
                    kind: 'friend',
                    title: account.name,
                    withWhom: '',
                    right: roleLabel(account.myRole),
                    mine: false,
                    href: '/app/finances/comptes',
                    leave: () => leaveAccount(account.publicId)
                });
                continue;
            }
            const shares = (await fetchWrapper.get(`/api/accounts/${account.publicId}/shares`)) as { items?: ShareRow[] };
            for (const share of shares.items ?? []) {
                next.push({
                    key: `share-${account.publicId}-${share.userPublicId}`,
                    kind: 'friend',
                    title: account.name,
                    withWhom: t('sharesPage.withPerson', { name: share.displayName }),
                    right: roleLabel(share.role),
                    mine: true,
                    href: '/app/finances/comptes',
                    revoke: () => fetchWrapper.delete(`/api/accounts/${account.publicId}/shares/${share.userPublicId}`) as Promise<void>
                });
            }
        }
        for (const budget of (budgets.items ?? []).filter((item) => item.isFamily)) {
            next.push({
                key: `budget-${budget.publicId}`,
                kind: 'budget',
                title: budget.name,
                withWhom: t('sharesPage.withFamily'),
                right: '',
                mine: canManage,
                href: '/app/planning/budgets',
                withdraw: canManage ? () => fetchWrapper.post(`/api/budgets/${budget.publicId}/personal`) as Promise<void> : undefined
            });
        }
        for (const goal of (goals.items ?? []).filter((item) => item.isFamily)) {
            next.push({
                key: `goal-${goal.publicId}`,
                kind: 'goal',
                title: goal.name,
                withWhom: t('sharesPage.withFamily'),
                right: '',
                mine: canManage,
                href: '/app/planning/objectifs',
                withdraw: canManage ? () => fetchWrapper.post(`/api/savings-goals/${goal.publicId}/personal`) as Promise<void> : undefined
            });
        }
        lines.value = next;
    } catch (e: unknown) {
        error.value = e instanceof Error ? e.message : String(e);
    } finally {
        loading.value = false;
    }
}

// Un autre membre partage ou reprend un élément.
const reload = useLiveReload(load, [
    notifications.subscribeToAccountChanged,
    notifications.subscribeToBudgetChanged,
    notifications.subscribeToSavingsGoalChanged
]);

async function act(run: () => Promise<void>, confirmText?: string | (() => Promise<string>)) {
    if (busy.value) return;
    busy.value = true;
    error.value = null;
    try {
        const question = typeof confirmText === 'function' ? await confirmText() : confirmText;
        if (question && !window.confirm(question)) return;
        await run();
        await reload();
    } catch (e: unknown) {
        error.value = e instanceof Error ? e.message : String(e);
    } finally {
        busy.value = false;
    }
}

onMounted(() => {
    void load();
});
</script>

<template>
    <AppPageShell :title="t('sharesPage.title')" :subtitle="t('sharesPage.subtitle')">
        <AppAlert v-if="error" type="error" class="su-alert" closable @dismiss="error = null">{{ error }}</AppAlert>
        <p v-if="loading && lines.length === 0" class="shares-page__empty">…</p>
        <p v-else-if="lines.length === 0" class="shares-page__empty">{{ t('sharesPage.empty') }}</p>
        <template v-else>
            <section>
                <h2>{{ t('sharesPage.mine') }}</h2>
                <p v-if="mine.length === 0" class="shares-page__empty">{{ t('sharesPage.empty') }}</p>
                <ul v-else class="shares-page__list">
                    <li v-for="line in mine" :key="line.key">
                        <button type="button" class="shares-page__open" @click="router.push(line.href)">
                            <strong>{{ line.title }}</strong>
                            <span>{{ describe(line) }}</span>
                        </button>
                        <button
                            v-if="line.withdraw"
                            type="button"
                            :disabled="busy"
                            @click="act(line.withdraw, line.warning ?? t('sharesPage.confirmWithdraw'))"
                        >
                            {{ t('sharesPage.withdraw') }}
                        </button>
                        <button
                            v-if="line.revoke"
                            type="button"
                            :disabled="busy"
                            @click="act(line.revoke, t('sharesPage.confirmWithdraw'))"
                        >
                            {{ t('sharesPage.revoke') }}
                        </button>
                    </li>
                </ul>
            </section>
            <section>
                <h2>{{ t('sharesPage.theirs') }}</h2>
                <p v-if="theirs.length === 0" class="shares-page__empty">{{ t('sharesPage.empty') }}</p>
                <ul v-else class="shares-page__list">
                    <li v-for="line in theirs" :key="line.key">
                        <button type="button" class="shares-page__open" @click="router.push(line.href)">
                            <strong>{{ line.title }}</strong>
                            <span>{{ describe(line) }}</span>
                        </button>
                        <button v-if="line.leave" type="button" :disabled="busy" @click="act(line.leave)">
                            {{ t('sharesPage.leave') }}
                        </button>
                    </li>
                </ul>
            </section>
        </template>
    </AppPageShell>
</template>

<style scoped>
.shares-page__list {
    list-style: none;
    margin: 0 0 24px;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.shares-page__list li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px;
    border: 1px solid var(--line, rgba(0, 0, 0, 0.08));
    border-radius: 8px;
}

.shares-page__open {
    background: none;
    border: 0;
    padding: 0;
    text-align: left;
    cursor: pointer;
}

.shares-page__open span {
    display: block;
    color: var(--gray);
    font-size: 13px;
}

.shares-page__empty {
    color: var(--gray);
}
</style>
