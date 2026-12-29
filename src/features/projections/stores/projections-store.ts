import { ref } from 'vue';
import { defineStore } from 'pinia';
import { getErrorMessage } from '@/utils/errors/app-error';
import { projectionsApi } from '@/features/projections/api';
import { lineToPayload } from '@/features/projections/format';
import { projectionPlanRequirementFrom, type ProjectionPlanRequirement } from '@/features/projections/plan';
import type {
    CreateProjectionPayload,
    ImportProjectionLinesPayload,
    ProjectionDetail,
    ProjectionLine,
    ProjectionSummary,
    SaveProjectionLinePayload,
    UpdateProjectionPayload
} from '@/features/projections/types';
import { undoable } from '@/features/undo/undo';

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
    /** Dernière création ou duplication refusée faute d'offre (403 `PLAN_REQUIRED`, D10) : la page propose l'offre. */
    const planRequired = ref<ProjectionPlanRequirement | null>(null);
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

    /** Déconnexion : plus rien des projections de la personne précédente. */
    function reset() {
        clearDetail();
        listSeq++;
        items.value = [];
        loading.value = false;
        initialized.value = false;
        error.value = null;
        planRequired.value = null;
    }

    async function act<T>(action: () => Promise<T>): Promise<T> {
        acting.value = true;
        try {
            return await action();
        } finally {
            acting.value = false;
        }
    }

    /** Création ou duplication : seules actions soumises à l'offre. */
    async function guarded<T>(action: () => Promise<T>): Promise<T> {
        planRequired.value = null;
        try {
            return await act(action);
        } catch (e: unknown) {
            planRequired.value = projectionPlanRequirementFrom(e);
            throw e;
        }
    }

    function show(next: ProjectionDetail): ProjectionDetail {
        detailSeq++;
        detail.value = next;
        return next;
    }

    function create(body: CreateProjectionPayload) {
        return guarded(async () => show(await projectionsApi.create(body)));
    }

    function update(publicId: string, body: UpdateProjectionPayload) {
        return act(async () => show(await projectionsApi.update(publicId, body)));
    }

    /** Duplication : la copie s'ouvre (sa fiche devient la fiche courante) ; la liste est rechargée au retour. */
    function duplicate(publicId: string) {
        return guarded(async () => show(await projectionsApi.duplicate(publicId)));
    }

    function captureStartBalance(publicId: string, accountPublicIds: string[]) {
        return act(async () => show(await projectionsApi.captureStartBalance(publicId, accountPublicIds)));
    }

    function remove(publicId: string) {
        return act(async () => {
            await undoable('projectionDeleted', (undoId) => projectionsApi.remove(publicId, undoId), loadList);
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

    function importLines(publicId: string, body: ImportProjectionLinesPayload) {
        return act(async () => show(await projectionsApi.importLines(publicId, body)));
    }

    /** Active ou désactive une ligne : les autres champs sont renvoyés tels quels. */
    function toggleLine(publicId: string, line: ProjectionLine) {
        return updateLine(publicId, line.publicId, { ...lineToPayload(line), isEnabled: !line.isEnabled });
    }

    /** Copie d'une ligne (ajoutée en fin de liste, origine « saisie »), sous le libellé donné. */
    function duplicateLine(publicId: string, line: ProjectionLine, label: string) {
        return addLine(publicId, { ...lineToPayload(line), label });
    }

    /** Suppression d'une ligne : l'API répond 204, la fiche est relue. */
    function removeLine(publicId: string, linePublicId: string) {
        return act(async () => {
            await undoable(
                'projectionLineDeleted',
                (undoId) => projectionsApi.removeLine(publicId, linePublicId, undoId),
                () => (detail.value?.publicId === publicId ? loadDetail(publicId) : undefined)
            );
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
        planRequired,
        loadList,
        loadDetail,
        clearDetail,
        create,
        update,
        duplicate,
        captureStartBalance,
        remove,
        addLine,
        updateLine,
        importLines,
        toggleLine,
        duplicateLine,
        removeLine,
        reset
    };
});
