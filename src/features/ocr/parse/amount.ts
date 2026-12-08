/**
 * Montants suisses : `1'234.50`, `1’234.50`, `1 234,50`, `23.50`, `23,50`, `23.-`.
 */

/** Plus grand montant proposé par défaut : au-delà, c'est plus probablement un numéro qu'un montant. */
export const MAX_AMOUNT = 100_000;

/** Un morceau de texte qui est un montant écrit à la suisse (point décimal) : couche texte d'un formulaire PDF. */
const AMOUNT_TOKEN = /^(?:\d{1,3}(?:[’']\d{3})+|\d+)(?:\.(?:\d{1,2}|-+))?$/;

/** Montant d'un morceau de texte entier (`1'234.50`, `23.-`), ou `null`. */
export function parseAmountToken(raw: string): number | null {
    if (!AMOUNT_TOKEN.test(raw)) return null;
    const value = Number(raw.replace(/[’']/g, '').replace(/\.-+$/, ''));
    return Number.isFinite(value) ? value : null;
}

/**
 * Montant dans une ligne : séparateur de milliers `'`, `’` ou espace (et `"`, `‘`, `°` que l'OCR lit parfois à la place de
 * l'apostrophe) ; décimales après `.` ou `,` ; `23.-`.
 */
const AMOUNT_IN_LINE = /(?<![\d.,'’"‘°])(\d{1,3}(?:['’"‘° ]\d{3})+|\d{1,6})(?:[.,](\d{2})|\.-)(?![\d])/g;

/** Montants d'une ligne de texte, au centime, entre 0 (exclu) et `max` (exclu). */
export function amountsInLine(line: string, max = MAX_AMOUNT): number[] {
    const values: number[] = [];
    for (const match of line.matchAll(AMOUNT_IN_LINE)) {
        const whole = Number(match[1].replace(/['’"‘° ]/g, ''));
        const value = whole + (match[2] ? Number(match[2]) / 100 : 0);
        if (value > 0 && value < max) values.push(Math.round(value * 100) / 100);
    }
    return values;
}
