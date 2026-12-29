import { demoDb } from '@/features/demo/db';
import { matchesSearchWords, searchWords, type SearchTarget } from '@/utils/helpers/search-words';
import {
    SEARCH_LIMIT,
    SEARCH_LIMIT_MAX,
    SEARCH_TYPES,
    type SearchGroup,
    type SearchItem,
    type SearchResponse,
    type SearchType
} from '@/features/search/types';
import { tierSearchHaystack } from '@/features/tiers/format';
import type { Transaction } from '@/features/transactions/types';

type Row = SearchTarget & { item: SearchItem };

const join = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' ');

function nameOf(list: { publicId: string; name: string }[], id: string | null | undefined): string | null {
    return list.find((item) => item.publicId === id)?.name ?? null;
}

/** Ce qu'une transaction offre à la recherche : la même chose dans la liste et dans la recherche globale. */
export function transactionSearchTarget(tx: Transaction): SearchTarget {
    const db = demoDb();
    return {
        text: join(
            tx.label,
            tx.type,
            tx.currency,
            nameOf(db.categories, tx.categoryPublicId),
            nameOf(db.tiers, tx.tierPublicId),
            ...tx.tagPublicIds.map((id) => nameOf(db.tags, id)),
            ...tx.movements.map((move) => nameOf(db.accounts, move.accountPublicId))
        ),
        amount: tx.amount,
        dates: [tx.operationDate, tx.valueDate]
    };
}

function rowsOf(type: SearchType): Row[] {
    const db = demoDb();
    const byName = <T extends { name: string }>(list: T[]) => [...list].sort((a, b) => a.name.localeCompare(b.name));
    switch (type) {
        case 'accounts':
            return byName(db.accounts).map((account) => ({
                item: {
                    publicId: account.publicId,
                    title: account.name,
                    subtitle: account.institutionName,
                    // le solde ne sort pas dans la recherche, comme dans l'API
                    amount: null,
                    currency: account.currency
                },
                text: join(account.name, account.institutionName)
            }));
        case 'transactions':
            return [...db.transactions]
                .sort((a, b) => b.operationDate.localeCompare(a.operationDate) || b.publicId.localeCompare(a.publicId))
                .map((tx) => ({
                    item: {
                        publicId: tx.publicId,
                        title: tx.label,
                        subtitle: nameOf(db.categories, tx.categoryPublicId) ?? nameOf(db.tiers, tx.tierPublicId),
                        kind: tx.type,
                        date: tx.operationDate,
                        amount: tx.amount == null ? null : Math.abs(tx.amount),
                        currency: tx.currency
                    },
                    ...transactionSearchTarget(tx)
                }));
        case 'tiers':
            return byName(db.tiers).map((tier) => ({
                item: { publicId: tier.publicId, title: tier.name, kind: tier.nature },
                text: tierSearchHaystack(tier)
            }));
        case 'categories':
            return byName(db.categories).map((category) => ({
                item: {
                    publicId: category.publicId,
                    title: category.name,
                    subtitle: nameOf(db.categories, category.parentPublicId),
                    kind: category.type,
                    color: category.color,
                    icon: category.icone,
                    parentPublicId: category.parentPublicId
                },
                text: category.name
            }));
        case 'tags':
            return byName(db.tags).map((tag) => ({ item: { publicId: tag.publicId, title: tag.name, color: tag.color }, text: tag.name }));
        case 'budgets':
            return byName(db.budgets).map((budget) => ({
                item: { publicId: budget.publicId, title: budget.name, amount: budget.limitAmount, currency: budget.currency },
                text: join(budget.name, nameOf(db.categories, budget.categoryPublicId))
            }));
        case 'goals':
            return byName(db.goals).map((goal) => ({
                item: { publicId: goal.publicId, title: goal.name, amount: goal.targetAmount, currency: goal.currency },
                text: goal.name
            }));
        case 'recurring':
            return byName([
                ...db.recurringExpenses.map((item) => ({ ...item, kind: 'expense' })),
                ...db.recurringIncomes.map((item) => ({ ...item, kind: 'income' }))
            ]).map((item) => ({
                item: {
                    publicId: item.publicId,
                    title: item.name,
                    subtitle: nameOf(db.tiers, item.tierPublicId),
                    kind: item.kind,
                    date: item.nextDueDate,
                    amount: item.plannedAmount,
                    currency: item.currency
                },
                text: join(item.name, nameOf(db.tiers, item.tierPublicId), nameOf(db.categories, item.categoryPublicId)),
                amount: item.plannedAmount,
                dates: [item.nextDueDate],
                upcoming: true
            }));
        case 'contracts':
            return byName(db.contracts).map((contract) => ({
                item: {
                    publicId: contract.publicId,
                    title: contract.name,
                    subtitle: nameOf(db.tiers, contract.tierPublicId),
                    kind: contract.type
                },
                text: join(contract.name, contract.contractNumber, nameOf(db.tiers, contract.tierPublicId))
            }));
        case 'events':
            return db.calendarEvents.map((event) => {
                const date = event.startDate ?? event.startUtc?.slice(0, 10);
                return {
                    item: { publicId: event.publicId, title: event.title, subtitle: event.lieu, date },
                    text: join(event.title, event.lieu),
                    dates: [date],
                    upcoming: true
                };
            });
        case 'files':
            return db.files.map((file) => ({
                item: { publicId: file.publicId, title: file.nameOriginal, subtitle: file.description, date: file.documentDate },
                text: join(file.nameOriginal, file.description),
                dates: [file.documentDate]
            }));
    }
}

/** `GET /api/search` de la démo : chaque mot doit correspondre, au texte, à un montant ou à une date. */
export function demoSearch(query: URLSearchParams): SearchResponse {
    const q = query.get('q')?.trim() ?? '';
    const words = searchWords(q);
    const wanted = query.get('types')?.split(',');
    const limit = Math.min(SEARCH_LIMIT_MAX, Math.max(1, Number(query.get('limit') ?? SEARCH_LIMIT)));
    const start = (Math.max(1, Number(query.get('page') ?? 1)) - 1) * limit;
    const groups = SEARCH_TYPES.filter((type) => !wanted || wanted.includes(type)).flatMap((type): SearchGroup[] => {
        const found = rowsOf(type).filter((row) => matchesSearchWords(row, words));
        const items = found.slice(start, start + limit).map((row) => row.item);
        return items.length ? [{ type, items, hasMore: found.length > start + limit }] : [];
    });
    return { query: q, groups };
}
