/** Imports de données déjà faits, et modèles enregistrés. */
import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import {
    dataImportsApi,
    dataTemplatesApi,
    type DataImport,
    type DataImportTemplate,
    type RevertDataImportResult
} from '@/features/data-imports/api';
import { refreshLists } from '@/features/data-imports/refresh';
import { AppError } from '@/utils/errors/app-error';

export const useDataImportsStore = defineStore('dataImports', () => {
    const items = ref<DataImport[]>([]);
    const totalCount = ref(0);
    const page = ref(1);
    const loading = ref(false);
    const loaded = ref(false);
    const acting = ref(false);
    const templates = ref<DataImportTemplate[]>([]);
    const templatesLoaded = ref(false);

    const hasMore = computed(() => items.value.length < totalCount.value);
    let requestSeq = 0;

    async function loadPage(target: number): Promise<void> {
        const request = ++requestSeq;
        loading.value = true;
        try {
            const result = await dataImportsApi.list(target);
            if (request !== requestSeq) return;
            const known = target === 1 ? [] : items.value;
            const added = result.items.filter((item) => !known.some(({ publicId }) => publicId === item.publicId));
            items.value = [...known, ...added];
            totalCount.value = result.totalCount;
            page.value = target;
            loaded.value = true;
        } finally {
            if (request === requestSeq) loading.value = false;
        }
    }

    const load = () => loadPage(1);
    const loadMore = () => (loading.value || !hasMore.value ? Promise.resolve() : loadPage(page.value + 1));

    async function act<Result>(action: () => Promise<Result>): Promise<Result> {
        acting.value = true;
        try {
            return await action();
        } finally {
            acting.value = false;
        }
    }

    function forget(publicId: string) {
        if (!items.value.some((item) => item.publicId === publicId)) return;
        items.value = items.value.filter((item) => item.publicId !== publicId);
        totalCount.value -= 1;
    }

    /** Annule un import : ce qu'il a créé disparaît, ce qu'il a modifié revient, sauf ce qui a servi ou changé depuis. */
    function revert(publicId: string, unlockPeriod = false): Promise<RevertDataImportResult> {
        return act(async () => {
            const result = await dataImportsApi.revert(publicId, unlockPeriod);
            items.value = items.value.map((item) => (item.publicId === publicId ? result.import : item));
            refreshLists([...result.removed.map((item) => ({ ...item, deleted: true })), ...result.restored], {
                accountsWithTransactions: result.import.statements.map((statement) => statement.accountPublicId)
            });
            return result;
        });
    }

    function remove(publicId: string): Promise<void> {
        return act(async () => {
            try {
                await dataImportsApi.remove(publicId);
            } catch (error: unknown) {
                // Déjà retiré ailleurs : le but est atteint.
                if (AppError.fromUnknown(error).status !== 404) throw error;
            }
            forget(publicId);
        });
    }

    async function loadTemplates(): Promise<void> {
        templates.value = (await dataTemplatesApi.list()).items;
        templatesLoaded.value = true;
    }

    function updateTemplate(template: DataImportTemplate, patch: Partial<Pick<DataImportTemplate, 'name' | 'isActive'>>): Promise<void> {
        return act(async () => {
            const { publicId, name, isActive, dataMapping } = template;
            const updated = await dataTemplatesApi.update(publicId, { name, isActive, dataMapping, ...patch });
            templates.value = templates.value.map((item) => (item.publicId === publicId ? updated : item));
        });
    }

    function removeTemplate(publicId: string): Promise<void> {
        return act(async () => {
            await dataTemplatesApi.remove(publicId);
            templates.value = templates.value.filter((item) => item.publicId !== publicId);
        });
    }

    function reset() {
        requestSeq += 1;
        items.value = [];
        totalCount.value = 0;
        page.value = 1;
        loading.value = false;
        loaded.value = false;
        acting.value = false;
        templates.value = [];
        templatesLoaded.value = false;
    }

    watch(() => useAuthStore().user?.userPublicId, reset);

    return {
        items,
        totalCount,
        hasMore,
        loading,
        loaded,
        acting,
        templates,
        templatesLoaded,
        load,
        loadMore,
        revert,
        remove,
        loadTemplates,
        updateTemplate,
        removeTemplate,
        reset
    };
});
