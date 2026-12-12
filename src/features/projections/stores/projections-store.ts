import { ref } from 'vue';
import { defineStore } from 'pinia';
import { getErrorMessage } from '@/utils/errors/app-error';
import { projectionsApi } from '@/features/projections/api';
import type {
    CreateProjectionPayload,
    ProjectionDetail,
    ProjectionSummary,
    SaveProjectionLinePayload,
    UpdateProjectionPayload
} from '@/features/projections/types';

/**
 * Projections : la liste (cartes, au plus 50) et la fiche ouverte. Chaque écriture renvoie la fiche recalculée par
 * l'API ; la liste est rechargée au retour sur la page.
 */
export const useProjectionsStore = defineStore('projections', () => {
    const items = ref<ProjectionSummary[]>([]);
    const loading = ref(false);
    const initialized = ref(false);
    const error = ref<string | null>(null);
    const detail = ref<ProjectionDetail | null>(null);
    const detailLoading = ref(false);
    const acting = ref(false);
    let listSeq = 0;
    let detailSeq = 0;

    async function loadList() {
        const seq = ++listSeq;
        loading.value = true;
        error.value = null;
        try {
            const list = await projectionsApi.list();
            if (seq !== listSeq) return;
            items.value = list.items;
            initialized.value = true;
        } catch (e: unknown) {
            if (seq === listSeq) error.value = getErrorMessage(e);
        } finally {
            if (seq === listSeq) loading.value = false;
        }
    }

    /** Charge la fiche ; renvoie `null` si elle n'existe pas (ou plus) pour ce compte. */
    async function loadDetail(publicId: string): Promise<ProjectionDetail | null> {
        const seq = ++detailSeq;
        detailLoading.value = true;
        if (detail.value?.publicId !== publicId) detail.value = null;
        try {
            const next = await projectionsApi.get(publicId);
            if (seq === detailSeq) detail.value = next;
            return next;
        } finally {
            if (seq === detailSeq) detailLoading.value = false;
        }
    }

    function clearDetail() {
        detailSeq++;
        detail.value = null;
        detailLoading.value = false;
    }

    async function act<T>(action: () => Promise<T>): Promise<T> {
        acting.value = true;
        try {
            return await action();
        } finally {
            acting.value = false;
        }
    }

    function show(next: ProjectionDetail): ProjectionDetail {
        detailSeq++;
        detail.value = next;
        return next;
    }

    function create(body: CreateProjectionPayload) {
        return act(async () => show(await projectionsApi.create(body)));
    }

    function update(publicId: string, body: UpdateProjectionPayload) {
        return act(async () => show(await projectionsApi.update(publicId, body)));
    }

    function remove(publicId: string) {
        return act(async () => {
            await projectionsApi.remove(publicId);
            items.value = items.value.filter((item) => item.publicId !== publicId);
            if (detail.value?.publicId === publicId) clearDetail();
        });
    }

    function addLine(publicId: string, body: SaveProjectionLinePayload) {
        return act(async () => show(await projectionsApi.addLine(publicId, body)));
    }

    function updateLine(publicId: string, linePublicId: string, body: SaveProjectionLinePayload) {
        return act(async () => show(await projectionsApi.updateLine(publicId, linePublicId, body)));
    }

    /** Suppression d'une ligne : l'API répond 204, la fiche est relue. */
    function removeLine(publicId: string, linePublicId: string) {
        return act(async () => {
            await projectionsApi.removeLine(publicId, linePublicId);
            return show(await projectionsApi.get(publicId));
        });
    }

    return {
        items,
        loading,
        initialized,
        error,
        detail,
        detailLoading,
        acting,
        loadList,
        loadDetail,
        clearDetail,
        create,
        update,
        remove,
        addLine,
        updateLine,
        removeLine
    };
});
