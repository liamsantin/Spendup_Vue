/** Règles de texte partagées par les lecteurs de documents (libellés en français, allemand, italien et anglais). */
import { amountsInLine } from '../parse/amount';
import { datesIn } from '../parse/date';

/** Texte comparé sans accents, en minuscules. */
export function normalizeText(text: string): string {
    return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Apostrophes typographiques ramenées à `'` (« l’hypothèque » → « l'hypothèque ») : les libellés sont écrits avec `'`. */
export function plainApostrophes(lines: readonly string[]): string[] {
    return lines.map((line) => line.replace(/[’‘`´]/g, "'"));
}

/** Index de la première ligne qui contient un des libellés (texte normalisé), ou -1. */
export function findLabelLine(lines: string[], labels: readonly string[]): number {
    return lines.findIndex((line) => {
        const text = normalizeText(line);
        return labels.some((label) => text.includes(label));
    });
}

/** Date sur la ligne du libellé, sinon sur la suivante. */
export function dateAfterLabel(lines: string[], labels: readonly string[]): string | null {
    const index = findLabelLine(lines, labels);
    if (index < 0) return null;
    return datesIn(lines[index])[0] ?? datesIn(lines[index + 1] ?? '')[0] ?? null;
}

/**
 * Dernier montant de la ligne du libellé (colonne de droite), sinon de la suivante.
 * @param max Plafond exclu (`MAX_AMOUNT` par défaut ; plus haut pour un avoir de prévoyance).
 */
export function amountAfterLabel(lines: string[], labels: readonly string[], max?: number): number | null {
    const index = findLabelLine(lines, labels);
    if (index < 0) return null;
    const amounts = amountsInLine(lines[index], max);
    if (amounts.length) return amounts[amounts.length - 1];
    const next = amountsInLine(lines[index + 1] ?? '', max);
    return next.length ? next[next.length - 1] : null;
}

/** Texte qui suit le libellé sur sa ligne (après `:` éventuel), ou `null`. */
export function valueAfterLabel(lines: string[], labels: readonly string[]): string | null {
    const index = findLabelLine(lines, labels);
    if (index < 0) return null;
    const line = lines[index];
    const text = normalizeText(line);
    const label = labels.find((candidate) => text.includes(candidate))!;
    const rest = line
        .slice(text.indexOf(label) + label.length)
        .replace(/^[\s:.\-–]+/, '')
        .trim();
    return rest || null;
}
