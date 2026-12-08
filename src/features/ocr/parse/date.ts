/** Dates : `JJ.MM.AAAA`, `JJ.MM.AA`, `JJ/MM/AAAA`, `JJ-MM-AAAA`, `AAAA-MM-JJ`. Toujours rendues en `AAAA-MM-JJ`. */

/** Date `AAAA-MM-JJ` si elle existe au calendrier, sinon `null`. */
export function isoDate(year: number, month: number, day: number): string | null {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Toutes les dates valides du texte, dans l'ordre : d'abord le format ISO, puis le format suisse. */
export function datesIn(text: string): string[] {
    const found: string[] = [];
    for (const match of text.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) {
        const value = isoDate(Number(match[1]), Number(match[2]), Number(match[3]));
        if (value) found.push(value);
    }
    for (const match of text.matchAll(/(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?!\d)/g)) {
        const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
        const value = isoDate(year, Number(match[2]), Number(match[1]));
        if (value) found.push(value);
    }
    return found;
}

/** Date `AAAA-MM-JJ` décalée de `days` jours. */
export function addDays(iso: string, days: number): string {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
