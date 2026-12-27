/**
 * Retrait d'un partage du foyer, comme `FamilyShareCommands` de l'API : la ressource redevient personnelle. Dans la démo, Sacha possède
 * le foyer et a créé tout ce qui y est commun : tout lui revient. Les catégories et tiers du foyer encore cités sont copiés dans son
 * plan, l'original reste au foyer.
 */
import type { Account } from '@/features/accounts/types';
import type { Budget } from '@/features/budgets/types';
import { findCategoryInTree } from '@/features/categories/format';
import { createPublicId, demoDb, refreshBudgets, refreshGoals } from '@/features/demo/db';
import type { SavingsGoal } from '@/features/savings-goals/types';
import type { Transaction } from '@/features/transactions/types';
import { AppError } from '@/utils/errors/app-error';

type Item = { publicId: string; isFamily?: boolean };
type Filed = { categoryPublicId: string | null; tierPublicId: string | null };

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
        if (goal.isFamily && goal.accountPublicId === id) goal.accountPublicId = null;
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
    if (db.accounts.find((item) => item.publicId === goal.accountPublicId)?.isFamily) goal.accountPublicId = null;
    goal.isFamily = false;
    goal.updatedAt = new Date().toISOString();
    refreshGoals(db);
    return goal;
}
