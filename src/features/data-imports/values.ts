/** Texte d'une cellule → valeur de référence du champ (voir `FieldValue`). */
import { matchKey } from '@/features/data-imports/definitions/world';
import type { Choice, DataField, FieldValue, Message } from '@/features/data-imports/types';
import { centsToNumber, decToCents, parseAmount, parseDateText, toIsoDate } from '@/features/imports/reading/values';
import { normalizeIban } from '@/features/accounts/format';

export interface ValueFormat {
    /** Format .NET des dates du fichier (`dd.MM.yyyy`) ; `null` : reconnu tout seul. */
    dateFormat: string | null;
    decimalSeparator: '.' | ',' | null;
    /** Cellules d'un classeur : un nombre y est déjà écrit avec un point décimal. */
    excel: boolean;
}

export type ReadValue =
    /** `ignored` : la cellule est illisible mais ne bloque pas la ligne, le champ reste vide. */
    { ok: true; value: FieldValue; ignored?: Message } | { ok: false; message: Message };

const PLAIN_NUMBER = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i;
/** Une valeur entre guillemets peut contenir un séparateur : « "Frais, divers", Loyer ». */
const LIST_PART = /\s*"([^"]*)"\s*|[^;,|\r\n]+/g;

const lookups = new WeakMap<readonly Choice[], ReadonlyMap<string, string>>();

function lookupOf(choices: readonly Choice[]): ReadonlyMap<string, string> {
    let lookup = lookups.get(choices);
    if (!lookup) {
        const built = new Map<string, string>();
        const add = (text: string, value: string) => {
            const key = matchKey(text);
            if (!built.has(key)) built.set(key, value);
        };
        // Les libellés de l'app passent avant les autres écritures.
        for (const choice of choices) for (const text of [...choice.labels, choice.value]) add(text, choice.value);
        for (const choice of choices) for (const text of choice.also ?? []) add(text, choice.value);
        lookups.set(choices, built);
        lookup = built;
    }
    return lookup;
}

export function readChoice(choices: readonly Choice[], text: string): string | null {
    return lookupOf(choices).get(matchKey(text)) ?? null;
}

/** Valeurs d'une cellule qui en porte plusieurs. */
export function splitList(text: string): string[] {
    return [...new Set([...text.matchAll(LIST_PART)].map(([part, quoted]) => (quoted ?? part).trim()).filter(Boolean))];
}

/** L'inverse de `splitList`. */
export function joinList(values: readonly string[]): string {
    return values
        .filter(Boolean)
        .map((value) => (/[;,|\r\n]/.test(value) ? `"${value.replace(/"/g, '')}"` : value))
        .join(', ');
}

function readNumber(text: string, format: ValueFormat, cents: boolean): number | null {
    const raw = text.replace(/%\s*$/, '').trim();
    if (format.excel && PLAIN_NUMBER.test(raw)) {
        const value = Number(raw);
        return cents ? Math.round(value * 100) / 100 : value;
    }
    const parsed = parseAmount(raw, format.decimalSeparator);
    if (!parsed) return null;
    return cents ? centsToNumber(decToCents(parsed)) : Number(parsed.units) / 10 ** parsed.scale;
}

function readDate(text: string, format: ValueFormat): string | null {
    const date = parseDateText(text, format.dateFormat) ?? (format.excel ? parseDateText(text, null) : null);
    return date ? toIsoDate(date) : null;
}

/** `08/27`, `08.2027`, `2027-08` : dernier jour du mois. */
function readExpiry(text: string, format: ValueFormat): string | null {
    const monthFirst = /^(\d{1,2})\s*[/.-]\s*(\d{2}|\d{4})$/.exec(text);
    const yearFirst = /^(\d{4})\s*[/.-]\s*(\d{1,2})$/.exec(text);
    if (!monthFirst && !yearFirst) return readDate(text, format);
    const month = Number(monthFirst ? monthFirst[1] : yearFirst?.[2]);
    const written = Number(monthFirst ? monthFirst[2] : yearFirst?.[1]);
    const year = written < 100 ? 2000 + written : written;
    if (month < 1 || month > 12) return null;
    return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

function readColor(text: string): string | null {
    const color = text.startsWith('#') ? text : `#${text}`;
    return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color : null;
}

function invalid(key: string, value: string): ReadValue {
    return { ok: false, message: { key: `dataImport.issues.${key}`, params: { value: value.slice(0, 60) } } };
}

/**
 * @param raw Texte de la cellule, non vide. Un lien (`link`, `links`) reste un nom : le plan le relie à son élément.
 * @param aliases Correspondances choisies par l'utilisateur pour ce champ, par `matchKey` ; `''` : laisser vide.
 */
export function readValue(
    field: DataField<never>,
    raw: string,
    format: ValueFormat,
    aliases: Readonly<Partial<Record<string, string>>> = {}
): ReadValue {
    const text = raw.trim();
    switch (field.kind) {
        case 'amount': {
            const value = readNumber(text, format, true);
            return value === null ? invalid('amountInvalid', text) : { ok: true, value: String(field.unsigned ? Math.abs(value) : value) };
        }
        case 'number': {
            const value = readNumber(text, format, false);
            return value === null ? invalid('numberInvalid', text) : { ok: true, value: String(value) };
        }
        case 'date': {
            const value = readDate(text, format);
            return value === null ? invalid('dateInvalid', text) : { ok: true, value };
        }
        case 'expiry': {
            const value = readExpiry(text, format);
            return value === null ? invalid('dateInvalid', text) : { ok: true, value };
        }
        case 'boolean':
        case 'choice': {
            const value = aliases[matchKey(text)] ?? readChoice(field.choices ?? [], text);
            return value === null ? invalid('choiceUnknown', text) : { ok: true, value };
        }
        case 'choices': {
            const parts = splitList(text);
            const values = parts.map((part) => aliases[matchKey(part)] ?? readChoice(field.choices ?? [], part));
            const unknown = values.indexOf(null);
            if (unknown >= 0) return invalid('choiceUnknown', parts[unknown]);
            return { ok: true, value: [...new Set(values.filter((value): value is string => !!value))] };
        }
        case 'color': {
            const value = readColor(text);
            // Une couleur n'est qu'un repère : elle ne bloque pas la ligne.
            return value === null
                ? { ok: true, value: '', ignored: { key: 'dataImport.issues.colorIgnored', params: { value: text.slice(0, 60) } } }
                : { ok: true, value };
        }
        case 'iban':
            return { ok: true, value: normalizeIban(text) };
        case 'lastFour': {
            const digits = text.replace(/\D/g, '');
            return digits ? { ok: true, value: digits.slice(-4).padStart(4, '0') } : invalid('lastFourInvalid', text);
        }
        case 'links':
            return { ok: true, value: splitList(text) };
        default:
            return { ok: true, value: text };
    }
}
