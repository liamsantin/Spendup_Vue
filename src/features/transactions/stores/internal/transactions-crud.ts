import { AppError } from '@/utils/errors/app-error';
import { nextPageFromLoaded } from '@/utils/helpers/paging';
import { ASSET_NOT_FOUND_MESSAGE } from '@/features/assets/types';
import { isPeriodLocked } from '@/features/accounts/period-lock';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';
import { involvedAccountPublicIds, normalizeTransaction, sanitizeFilePublicIds } from '@/features/transactions/format';
import { transactionsApi } from '@/features/transactions/api';
import type { SetTransactionTaxNaturePayload } from '@/features/transactions/tax-nature';
import type { SetTransactionSplitPayload } from '@/features/transactions/split';
import { canWriteTransaction, canWriteTransactions, canWriteTransfer } from '@/features/transactions/rights';
import { buildCreateTransactionPayload, buildUpdateTransactionPayload, type TransactionFormFields } from '@/features/transactions/payload';
import { refreshTagCountersIfLoaded } from '@/features/tags/stores/tags-store';
import { TRANSACTION_PAGE_SIZE_DEFAULT, type ListTransactionsQuery, type Transaction } from '@/features/transactions/types';
import { userListPageSize } from '@/features/user-settings/display-preferences';
import {
    EMPTY_LIST_QUERY,
    listCacheKey,
    normalizeListQuery,
    parseListCacheKey,
    serverListFilters,
    type TransactionsState
} from '@/features/transactions/stores/internal/transactions-state';
import { undoable } from '@/features/undo/undo';

export const TRANSACTION_NOT_FOUND_CODE = 'transaction_not_found';
export const TRANSACTION_NOT_FOUND_MESSAGE = 'Cette transaction n’est plus disponible.';
export const TRANSACTION_FORBIDDEN_CODE = 'transaction_forbidden';
export const TRANSACTION_FORBIDDEN_MESSAGE = 'Action non autorisée sur cette transaction.';

/** Fuseau de l'utilisateur pour juger une date future comme l'API (`null` = fuseau du navigateur). */
function userTimeZone(): string | null {
    return useUserSettingsStore().current.timezone ?? null;
}

function isAssetNotFound(err: AppError): boolean {
    return err.status === 404 && err.message === ASSET_NOT_FOUND_MESSAGE;
}

function payloadErrorMessage(code: string): string {
    switch (code) {
        case 'typeInvalid':
            return 'Type de transaction invalide (depense, revenu, transfert).';
        case 'accountRequired':
            return 'Compte requis.';
        case 'labelRequired':
            return 'Le libellé de la transaction est obligatoire.';
        case 'labelTooLong':
            return 'Le libellé de la transaction dépasse 255 caractères.';
        case 'amountInvalid':
            return 'Le montant de la transaction est invalide.';
        case 'amountNotPositive':
            return 'Le montant de la transaction doit être strictement positif.';
        case 'operationDateRequired':
            return 'La date d’opération est obligatoire.';
        case 'operationDateInvalid':
            return 'La date d’opération est invalide.';
        case 'operationDateFuture':
            return 'La date d’opération ne peut pas être dans le futur.';
        case 'valueDateInvalid':
            return 'La date de valeur est invalide.';
        case 'valueDateBeforeOperation':
            return 'La date de valeur ne peut pas précéder la date d’opération.';
        case 'counterpartyRequired':
            return 'Le compte cible est obligatoire pour un transfert.';
        case 'counterpartyNotAllowed':
            return 'Un compte cible n’est accepté que pour un transfert.';
        case 'counterpartySame':
            return 'Les deux comptes d’un transfert doivent être différents.';
        case 'accountArchived':
            return 'Impossible de modifier un compte archivé. Restaurez-le d’abord.';
        case 'receivedRequired':
            return 'Le montant reçu est obligatoire pour un transfert entre devises.';
        case 'receivedInvalid':
            return 'Le montant reçu est invalide.';
        case 'receivedNotPositive':
            return 'Le montant reçu doit être strictement positif.';
        case 'feeInvalid':
            return 'Les frais de change sont invalides.';
        case 'feeTooHigh':
            return 'Les frais de change doivent être inférieurs au montant débité.';
        case 'forbidden':
            return TRANSACTION_FORBIDDEN_MESSAGE;
        case 'savingsGoalInvalid':
            return 'Objectif d’épargne introuvable.';
        case 'savingsGoalNoAccount':
            return 'Liez un compte à l’objectif avant d’y rattacher une transaction.';
        case 'savingsGoalCurrencyMismatch':
            return 'La devise de la transaction doit être celle de l’objectif.';
        case 'savingsGoalAccountMismatch':
            return 'La transaction doit toucher le compte rattaché à l’objectif.';
        default:
            return 'Données invalides.';
    }
}

/**
 * CRUD listes paginées + mutations.
 */
export function createTransactionsCrud(state: TransactionsState) {
    const {
        items,
        itemsByListKey,
        activeListKey,
        pageSize,
        totalCount,
        loading,
        loadingMore,
        error,
        cache,
        initialized,
        clearError,
        beginActing,
        endActing,
        setList,
        activateList,
        upsertItem,
        removeItemLocal,
        invalidateAllLists
    } = state;

    let listRequestSeq = 0;

    function accountsStore() {
        return useAccountsStore();
    }

    function assertCanWriteAccounts(accountPublicIds: string[]) {
        const accounts = accountsStore().accounts;
        for (const id of accountPublicIds) {
            const account = accounts.find((a) => a.publicId === id);
            if (!account || !canWriteTransactions(account)) {
                throw new AppError(TRANSACTION_FORBIDDEN_MESSAGE, 403, TRANSACTION_FORBIDDEN_CODE);
            }
        }
    }

    function rememberNotFound() {
        error.value = TRANSACTION_NOT_FOUND_MESSAGE;
    }

    async function notifyRecurringDuesAfterTransactionRemoved(publicId: string, known?: Transaction) {
        const { useRecurringPaymentsStore } = await import('@/features/recurring-payments/stores/recurring-payments-store');
        await useRecurringPaymentsStore()
            .syncDuesAfterTransactionRemoved({
                transactionPublicId: publicId,
                recurringExpensePublicId: known?.recurringExpensePublicId,
                recurringIncomePublicId: known?.recurringIncomePublicId
            })
            .catch(() => undefined);
    }

    function touchHydratedListCaches() {
        for (const key of itemsByListKey.keys()) {
            cache.touch(key);
        }
    }

    async function refreshAccountBalances(accountPublicIds: string[]) {
        const accounts = accountsStore();
        await accounts.loadAccounts(true).catch(() => undefined);
        const selected = accounts.selectedAccount?.publicId;
        if (selected && accountPublicIds.includes(selected)) {
            await accounts.loadAccountDetail(selected, true).catch(() => undefined);
        }
    }

    async function loadList(query: ListTransactionsQuery & { force?: boolean } = {}) {
        const normalized = normalizeListQuery(query);
        const key = listCacheKey(normalized);
        const requestId = ++listRequestSeq;
        const force = !!query.force;
        // Un loadMore en vol est supplanté (sa réponse sera ignorée via le seq) : libérer le verrou.
        loadingMore.value = false;
        activateList(key);
        loading.value = true;
        clearError();

        async function fetchPage(ensureForce: boolean): Promise<boolean> {
            let applied = false;
            await cache.ensure(
                key,
                async () => {
                    try {
                        const result = await transactionsApi.list({
                            accountPublicId: normalized.accountPublicId ?? undefined,
                            categoryPublicId: normalized.categoryPublicId ?? undefined,
                            tagPublicId: normalized.tagPublicId ?? undefined,
                            tierPublicId: normalized.tierPublicId ?? undefined,
                            recurringExpensePublicId: normalized.recurringExpensePublicId ?? undefined,
                            recurringIncomePublicId: normalized.recurringIncomePublicId ?? undefined,
                            assetPublicId: normalized.assetPublicId ?? undefined,
                            type: normalized.type ?? undefined,
                            from: normalized.from ?? undefined,
                            to: normalized.to ?? undefined,
                            search: normalized.search ?? undefined,
                            ...serverListFilters(normalized),
                            page: 1,
                            pageSize: query.pageSize ?? userListPageSize()
                        });
                        if (requestId !== listRequestSeq) return;
                        const nextItems = Array.isArray(result?.items) ? result.items : [];
                        setList(key, nextItems, {
                            page: result?.page ?? 1,
                            pageSize: result?.pageSize ?? query.pageSize ?? userListPageSize(),
                            totalCount: result?.totalCount ?? nextItems.length
                        });
                        applied = true;
                    } catch (e: unknown) {
                        if (requestId === listRequestSeq) {
                            const err = AppError.fromUnknown(e);
                            error.value = err.status === 404 && !isAssetNotFound(err) ? TRANSACTION_NOT_FOUND_MESSAGE : err.message;
                        }
                        throw e;
                    }
                },
                { force: ensureForce }
            );
            return applied;
        }

        try {
            const applied = await fetchPage(force);
            if (requestId === listRequestSeq && (force || !cache.isFresh(key)) && !applied) {
                await fetchPage(true);
            }
        } finally {
            if (requestId === listRequestSeq) {
                loading.value = false;
                initialized.value = true;
            }
        }
        if (requestId !== listRequestSeq) {
            cache.invalidate(key);
            return;
        }
        activateList(key);
    }

    function cancelPendingLoads() {
        listRequestSeq += 1;
        loading.value = false;
        loadingMore.value = false;
    }

    async function loadMore() {
        if (loading.value || loadingMore.value) return;
        if (items.value.length >= totalCount.value) return;
        const key = activeListKey.value;
        const query = parseListCacheKey(key);
        const requestId = ++listRequestSeq;
        loadingMore.value = true;
        clearError();
        try {
            const size = pageSize.value || userListPageSize();
            // Page déduite du nombre d’éléments chargés (robuste aux suppressions locales qui décalent les offsets serveur).
            const loaded = itemsByListKey.get(key)?.items.length ?? items.value.length;
            const nextPage = nextPageFromLoaded(loaded, size, TRANSACTION_PAGE_SIZE_DEFAULT);
            const result = await transactionsApi.list({
                accountPublicId: query.accountPublicId ?? undefined,
                categoryPublicId: query.categoryPublicId ?? undefined,
                tagPublicId: query.tagPublicId ?? undefined,
                tierPublicId: query.tierPublicId ?? undefined,
                recurringExpensePublicId: query.recurringExpensePublicId ?? undefined,
                recurringIncomePublicId: query.recurringIncomePublicId ?? undefined,
                assetPublicId: query.assetPublicId ?? undefined,
                type: query.type ?? undefined,
                from: query.from ?? undefined,
                to: query.to ?? undefined,
                search: query.search ?? undefined,
                ...serverListFilters(query),
                page: nextPage,
                pageSize: size
            });
            if (requestId !== listRequestSeq) return;
            const incoming = Array.isArray(result?.items) ? result.items : [];
            const prev = itemsByListKey.get(key)?.items ?? [];
            const byId = new Map<string, Transaction>();
            for (const item of prev) byId.set(item.publicId, item);
            for (const item of incoming) byId.set(item.publicId, item);
            const merged = [...byId.values()];
            setList(key, merged, {
                page: result?.page ?? nextPage,
                pageSize: result?.pageSize ?? size,
                // Page vide : plus rien côté serveur, on arrête hasMore.
                totalCount: incoming.length ? (result?.totalCount ?? totalCount.value) : merged.length
            });
            cache.touch(key);
        } catch (e: unknown) {
            if (requestId === listRequestSeq) {
                error.value = AppError.fromUnknown(e).message;
            }
            throw e;
        } finally {
            if (requestId === listRequestSeq) {
                loadingMore.value = false;
            }
        }
    }

    /** `unlockPeriod` (création, modification, suppression) : confirme une écriture dans une période verrouillée. */
    async function createTransaction(fields: TransactionFormFields, options?: { filePublicIds?: string[]; unlockPeriod?: boolean }) {
        beginActing();
        clearError();
        try {
            const accounts = accountsStore().accounts;
            const source = accounts.find((a) => a.publicId === fields.accountPublicId.trim());
            if (!source || !canWriteTransactions(source)) {
                throw new AppError(TRANSACTION_FORBIDDEN_MESSAGE, 403, TRANSACTION_FORBIDDEN_CODE);
            }
            if (fields.type === 'transfert') {
                const target = accounts.find((a) => a.publicId === fields.counterpartyAccountPublicId.trim());
                if (!canWriteTransfer(source, target)) {
                    throw new AppError(TRANSACTION_FORBIDDEN_MESSAGE, 403, TRANSACTION_FORBIDDEN_CODE);
                }
            }
            const built = buildCreateTransactionPayload(fields, { accounts, timeZone: userTimeZone() });
            if (!built.ok) {
                throw new AppError(payloadErrorMessage(built.code), 400, built.code);
            }
            const filePublicIds = sanitizeFilePublicIds(options?.filePublicIds);
            const payload = {
                ...built.payload,
                ...(filePublicIds.length ? { filePublicIds } : {}),
                ...(options?.unlockPeriod ? { unlockPeriod: true } : {})
            };
            const created = normalizeTransaction(await transactionsApi.create(payload));
            upsertItem(created);
            touchHydratedListCaches();
            refreshTagCountersIfLoaded();
            await refreshAccountBalances(involvedAccountPublicIds(created));
            return created;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            // période verrouillée : l'écran demande confirmation, ce n'est pas une erreur à afficher
            if (!isPeriodLocked(err)) {
                error.value = err.status === 404 && !isAssetNotFound(err) ? TRANSACTION_NOT_FOUND_MESSAGE : err.message;
            }
            throw err;
        } finally {
            endActing();
        }
    }

    async function updateTransaction(publicId: string, fields: TransactionFormFields, options?: { unlockPeriod?: boolean }) {
        beginActing();
        clearError();
        try {
            const accounts = accountsStore().accounts;
            const known = state.allKnownItems().find((item) => item.publicId === publicId);
            if (known && !canWriteTransaction(known, accounts)) {
                throw new AppError(TRANSACTION_FORBIDDEN_MESSAGE, 403, TRANSACTION_FORBIDDEN_CODE);
            }
            if (!known) {
                assertCanWriteAccounts([fields.accountPublicId.trim()].filter(Boolean));
            }
            const built = buildUpdateTransactionPayload(fields, { accounts, timeZone: userTimeZone() });
            if (!built.ok) {
                throw new AppError(payloadErrorMessage(built.code), 400, built.code);
            }
            const payload = options?.unlockPeriod ? { ...built.payload, unlockPeriod: true } : built.payload;
            const updated = normalizeTransaction(await transactionsApi.update(publicId, payload));
            upsertItem(updated);
            touchHydratedListCaches();
            refreshTagCountersIfLoaded();
            await refreshAccountBalances(involvedAccountPublicIds(updated));
            return updated;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (isAssetNotFound(err)) {
                error.value = err.message;
            } else if (err.status === 404) {
                rememberNotFound();
                removeItemLocal(publicId);
            } else if (!isPeriodLocked(err)) {
                error.value = err.message;
            }
            throw err;
        } finally {
            endActing();
        }
    }

    /**
     * Geste sur la nature fiscale : n'altère ni montant ni mouvement, seulement la nature
     * de la transaction en cache.
     */
    async function setTransactionTaxNature(txPublicId: string, body: SetTransactionTaxNaturePayload) {
        beginActing();
        clearError();
        try {
            const result = await transactionsApi.setTaxNature(txPublicId, body);
            const known = state.allKnownItems().find((item) => item.publicId === txPublicId);
            if (known) {
                upsertItem({
                    ...known,
                    taxNature: result.taxNature,
                    taxNatureStatus: result.taxNatureStatus,
                    taxBeneficiary: result.beneficiary ?? null
                });
            }
            return result;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            error.value = err.message;
            throw err;
        } finally {
            endActing();
        }
    }

    /**
     * Ventilation (lot 3b) : `body` la pose, `null` la retire. Ni montant ni mouvement ne changent ; la catégorie en cache
     * devient celle de la plus grosse part.
     */
    async function setTransactionSplit(txPublicId: string, body: SetTransactionSplitPayload | null) {
        beginActing();
        clearError();
        try {
            const result = body
                ? await transactionsApi.setSplit(txPublicId, body)
                : await undoable(
                      'splitRemoved',
                      (undoId) => transactionsApi.clearSplit(txPublicId, undoId),
                      async () => upsertItem(normalizeTransaction(await transactionsApi.get(txPublicId)))
                  );
            const known = state.allKnownItems().find((item) => item.publicId === txPublicId);
            if (known) upsertItem({ ...known, categoryPublicId: result.categoryPublicId, splits: result.splits });
            return result;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            error.value = err.message;
            throw err;
        } finally {
            endActing();
        }
    }

    async function attachTransactionFile(txPublicId: string, filePublicId: string) {
        beginActing();
        clearError();
        try {
            const accounts = accountsStore().accounts;
            const known = state.allKnownItems().find((item) => item.publicId === txPublicId);
            if (known && !canWriteTransaction(known, accounts)) {
                throw new AppError(TRANSACTION_FORBIDDEN_MESSAGE, 403, TRANSACTION_FORBIDDEN_CODE);
            }
            const updated = normalizeTransaction(await transactionsApi.attachFile(txPublicId, filePublicId.trim()));
            upsertItem(updated);
            touchHydratedListCaches();
            return updated;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (err.status === 404) {
                rememberNotFound();
                removeItemLocal(txPublicId);
            } else {
                error.value = err.message;
            }
            throw err;
        } finally {
            endActing();
        }
    }

    async function detachTransactionFile(txPublicId: string, filePublicId: string) {
        beginActing();
        clearError();
        try {
            const accounts = accountsStore().accounts;
            const known = state.allKnownItems().find((item) => item.publicId === txPublicId);
            if (known && !canWriteTransaction(known, accounts)) {
                throw new AppError(TRANSACTION_FORBIDDEN_MESSAGE, 403, TRANSACTION_FORBIDDEN_CODE);
            }
            await transactionsApi.detachFile(txPublicId, filePublicId.trim());
            const current = known ?? state.allKnownItems().find((item) => item.publicId === txPublicId);
            if (current) {
                upsertItem({
                    ...current,
                    files: (current.files ?? []).filter((file) => file.publicId !== filePublicId.trim())
                });
            }
            touchHydratedListCaches();
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (err.status === 404) {
                rememberNotFound();
                removeItemLocal(txPublicId);
            } else {
                error.value = err.message;
            }
            throw err;
        } finally {
            endActing();
        }
    }

    /** Suppression annulée : liste, soldes, compteurs et échéances liées sont relus. */
    async function reloadAfterDeletionUndone(accountIds: string[], known?: Transaction) {
        invalidateAllLists();
        refreshTagCountersIfLoaded();
        await Promise.all([refetchActive(), refreshAccountBalances(accountIds)]);
        const templates = [
            ['expense', known?.recurringExpensePublicId],
            ['income', known?.recurringIncomePublicId]
        ] as const;
        for (const [kind, templateId] of templates) {
            if (!templateId) continue;
            const { useRecurringPaymentsStore } = await import('@/features/recurring-payments/stores/recurring-payments-store');
            await useRecurringPaymentsStore()
                .loadDues(kind, templateId, { force: true })
                .catch(() => undefined);
        }
    }

    async function deleteTransaction(publicId: string, options?: { unlockPeriod?: boolean }) {
        beginActing();
        clearError();
        const known = state.allKnownItems().find((item) => item.publicId === publicId);
        const accountIds = known ? involvedAccountPublicIds(known) : [];
        try {
            if (known) {
                const accounts = accountsStore().accounts;
                if (!canWriteTransaction(known, accounts)) {
                    throw new AppError(TRANSACTION_FORBIDDEN_MESSAGE, 403, TRANSACTION_FORBIDDEN_CODE);
                }
            }
            await undoable(
                'transactionDeleted',
                (undoId) => transactionsApi.remove(publicId, options?.unlockPeriod, undoId),
                () => reloadAfterDeletionUndone(accountIds, known)
            );
            removeItemLocal(publicId);
            touchHydratedListCaches();
            refreshTagCountersIfLoaded();
            await refreshAccountBalances(accountIds);
            await notifyRecurringDuesAfterTransactionRemoved(publicId, known);
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (err.status === 404) {
                rememberNotFound();
                removeItemLocal(publicId);
                refreshTagCountersIfLoaded();
                await notifyRecurringDuesAfterTransactionRemoved(publicId, known);
            } else if (!isPeriodLocked(err)) {
                error.value = err.message;
            }
            throw err;
        } finally {
            endActing();
        }
    }

    async function refetchAccount(accountPublicId: string) {
        invalidateAllLists();
        const current = parseListCacheKey(activeListKey.value);
        const touchesActive = !current.accountPublicId || current.accountPublicId === accountPublicId;
        if (touchesActive) {
            await loadList({
                accountPublicId: current.accountPublicId ?? undefined,
                categoryPublicId: current.categoryPublicId ?? undefined,
                tagPublicId: current.tagPublicId ?? undefined,
                tierPublicId: current.tierPublicId ?? undefined,
                recurringExpensePublicId: current.recurringExpensePublicId ?? undefined,
                recurringIncomePublicId: current.recurringIncomePublicId ?? undefined,
                assetPublicId: current.assetPublicId ?? undefined,
                from: current.from ?? undefined,
                to: current.to ?? undefined,
                search: current.search ?? undefined,
                ...serverListFilters(current),
                pageSize: pageSize.value || userListPageSize(),
                force: true
            }).catch(() => undefined);
            return;
        }
        const key = listCacheKey({ ...EMPTY_LIST_QUERY, accountPublicId });
        const size = itemsByListKey.get(key)?.pageSize || userListPageSize();
        try {
            const result = await transactionsApi.list({
                accountPublicId,
                page: 1,
                pageSize: size
            });
            const nextItems = Array.isArray(result?.items) ? result.items : [];
            setList(key, nextItems, {
                page: result?.page ?? 1,
                pageSize: result?.pageSize ?? size,
                totalCount: result?.totalCount ?? nextItems.length
            });
            cache.touch(key);
        } catch {
            // ignore background realtime errors
        }
    }

    /**
     * Recharge les pages déjà affichées après un retour d'onglet ou un événement temps réel : la page 1 est
     * relue, puis « Charger plus » est rejoué jusqu'à retrouver le nombre de lignes d'avant (position gardée,
     * et une liste chargée en entier pour un filtre client ne retombe pas à 200 lignes).
     */
    async function restoreDepth(previousCount: number, key: string) {
        let guard = 0;
        while (activeListKey.value === key && items.value.length < previousCount && items.value.length < totalCount.value && guard++ < 50) {
            const before = items.value.length;
            await loadMore().catch(() => undefined);
            if (items.value.length <= before) break;
        }
    }

    async function refetchActive(force = true) {
        const key = activeListKey.value;
        const previousCount = items.value.length;
        const current = parseListCacheKey(key);
        await loadList({
            accountPublicId: current.accountPublicId ?? undefined,
            categoryPublicId: current.categoryPublicId ?? undefined,
            tagPublicId: current.tagPublicId ?? undefined,
            tierPublicId: current.tierPublicId ?? undefined,
            recurringExpensePublicId: current.recurringExpensePublicId ?? undefined,
            recurringIncomePublicId: current.recurringIncomePublicId ?? undefined,
            assetPublicId: current.assetPublicId ?? undefined,
            type: current.type ?? undefined,
            from: current.from ?? undefined,
            to: current.to ?? undefined,
            search: current.search ?? undefined,
            ...serverListFilters(current),
            pageSize: pageSize.value || userListPageSize(),
            force
        }).catch(() => undefined);
        await restoreDepth(previousCount, key);
    }

    return {
        loadList,
        loadMore,
        restoreDepth,
        cancelPendingLoads,
        createTransaction,
        updateTransaction,
        attachTransactionFile,
        setTransactionTaxNature,
        setTransactionSplit,
        detachTransactionFile,
        deleteTransaction,
        refetchAccount,
        refetchActive,
        refreshAccountBalances
    };
}

export type TransactionsCrud = ReturnType<typeof createTransactionsCrud>;
