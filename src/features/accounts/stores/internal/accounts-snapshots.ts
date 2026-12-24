import { accountsApi } from '@/features/accounts/api';
import { isPeriodLocked } from '@/features/accounts/period-lock';
import { canWriteBalanceSnapshots } from '@/features/accounts/rights';
import type {
    AccountBalanceSnapshot,
    CreateBalanceSnapshotPayload,
    PointTransactionsPayload,
    Reconciliation,
    ReconciliationSummary,
    UpdateBalanceSnapshotPayload
} from '@/features/accounts/types';
import { AppError } from '@/utils/errors/app-error';
import { nextPageFromLoaded } from '@/utils/helpers/paging';
import {
    ACCOUNT_NOT_FOUND_CODE,
    assertAccountAllowed,
    requireLocalAccount,
    SNAPSHOT_NOT_FOUND_MESSAGE
} from '@/features/accounts/stores/internal/accounts-authz';
import type { AccountsState } from '@/features/accounts/stores/internal/accounts-state';

/** Opérations lues par page à l'écran de pointage : un mois ordinaire tient dans la première. */
const RECONCILIATION_PAGE_SIZE = 100;

/** Ordre UI / chip écart : plus récent `snapshotAt` d’abord, puis `createdAt`. */
function sortSnapshotsDesc(items: AccountBalanceSnapshot[]): AccountBalanceSnapshot[] {
    return [...items].sort((a, b) => {
        const byAt = b.snapshotAt.localeCompare(a.snapshotAt);
        if (byAt !== 0) return byAt;
        return b.createdAt.localeCompare(a.createdAt);
    });
}

/** Fusionne (déduplique par `publicId`) puis trie DESC — load page / append / create. */
function mergeSnapshotsDesc(
    existing: readonly AccountBalanceSnapshot[],
    incoming: readonly AccountBalanceSnapshot[]
): AccountBalanceSnapshot[] {
    const byId = new Map<string, AccountBalanceSnapshot>();
    for (const s of existing) byId.set(s.publicId, s);
    for (const s of incoming) byId.set(s.publicId, s);
    return sortSnapshotsDesc([...byId.values()]);
}

/**
 * Actions liées aux snapshots de solde.
 * @param state État partagé du store.
 * @returns Les actions snapshots.
 */
export function createAccountsSnapshots(state: AccountsState) {
    const {
        accounts,
        snapshotsByAccountId,
        selectedAccount,
        loadingSnapshots,
        loadingMoreSnapshots,
        snapshotsPageSize,
        snapshotsTotalCount,
        error,
        cache,
        clearError,
        beginActing,
        endActing,
        setSnapshotsForAccount,
        activateSnapshotsView
    } = state;

    /** Incrémente à chaque `loadBalanceSnapshots` — ignore les réponses tardives d’un autre compte. */
    let snapshotsRequestSeq = 0;
    /** Bumpé après create/delete local — ignore un GET démarré avant. */
    let snapshotsDataGen = 0;

    function bumpSnapshotsData(accountPublicId: string) {
        snapshotsDataGen += 1;
        cache.touch(`snapshots:${accountPublicId}`);
    }

    /**
     * Charge l’historique des snapshots de solde d’un compte (page 1).
     * @param accountPublicId Identifiant public du compte.
     * @param force Si `true`, ignore le TTL et refetch.
     */
    async function loadBalanceSnapshots(accountPublicId: string, force = false) {
        const requestId = ++snapshotsRequestSeq;
        const cacheKey = `snapshots:${accountPublicId}`;
        const needsFetch = force || !cache.isFresh(cacheKey);
        // Un loadMore en vol est supplanté (sa réponse sera ignorée via le seq) : libérer le verrou.
        loadingMoreSnapshots.value = false;
        loadingSnapshots.value = true;
        clearError();

        async function fetchSnapshots(ensureForce: boolean): Promise<boolean> {
            let applied = false;
            const genAtStart = snapshotsDataGen;
            await cache.ensure(
                cacheKey,
                async () => {
                    try {
                        const result = await accountsApi.listBalanceSnapshots(accountPublicId, { page: 1, pageSize: 50 });
                        if (requestId !== snapshotsRequestSeq) return;
                        if (genAtStart !== snapshotsDataGen) return;
                        const items = sortSnapshotsDesc(Array.isArray(result?.items) ? result.items : []);
                        setSnapshotsForAccount(accountPublicId, items, {
                            page: result?.page ?? 1,
                            pageSize: result?.pageSize ?? 50,
                            totalCount: result?.totalCount ?? items.length,
                            append: false
                        });
                        applied = true;
                    } catch (e: unknown) {
                        if (requestId === snapshotsRequestSeq) {
                            error.value = e instanceof Error ? e.message : String(e);
                        }
                        throw e;
                    }
                },
                { force: ensureForce }
            );
            return applied;
        }

        try {
            const applied = await fetchSnapshots(force);
            if (requestId === snapshotsRequestSeq && needsFetch && !applied) {
                await fetchSnapshots(true);
            }
        } finally {
            if (requestId === snapshotsRequestSeq) {
                loadingSnapshots.value = false;
            }
        }
        if (requestId !== snapshotsRequestSeq) {
            cache.invalidate(cacheKey);
            return;
        }
        if (selectedAccount.value?.publicId === accountPublicId) {
            activateSnapshotsView(accountPublicId);
        }
    }

    /** Ignore les réponses relevés en vol (fermeture / changement de compte). */
    function cancelPendingSnapshotsLoads() {
        snapshotsRequestSeq += 1;
        loadingSnapshots.value = false;
        loadingMoreSnapshots.value = false;
    }

    /**
     * Charge la page suivante des relevés (append).
     * @param accountPublicId Identifiant public du compte.
     */
    async function loadMoreBalanceSnapshots(accountPublicId: string) {
        if (selectedAccount.value?.publicId !== accountPublicId) return;
        if (loadingSnapshots.value || loadingMoreSnapshots.value) return;
        if (balanceSnapshotsLength(accountPublicId) >= snapshotsTotalCount.value) return;

        const requestId = ++snapshotsRequestSeq;
        loadingMoreSnapshots.value = true;
        clearError();
        try {
            const size = snapshotsPageSize.value || 50;
            // Page déduite du nombre de relevés chargés : après une suppression locale les offsets serveur
            // reculent d’un cran, `page + 1` sauterait un relevé (dédup par `publicId` au merge).
            const nextPage = nextPageFromLoaded(balanceSnapshotsLength(accountPublicId), size);
            const result = await accountsApi.listBalanceSnapshots(accountPublicId, {
                page: nextPage,
                pageSize: size
            });
            if (requestId !== snapshotsRequestSeq) return;
            if (selectedAccount.value?.publicId !== accountPublicId) return;
            const incoming = Array.isArray(result?.items) ? result.items : [];
            const prev = snapshotsByAccountId.get(accountPublicId)?.items ?? [];
            const merged = mergeSnapshotsDesc(prev, incoming);
            setSnapshotsForAccount(accountPublicId, merged, {
                page: result?.page ?? nextPage,
                pageSize: result?.pageSize ?? size,
                // Page vide : plus rien côté serveur, on arrête hasMore.
                totalCount: incoming.length ? (result?.totalCount ?? snapshotsTotalCount.value) : merged.length,
                append: false
            });
            cache.touch(`snapshots:${accountPublicId}`);
        } catch (e: unknown) {
            if (requestId === snapshotsRequestSeq) {
                error.value = e instanceof Error ? e.message : String(e);
            }
            throw e;
        } finally {
            if (requestId === snapshotsRequestSeq) {
                loadingMoreSnapshots.value = false;
            }
        }
    }

    function balanceSnapshotsLength(accountPublicId: string) {
        return snapshotsByAccountId.get(accountPublicId)?.items.length ?? 0;
    }

    function removeSnapshotLocal(accountPublicId: string, snapshotPublicId: string) {
        const prev = snapshotsByAccountId.get(accountPublicId);
        const current = prev?.items ?? [];
        if (!current.some((s) => s.publicId === snapshotPublicId)) return;
        const nextTotal = Math.max(0, (prev?.totalCount ?? current.length) - 1);
        setSnapshotsForAccount(
            accountPublicId,
            current.filter((s) => s.publicId !== snapshotPublicId),
            { totalCount: nextTotal }
        );
    }

    /**
     * Crée un snapshot de solde et l’insère dans la liste (triée par date).
     * @param accountPublicId Identifiant public du compte.
     * @param payload Données du snapshot (solde, date, note…).
     * @returns Le snapshot créé.
     */
    async function createBalanceSnapshot(accountPublicId: string, payload: CreateBalanceSnapshotPayload) {
        beginActing();
        clearError();
        try {
            const local = requireLocalAccount(accounts.value, selectedAccount.value, accountPublicId);
            assertAccountAllowed(canWriteBalanceSnapshots(local));
            const snapshot = await accountsApi.createBalanceSnapshot(accountPublicId, payload);
            const prev = snapshotsByAccountId.get(accountPublicId);
            const current = prev?.items ?? [];
            const nextTotal = (prev?.totalCount ?? current.length) + 1;
            setSnapshotsForAccount(accountPublicId, mergeSnapshotsDesc(current, [snapshot]), {
                totalCount: nextTotal
            });
            bumpSnapshotsData(accountPublicId);
            return snapshot;
        } catch (e: unknown) {
            error.value = e instanceof Error ? e.message : String(e);
            throw e;
        } finally {
            endActing();
        }
    }

    /**
     * Corrige un relevé manuel (solde, date, note). Ne change pas `currentBalance`.
     * @param accountPublicId Identifiant public du compte.
     * @param snapshotPublicId Identifiant public du relevé.
     * @param payload PUT complet (note vide → `null`). `unlockPeriod` confirme le retrait d'un verrou.
     * @returns Le relevé mis à jour.
     */
    async function updateBalanceSnapshot(accountPublicId: string, snapshotPublicId: string, payload: UpdateBalanceSnapshotPayload) {
        beginActing();
        clearError();
        try {
            const local = requireLocalAccount(accounts.value, selectedAccount.value, accountPublicId);
            assertAccountAllowed(canWriteBalanceSnapshots(local));
            const snapshot = await accountsApi.updateBalanceSnapshot(accountPublicId, snapshotPublicId, payload);
            const prev = snapshotsByAccountId.get(accountPublicId);
            const current = prev?.items ?? [];
            const without = current.filter((s) => s.publicId !== snapshot.publicId);
            setSnapshotsForAccount(accountPublicId, mergeSnapshotsDesc(without, [snapshot]), {
                totalCount: prev?.totalCount ?? without.length + 1
            });
            bumpSnapshotsData(accountPublicId);
            if (payload.unlockPeriod) await reloadLocks(accountPublicId);
            return snapshot;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (err.status === 404 && err.code !== ACCOUNT_NOT_FOUND_CODE) {
                removeSnapshotLocal(accountPublicId, snapshotPublicId);
                bumpSnapshotsData(accountPublicId);
                error.value = SNAPSHOT_NOT_FOUND_MESSAGE;
            } else if (!isPeriodLocked(err)) {
                // période verrouillée : l'écran demande confirmation, ce n'est pas une erreur à afficher
                error.value = err.message;
            }
            throw err;
        } finally {
            endActing();
        }
    }

    /**
     * Supprime un snapshot de solde.
     * @param accountPublicId Identifiant public du compte.
     * @param snapshotPublicId Identifiant public du snapshot à supprimer.
     * @param unlockPeriod Confirme le retrait du verrou des périodes que ce relevé ferme ou ouvre.
     */
    async function deleteBalanceSnapshot(accountPublicId: string, snapshotPublicId: string, unlockPeriod = false) {
        beginActing();
        clearError();
        try {
            const local = requireLocalAccount(accounts.value, selectedAccount.value, accountPublicId);
            assertAccountAllowed(canWriteBalanceSnapshots(local));
            await accountsApi.deleteBalanceSnapshot(accountPublicId, snapshotPublicId, unlockPeriod);
            removeSnapshotLocal(accountPublicId, snapshotPublicId);
            bumpSnapshotsData(accountPublicId);
            if (unlockPeriod) await reloadLocks(accountPublicId);
        } catch (e: unknown) {
            if (!isPeriodLocked(e)) error.value = e instanceof Error ? e.message : String(e);
            throw e;
        } finally {
            endActing();
        }
    }

    /** Un relevé ferme une période et ouvre la suivante : les verrous retirés se lisent sur d'autres lignes que la sienne. */
    async function reloadLocks(accountPublicId: string) {
        await loadBalanceSnapshots(accountPublicId, true).catch(() => undefined);
    }

    /**
     * Pointage d'un relevé. L'état reste à l'écran qui le demande, et l'erreur aussi : la liste des relevés, derrière, n'a
     * pas à l'afficher.
     * @param page Page d'opérations, de la plus ancienne à la plus récente.
     */
    function loadReconciliation(accountPublicId: string, snapshotPublicId: string, page = 1): Promise<Reconciliation> {
        return accountsApi.getReconciliation(accountPublicId, snapshotPublicId, page, RECONCILIATION_PAGE_SIZE);
    }

    async function writeReconciliation(accountPublicId: string, write: () => Promise<ReconciliationSummary>) {
        const local = requireLocalAccount(accounts.value, selectedAccount.value, accountPublicId);
        assertAccountAllowed(canWriteBalanceSnapshots(local));
        return write();
    }

    /** Pointe des opérations, ou les dépointe. @returns Les totaux à jour. */
    function pointTransactions(accountPublicId: string, snapshotPublicId: string, payload: PointTransactionsPayload) {
        return writeReconciliation(accountPublicId, () => accountsApi.pointTransactions(accountPublicId, snapshotPublicId, payload));
    }

    /** Verrouille la période ; refusé (400) tant qu'il reste un écart. */
    function lockReconciliation(accountPublicId: string, snapshotPublicId: string) {
        return writeReconciliation(accountPublicId, () => accountsApi.lockReconciliation(accountPublicId, snapshotPublicId));
    }

    function unlockReconciliation(accountPublicId: string, snapshotPublicId: string) {
        return writeReconciliation(accountPublicId, () => accountsApi.unlockReconciliation(accountPublicId, snapshotPublicId));
    }

    return {
        loadBalanceSnapshots,
        loadMoreBalanceSnapshots,
        cancelPendingSnapshotsLoads,
        createBalanceSnapshot,
        updateBalanceSnapshot,
        deleteBalanceSnapshot,
        loadReconciliation,
        pointTransactions,
        lockReconciliation,
        unlockReconciliation
    };
}

export type AccountsSnapshots = ReturnType<typeof createAccountsSnapshots>;
