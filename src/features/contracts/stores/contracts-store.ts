import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { AppError } from '@/utils/errors/app-error';
import { useNotificationsStore } from '@/features/notifications';
import type { ContractChangedPayload } from '@/features/notifications';
import { contractsApi } from '@/features/contracts/api';
import { compareContracts, normalizeContract } from '@/features/contracts/format';
import type { ContractCancellationPayload, Contract, ContractPayload } from '@/features/contracts/types';
import { undoable } from '@/features/undo/undo';

/** Une liste en mémoire : les contrats d'un ménage sont peu nombreux, filtres et tri se font ici. */
export const CONTRACTS_LIST_MAX_AGE_MS = 30_000;

export const useContractsStore = defineStore('contracts', () => {
    const items = ref<Contract[]>([]);
    const loading = ref(false);
    const acting = ref(false);
    const initialized = ref(false);
    const error = ref<string | null>(null);
    let loadedAt = 0;
    let listSeq = 0;
    let actingDepth = 0;
    const recentMutations = new Map<string, ReturnType<typeof setTimeout>>();
    let unsubscribe: (() => void) | null = null;

    const hasItems = computed(() => items.value.length > 0);

    function clearError() {
        error.value = null;
    }

    function upsert(contract: Contract) {
        const next = items.value.filter((item) => item.publicId !== contract.publicId);
        next.push(contract);
        items.value = next.sort(compareContracts);
    }

    function removeLocal(publicId: string) {
        items.value = items.value.filter((item) => item.publicId !== publicId);
    }

    function findByPublicId(publicId: string | null | undefined): Contract | null {
        const id = publicId?.trim();
        if (!id) return null;
        return items.value.find((item) => item.publicId === id) ?? null;
    }

    /** Contrat lié à une charge récurrente (D10 : une charge a au plus un contrat). */
    function findForExpense(expensePublicId: string | null | undefined): Contract | null {
        const id = expensePublicId?.trim();
        if (!id) return null;
        return items.value.find((item) => item.expenses.some((e) => e.publicId === id)) ?? null;
    }

    function findForIncome(incomePublicId: string | null | undefined): Contract | null {
        const id = incomePublicId?.trim();
        if (!id) return null;
        return items.value.find((item) => item.incomes.some((i) => i.publicId === id)) ?? null;
    }

    function remember(publicId: string) {
        const previous = recentMutations.get(publicId);
        if (previous) clearTimeout(previous);
        recentMutations.set(
            publicId,
            setTimeout(() => recentMutations.delete(publicId), 2500)
        );
    }

    function consume(publicId: string): boolean {
        const timer = recentMutations.get(publicId);
        if (!timer) return false;
        clearTimeout(timer);
        recentMutations.delete(publicId);
        return true;
    }

    async function loadList(options: { force?: boolean } = {}) {
        ensureRealtimeBridge();
        if (!options.force && initialized.value && Date.now() - loadedAt < CONTRACTS_LIST_MAX_AGE_MS) return;
        const seq = ++listSeq;
        loading.value = true;
        clearError();
        try {
            const result = await contractsApi.list();
            if (seq !== listSeq) return;
            items.value = (Array.isArray(result?.items) ? result.items : []).map(normalizeContract).sort(compareContracts);
            loadedAt = Date.now();
        } catch (e: unknown) {
            if (seq === listSeq) error.value = AppError.fromUnknown(e).message;
            throw e;
        } finally {
            if (seq === listSeq) {
                loading.value = false;
                initialized.value = true;
            }
        }
    }

    async function fetchContract(publicId: string, force = false): Promise<Contract | null> {
        const id = publicId.trim();
        if (!id) return null;
        if (!force) {
            const known = findByPublicId(id);
            if (known) return known;
        }
        try {
            const contract = normalizeContract(await contractsApi.get(id));
            upsert(contract);
            return contract;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (err.status === 404) removeLocal(id);
            throw err;
        }
    }

    /** Écriture : met à jour la liste, ignore l'écho temps réel de sa propre action. */
    async function act(publicId: string | null, run: () => Promise<Contract | void>): Promise<Contract | void> {
        actingDepth += 1;
        acting.value = true;
        clearError();
        try {
            const result = await run();
            if (result) {
                const contract = normalizeContract(result);
                upsert(contract);
                remember(contract.publicId);
                return contract;
            }
            if (publicId) {
                removeLocal(publicId);
                remember(publicId);
            }
            return undefined;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (err.status === 404 && publicId) removeLocal(publicId);
            error.value = err.message;
            throw err;
        } finally {
            actingDepth = Math.max(0, actingDepth - 1);
            acting.value = actingDepth > 0;
        }
    }

    /** Reprise de l'existant : crée les contrats des charges cochées et les ajoute à la liste. */
    async function createFromExpenses(expensePublicIds: string[]): Promise<Contract[]> {
        actingDepth += 1;
        acting.value = true;
        clearError();
        try {
            const result = await contractsApi.createFromExpenses(expensePublicIds);
            const created = (Array.isArray(result?.items) ? result.items : []).map(normalizeContract);
            for (const contract of created) {
                upsert(contract);
                remember(contract.publicId);
            }
            return created;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            error.value = err.message;
            throw err;
        } finally {
            actingDepth = Math.max(0, actingDepth - 1);
            acting.value = actingDepth > 0;
        }
    }

    const createContract = (body: ContractPayload) => act(null, () => contractsApi.create(body)) as Promise<Contract>;
    const updateContract = (id: string, body: ContractPayload) => act(id, () => contractsApi.update(id, body)) as Promise<Contract>;
    const reload = () => loadList({ force: true });
    const deleteContract = (id: string) =>
        act(id, () => undoable('contractDeleted', (undoId) => contractsApi.remove(id, undoId), reload)) as Promise<void>;
    const cancelContract = (id: string, body: ContractCancellationPayload) =>
        act(id, () => contractsApi.cancel(id, body)) as Promise<Contract>;
    const uncancelContract = (id: string) => act(id, () => contractsApi.uncancel(id)) as Promise<Contract>;
    const suspendContract = (id: string) =>
        act(id, () => undoable('contractSuspended', (undoId) => contractsApi.suspend(id, undoId), reload)) as Promise<Contract>;
    const resumeContract = (id: string) =>
        act(id, () => undoable('contractResumed', (undoId) => contractsApi.resume(id, undoId), reload)) as Promise<Contract>;
    const returnToPersonal = (id: string) => act(id, () => contractsApi.returnToPersonal(id)) as Promise<Contract>;

    function onContractChanged(payload: ContractChangedPayload) {
        if (consume(payload.contractPublicId)) return;
        if (payload.change === 'contractDeleted') {
            removeLocal(payload.contractPublicId);
            return;
        }
        if (!initialized.value) return;
        void fetchContract(payload.contractPublicId, true).catch(() => undefined);
    }

    function ensureRealtimeBridge() {
        if (unsubscribe) return;
        unsubscribe = useNotificationsStore().subscribeToContractChanged(onContractChanged);
    }

    function onAuthenticatedSession() {
        ensureRealtimeBridge();
    }

    function reset() {
        listSeq += 1;
        items.value = [];
        loading.value = false;
        acting.value = false;
        actingDepth = 0;
        initialized.value = false;
        error.value = null;
        loadedAt = 0;
        for (const timer of recentMutations.values()) clearTimeout(timer);
        recentMutations.clear();
        unsubscribe?.();
        unsubscribe = null;
    }

    function toAppError(e: unknown): AppError {
        return AppError.fromUnknown(e);
    }

    return {
        items,
        loading,
        acting,
        initialized,
        error,
        hasItems,
        clearError,
        findByPublicId,
        findForExpense,
        findForIncome,
        loadList,
        fetchContract,
        createContract,
        createFromExpenses,
        updateContract,
        deleteContract,
        cancelContract,
        uncancelContract,
        suspendContract,
        resumeContract,
        returnToPersonal,
        onContractChanged,
        onAuthenticatedSession,
        reset,
        toAppError
    };
});
