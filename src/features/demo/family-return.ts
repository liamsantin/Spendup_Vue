/**
 * Retrait d'un partage du foyer, comme `FamilyShareCommands` de l'API : la ressource redevient personnelle. Dans la démo, Sacha possède
 * le foyer et a créé tout ce qui y est commun : tout lui revient. Les catégories et tiers du foyer encore cités sont copiés dans son
 * plan, l'original reste au foyer. Même fichier pour la fin du partage entier : foyer dissous, ou quitté.
 */
import type { Account } from '@/features/accounts/types';
import type { Budget } from '@/features/budgets/types';
import { findCategoryInTree } from '@/features/categories/format';
import { createPublicId, demoDb, refreshBudgets, refreshGoals } from '@/features/demo/db';
import type { SavingsGoal } from '@/features/savings-goals/types';
import { movementCurrency } from '@/features/transactions/format';
import type { Transaction, TransactionMovement } from '@/features/transactions/types';
import { AppError } from '@/utils/errors/app-error';

type Item = { publicId: string; isFamily?: boolean };
type Filed = { categoryPublicId: string | null; tierPublicId: string | null };
type Shared = Item & { name?: string; type?: string; familyCanManage?: boolean; children?: Shared[] };

/** Ce qu'un foyer partage, budgets à part : un budget commun ne survit pas au foyer. */
const SHARED_LISTS = [
    'accounts',
    'assets',
    'categories',
    'categorizationRules',
    'contracts',
    'files',
    'goals',
    'importTemplates',
    'liabilities',
    'recurringExpenses',
    'recurringIncomes',
    'tiers'
] as const;

const sharedLists = () => demoDb() as unknown as Record<(typeof SHARED_LISTS)[number], Shared[]>;

function requireShared<T extends Item>(items: T[], id: string, missing: string, personal: string): T {
    const item = items.find((row) => row.publicId === id);
    if (!item) throw new AppError(missing, 404);
    if (item.isFamily !== true) throw new AppError(personal, 400);
    return item;
}

/** « Commun », ou « Commun (foyer) » si ce nom est déjà pris chez Sacha. */
function freeName(name: string, taken: string[]): string {
    const used = new Set(taken.map((item) => item.toLowerCase()));
    let free = name;
    for (let suffix = 1; used.has(free.toLowerCase()); suffix++) free = suffix === 1 ? `${name} (foyer)` : `${name} (foyer ${suffix})`;
    return free;
}

/** Copies déjà faites pendant ce retrait, par identifiant d'origine : une charge et ses paiements partagent la même. */
function copier() {
    const db = demoDb();
    const done = new Map<string, string>();
    const now = new Date().toISOString();

    function category(id: string | null): string | null {
        const source = id ? findCategoryInTree(db.categories, id) : null;
        if (!source || source.isFamily !== true) return id;
        const known = done.get(source.publicId);
        if (known) return known;
        const parentPublicId = category(source.parentPublicId);
        const siblings = parentPublicId ? findCategoryInTree(db.categories, parentPublicId)!.children : db.categories;
        const copy = {
            ...source,
            publicId: createPublicId(),
            name: freeName(
                source.name,
                siblings.filter((item) => !item.isFamily && item.type === source.type).map((item) => item.name)
            ),
            parentPublicId,
            isFamily: false,
            createdAt: now,
            updatedAt: null,
            children: []
        };
        siblings.push(copy);
        done.set(source.publicId, copy.publicId);
        return copy.publicId;
    }

    function tier(id: string | null): string | null {
        const source = id ? db.tiers.find((item) => item.publicId === id) : null;
        if (!source || source.isFamily !== true) return id;
        const known = done.get(source.publicId);
        if (known) return known;
        const name = freeName(
            source.name,
            db.tiers.filter((item) => !item.isFamily).map((item) => item.name)
        );
        const copy = { ...source, publicId: createPublicId(), name, isFamily: false, createdAt: now, updatedAt: null };
        db.tiers.unshift(copy);
        done.set(source.publicId, copy.publicId);
        return copy.publicId;
    }

    return {
        category,
        file(item: Filed) {
            item.categoryPublicId = category(item.categoryPublicId);
            item.tierPublicId = tier(item.tierPublicId);
        }
    };
}

/** Compte débité, ou seul compte : une opération appartient à son compte source, pas à celui qui la reçoit. */
function sourceOf(tx: Transaction): string | undefined {
    return (tx.movements.find((move) => move.sens === 'debit') ?? tx.movements[0])?.accountPublicId;
}

/** L'objectif et son compte ne sont plus au même endroit : il garde son montant, ses opérations ne lui sont plus liées. */
function leaveAccount(goal: SavingsGoal): void {
    goal.openingAmount = Math.max(0, goal.currentAmount);
    goal.accountPublicId = null;
    for (const tx of demoDb().transactions) {
        if (tx.savingsGoalPublicId === goal.publicId) tx.savingsGoalPublicId = null;
    }
}

/** Le compte repart avec ses opérations et ses récurrences ; ce qui reste au foyer n'y est plus relié. */
export function returnAccount(id: string): Account {
    const db = demoDb();
    const account = requireShared(db.accounts, id, 'Compte introuvable.', "Ce compte n'est pas un compte du foyer.");
    const copy = copier();
    account.name = freeName(
        account.name,
        db.accounts.filter((item) => !item.isFamily && item.type === account.type).map((item) => item.name)
    );
    account.isFamily = false;
    account.familyCanManage = false;
    account.updatedAt = new Date().toISOString();

    for (const tx of db.transactions.filter((item) => sourceOf(item) === id)) copy.file(tx);

    const expenses = db.recurringExpenses.filter((item) => item.accountPublicId === id);
    const incomes = db.recurringIncomes.filter((item) => item.accountPublicId === id);
    for (const item of [...expenses, ...incomes]) {
        item.isFamily = false;
        copy.file(item);
    }
    for (const item of db.recurringExpenses) {
        if (item.targetAccountPublicId && (item.accountPublicId === id || item.targetAccountPublicId === id))
            item.targetAccountPublicId = null;
    }

    const gone = new Set([...expenses, ...incomes].map((item) => item.publicId));
    for (const liability of db.liabilities) {
        if (liability.recurringExpensePublicId && gone.has(liability.recurringExpensePublicId)) liability.recurringExpensePublicId = null;
    }
    for (const contract of db.contracts) {
        contract.expensePublicIds = contract.expensePublicIds.filter((item) => !gone.has(item));
        contract.incomePublicIds = contract.incomePublicIds.filter((item) => !gone.has(item));
    }
    for (const goal of db.goals) {
        if (goal.isFamily && goal.accountPublicId === id) leaveAccount(goal);
    }
    for (const asset of db.assets) {
        if (!asset.isFamily || asset.savingsAccount?.accountPublicId !== id) continue;
        asset.savingsAccount.accountPublicId = null;
        asset.isValueFromAccount = false;
        asset.estimatedValue = account.currentBalance ?? asset.estimatedValue;
    }
    refreshBudgets(db);
    refreshGoals(db);
    return account;
}

/** Le budget ne compte plus que les comptes personnels ; sa catégorie du foyer est copiée. */
export function returnBudget(id: string): Budget {
    const db = demoDb();
    const budget = requireShared(db.budgets, id, 'Budget introuvable.', "Ce budget n'est pas un budget du foyer.");
    budget.categoryPublicId = copier().category(budget.categoryPublicId);
    budget.isFamily = false;
    budget.updatedAt = new Date().toISOString();
    refreshBudgets(db);
    return budget;
}

/** L'objectif perd le compte qui reste au foyer. */
export function returnGoal(id: string): SavingsGoal {
    const db = demoDb();
    const goal = requireShared(db.goals, id, 'Objectif introuvable.', "Cet objectif n'est pas un objectif du foyer.");
    if (db.accounts.find((item) => item.publicId === goal.accountPublicId)?.isFamily) leaveAccount(goal);
    goal.isFamily = false;
    goal.updatedAt = new Date().toISOString();
    refreshGoals(db);
    return goal;
}

function makePersonal(item: Shared): void {
    item.isFamily = false;
    if (item.familyCanManage) item.familyCanManage = false;
    item.children?.forEach(makePersonal);
}

/** Foyer dissous : tout revient à Sacha, avec le plan. Un compte, une catégorie ou un tiers dont il a déjà le nom devient « (foyer) ». */
export function returnAll(): void {
    const db = demoDb();
    const lists = sharedLists();
    for (const key of SHARED_LISTS) {
        const named = key === 'accounts' || key === 'categories' || key === 'tiers';
        for (const item of lists[key].filter((row) => row.isFamily)) {
            const taken = lists[key].filter((row) => !row.isFamily && row.type === item.type).map((row) => row.name ?? '');
            if (named) item.name = freeName(item.name ?? '', taken);
            makePersonal(item);
        }
    }
    db.budgets = db.budgets.filter((item) => !item.isFamily);
    refreshBudgets(db);
    refreshGoals(db);
}

/** Part du compte de Sacha : un seul montant, sans change. Reçue, elle perd le classement et le moyen de paiement du compte débité. */
function ownHalf(tx: Transaction, leg: TransactionMovement): Transaction {
    const goal = demoDb().goals.find((item) => item.publicId === tx.savingsGoalPublicId);
    const half: Transaction = {
        ...tx,
        movements: [leg],
        amount: leg.amount,
        currency: movementCurrency(tx, leg),
        exchange: null,
        savingsGoalPublicId: goal?.accountPublicId === leg.accountPublicId ? tx.savingsGoalPublicId : null,
        updatedAt: new Date().toISOString()
    };
    return leg.sens === 'debit' ? half : { ...half, paymentMethodPublicId: null, categoryPublicId: null, tierPublicId: null };
}

/**
 * Foyer quitté : il garde ce qui est commun, opérations comprises. D'un virement entre un compte de Sacha et un compte commun, Sacha garde
 * sa part, comme `TransferHalves` de l'API.
 */
export function leaveAll(): void {
    const db = demoDb();
    const lists = sharedLists();
    const gone = new Set(db.accounts.filter((item) => item.isFamily).map((item) => item.publicId));
    for (const key of SHARED_LISTS) lists[key] = lists[key].filter((item) => !item.isFamily);
    db.budgets = db.budgets.filter((item) => !item.isFamily);
    db.paymentMethods = db.paymentMethods.filter((item) => !gone.has(item.accountPublicId));
    db.transactions = db.transactions.flatMap((tx) => {
        const legs = tx.movements.filter((move) => !gone.has(move.accountPublicId));
        if (legs.length === tx.movements.length) return [tx];
        return legs.length ? [ownHalf(tx, legs[0])] : [];
    });
    refreshBudgets(db);
    refreshGoals(db);
}
