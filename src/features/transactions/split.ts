/**
 * Ventilation d'une dépense sur plusieurs catégories (lot 3b) : contrat API et logique du formulaire, sans Vue.
 * Voir `docs/features/transactions/contract.md`.
 */

export const SPLIT_MIN_PARTS = 2;
export const SPLIT_MAX_PARTS = 10;
export const SPLIT_NOTE_MAX = 100;

/** Une part, telle que la voit le lecteur. */
export type TransactionSplitPart = {
    categoryPublicId: string;
    amount: number;
    note: string | null;
};

export type SetTransactionSplitPayload = {
    parts: { categoryPublicId: string; amount: number; note: string | null }[];
};

/** Réponse d'un geste : la ventilation et la catégorie de la transaction (la plus grosse part). */
export type TransactionSplitResult = {
    publicId: string;
    categoryPublicId: string | null;
    splits: TransactionSplitPart[];
};

/** Ligne du formulaire : montant saisi tel quel. */
export type SplitDraftRow = {
    categoryPublicId: string;
    amount: string;
    note: string;
};

export type SplitDraftError = 'tooFew' | 'tooMany' | 'category' | 'amount' | 'note' | 'sum';

export type SplitDraftResult = { ok: true; payload: SetTransactionSplitPayload } | { ok: false; code: SplitDraftError; row?: number };

/** Montant saisi : virgule ou point décimal, apostrophes et espaces de milliers acceptés. `null` si illisible. */
export function parseSplitAmount(raw: string): number | null {
    const text = raw.replace(/['’\s]/g, '').replace(',', '.');
    if (!/^\d+(\.\d{0,2})?$/.test(text)) return null;
    return Math.round(Number(text) * 100) / 100;
}

function cents(value: number): number {
    return Math.round(value * 100);
}

/** Reste à répartir (montant moins les parts lisibles), au centime. */
export function splitRemaining(total: number, rows: SplitDraftRow[]): number {
    const used = rows.reduce((sum, row) => sum + cents(parseSplitAmount(row.amount) ?? 0), 0);
    return (cents(Math.abs(total)) - used) / 100;
}

/** Lignes de départ : la ventilation existante, sinon la catégorie actuelle et une ligne vide. */
export function draftRows(splits: TransactionSplitPart[] | undefined, categoryPublicId: string | null): SplitDraftRow[] {
    if (splits?.length) {
        return splits.map((part) => ({ categoryPublicId: part.categoryPublicId, amount: part.amount.toFixed(2), note: part.note ?? '' }));
    }
    return [
        { categoryPublicId: categoryPublicId ?? '', amount: '', note: '' },
        { categoryPublicId: '', amount: '', note: '' }
    ];
}

/** Valide les lignes ; la première erreur l'emporte. */
export function buildSplitPayload(total: number, rows: SplitDraftRow[]): SplitDraftResult {
    if (rows.length < SPLIT_MIN_PARTS) return { ok: false, code: 'tooFew' };
    if (rows.length > SPLIT_MAX_PARTS) return { ok: false, code: 'tooMany' };
    const parts: SetTransactionSplitPayload['parts'] = [];
    for (const [index, row] of rows.entries()) {
        if (!row.categoryPublicId) return { ok: false, code: 'category', row: index };
        const amount = parseSplitAmount(row.amount);
        if (amount === null || amount <= 0) return { ok: false, code: 'amount', row: index };
        const note = row.note.trim();
        if (note.length > SPLIT_NOTE_MAX) return { ok: false, code: 'note', row: index };
        parts.push({ categoryPublicId: row.categoryPublicId, amount, note: note || null });
    }
    if (splitRemaining(total, rows) !== 0) return { ok: false, code: 'sum' };
    return { ok: true, payload: { parts } };
}
