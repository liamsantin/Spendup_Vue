import { demoDb, refreshBudgets, refreshGoals } from '@/features/demo/db';
import { AppError } from '@/utils/errors/app-error';

/** Annulation dans la démo (`X-Undo-Id`, `POST /api/undo/{id}`) : mêmes limites que l'API. */
const MAX_KEPT = 5;
const KEPT_MS = 5 * 60_000;

type Row = Record<string, unknown>;
type Kept = { id: string; at: number; before: Row; after: Row };

let kept: Kept[] = [];

/** Copie des données de la démo, sans les contenus de fichiers : aucune action annulable n'y touche. */
export function demoSnapshot(): Row {
    return JSON.parse(JSON.stringify({ ...demoDb(), fileBlobs: undefined, importFiles: undefined }));
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isObject = (value: unknown): value is Row => !!value && typeof value === 'object' && !Array.isArray(value);
const keyOf = (row: Row) => row.publicId ?? row.id;
const isRows = (value: unknown): value is Row[] => Array.isArray(value) && value.every((row) => isObject(row) && keyOf(row) != null);

function conflict(): never {
    throw new AppError('Un élément a changé depuis : l’annulation n’est plus possible.', 409, 'UNDO_CONFLICT');
}

/** Remet `before` partout où l'action a changé quelque chose ; une valeur changée depuis est un conflit. */
function revert(current: unknown, before: unknown, after: unknown): unknown {
    if (same(before, after)) return current;
    if (isRows(current) && isRows(before) && isRows(after)) return revertRows(current, before, after);
    if (isObject(current) && isObject(before) && isObject(after)) {
        const next = { ...current };
        for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
            const value = revert(current[key], before[key], after[key]);
            if (value === undefined) delete next[key];
            else next[key] = value;
        }
        return next;
    }
    return same(current, after) ? before : conflict();
}

function revertRows(current: Row[], before: Row[], after: Row[]): Row[] {
    const rows = [...current];
    const indexIn = (list: Row[], row: Row) => list.findIndex((other) => keyOf(other) === keyOf(row));
    for (const row of after) {
        const previous = before[indexIn(before, row)];
        const at = indexIn(rows, row);
        if (previous && same(previous, row)) continue;
        if (at === -1) conflict();
        if (previous) rows[at] = revert(rows[at], previous, row) as Row;
        else if (same(rows[at], row)) rows.splice(at, 1);
        else conflict();
    }
    before.forEach((row, i) => {
        if (indexIn(after, row) !== -1) return;
        if (indexIn(rows, row) !== -1) conflict();
        // à sa place : juste après la ligne qui la précédait
        rows.splice(i ? indexIn(rows, before[i - 1]) + 1 : 0, 0, row);
    });
    return rows;
}

/** Exécute une action en gardant de quoi l'annuler ; une action en échec n'est pas gardée. */
export function withDemoUndo<T>(id: string, run: () => T): T {
    const before = demoSnapshot();
    const result = run();
    kept = [{ id, at: Date.now(), before, after: demoSnapshot() }, ...kept].slice(0, MAX_KEPT);
    return result;
}

export function undoDemoAction(id: string): void {
    const action = kept.find((item) => item.id === id && Date.now() - item.at < KEPT_MS);
    if (!action) throw new AppError('Cette action ne peut plus être annulée.', 404, 'UNDO_EXPIRED');
    const db = demoDb() as unknown as Row;
    Object.assign(db, revert(db, action.before, action.after));
    refreshBudgets(demoDb());
    refreshGoals(demoDb());
    kept = kept.filter((item) => item !== action);
}
