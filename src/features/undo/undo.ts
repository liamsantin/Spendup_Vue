import { readonly, ref, shallowRef } from 'vue';
import { i18n } from '@/plugins/i18n';
import { undoApi } from '@/features/undo/api';
import { userMessageDuration } from '@/features/user-settings/display-preferences';
import { generatePublicId } from '@/features/vault/public-id';
import { getErrorMessage } from '@/utils/errors/app-error';

/** Temps laissé pour annuler, à 100 % du réglage « durée des messages ». */
export const UNDO_MS = 8000;

/** Ce qui vient d'être fait : textes de `undo.done.*`. */
export type UndoDone =
    | 'transactionDeleted'
    | 'splitRemoved'
    | 'rulesApplied'
    | 'ruleDeleted'
    | 'tierDeleted'
    | 'aliasDeleted'
    | 'categoryDeleted'
    | 'tagDeleted'
    | 'budgetDeleted'
    | 'budgetPaused'
    | 'budgetResumed'
    | 'goalDeleted'
    | 'paymentMethodDeleted'
    | 'recurringDeleted'
    | 'contractDeleted'
    | 'contractSuspended'
    | 'contractResumed'
    | 'assetDeleted'
    | 'liabilityDeleted'
    | 'loanDeleted'
    | 'projectionDeleted'
    | 'projectionLineDeleted'
    | 'accountArchived'
    | 'accountRestored';

export type UndoBarState = {
    text: string;
    /** Remet l'état d'avant ; absent quand le bandeau dit seulement ce qu'a donné l'annulation. */
    undo?: () => unknown;
    failed?: boolean;
};

const bar = shallowRef<UndoBarState | null>(null);
const undoing = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

export function closeUndo() {
    clearTimeout(timer);
    bar.value = null;
}

/** Souris ou clavier sur le bandeau : il attend. */
function hold() {
    clearTimeout(timer);
}

function release() {
    clearTimeout(timer);
    if (bar.value && !undoing.value) timer = setTimeout(closeUndo, userMessageDuration(UNDO_MS));
}

/** Affiche le bandeau ; il remplace le précédent. */
export function showUndo(next: UndoBarState) {
    bar.value = next;
    release();
}

async function runUndo() {
    const undo = bar.value?.undo;
    if (!undo || undoing.value) return;
    undoing.value = true;
    hold();
    let result: UndoBarState;
    try {
        await undo();
        result = { text: i18n.global.t('undo.undone') };
    } catch (e: unknown) {
        result = { text: getErrorMessage(e), failed: true };
    }
    undoing.value = false;
    showUndo(result);
}

/**
 * Action que l'on peut annuler : son identifiant part avec la requête (`X-Undo-Id`), puis le bandeau s'affiche.
 * `refresh` recharge ce que l'écran montre une fois l'état d'avant remis.
 */
export async function undoable<T>(done: UndoDone, send: (undoId: string) => Promise<T>, refresh: () => unknown): Promise<T> {
    const id = generatePublicId();
    const result = await send(id);
    showUndo({
        text: i18n.global.t(`undo.done.${done}`),
        undo: async () => {
            await undoApi.undo(id);
            await refresh();
        }
    });
    return result;
}

export function useUndoBar() {
    return { bar: readonly(bar), undoing: readonly(undoing), runUndo, hold, release };
}
