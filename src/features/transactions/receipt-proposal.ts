/**
 * Ce qu'un ticket lu propose à une transaction (lot 4, phase 3) : moyen de paiement du compte, contrôle d'un
 * justificatif ajouté après coup, lignes à ventiler. Rien n'est rempli d'office.
 */
import type { ReceiptLine, ReceiptPaymentKind, ReceiptReading } from '@/features/ocr/receipt-parse';
import type { PaymentMethod } from '@/features/payment-methods/types';
import { SPLIT_MAX_PARTS, SPLIT_MIN_PARTS, SPLIT_NOTE_MAX, type SplitDraftRow } from '@/features/transactions/split';

const KIND_TYPES: Record<ReceiptPaymentKind, PaymentMethod['type'][]> = {
    carte: ['carte'],
    twint: ['twint'],
    cash: ['cash']
};

/** Le seul moyen actif du compte qui correspond au moyen lu ; aucun s'il y en a zéro ou plusieurs. */
export function receiptPaymentMethod(
    kind: ReceiptPaymentKind | null,
    methods: PaymentMethod[],
    accountPublicId: string
): PaymentMethod | null {
    if (!kind || !accountPublicId) return null;
    const matching = methods.filter((m) => m.accountPublicId === accountPublicId && m.isActive && KIND_TYPES[kind].includes(m.type));
    return matching.length === 1 ? matching[0] : null;
}

export type ReceiptMismatch = { amount: number | null; date: string | null };

/**
 * Justificatif ajouté à une transaction enregistrée : montant ou date lus qui diffèrent. `null` si tout concorde ou
 * si rien n'est lu.
 */
export function receiptMismatch(
    found: Pick<ReceiptReading, 'amount' | 'date'> | null,
    saved: { amount: number | null; operationDate: string } | null
): ReceiptMismatch | null {
    if (!found || !saved) return null;
    const amount =
        found.amount !== null && saved.amount !== null && Math.round(found.amount * 100) !== Math.round(Math.abs(saved.amount) * 100)
            ? found.amount
            : null;
    const date = found.date !== null && found.date !== saved.operationDate.slice(0, 10) ? found.date : null;
    return amount === null && date === null ? null : { amount, date };
}

/**
 * Lignes du ticket en lignes de ventilation (catégorie à choisir), si leur somme vaut le montant de la transaction et
 * que leur nombre tient dans une ventilation ; sinon aucune.
 */
export function receiptSplitRows(lines: ReceiptLine[], total: number | null): SplitDraftRow[] {
    if (total === null || lines.length < SPLIT_MIN_PARTS || lines.length > SPLIT_MAX_PARTS) return [];
    const sum = lines.reduce((acc, line) => acc + Math.round(line.amount * 100), 0);
    if (sum !== Math.round(Math.abs(total) * 100)) return [];
    return lines.map((line) => ({ categoryPublicId: '', amount: line.amount.toFixed(2), note: line.label.slice(0, SPLIT_NOTE_MAX) }));
}

/**
 * Dette partagée proposée depuis un ticket lu (lot 4, phase 3) : la part de l'autre personne, à parts égales entre
 * `people` personnes (deux par défaut), au centime ; le montant reste modifiable dans le formulaire. `null` sans montant.
 */
export function receiptSharedDebtAmount(total: number | null, people = 2): number | null {
    if (total === null || !(Math.abs(total) > 0) || people < 2) return null;
    const cents = Math.round(Math.abs(total) * 100);
    return Math.round((cents * (people - 1)) / people) / 100;
}
