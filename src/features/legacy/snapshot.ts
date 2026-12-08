/**
 * Copie datée des champs utiles d'une entité liée à un élément du dossier (roadmap 5.2). Le texte JSON est chiffré par
 * la clé du dossier comme les autres champs (AAD `legacy_item:snapshot:<itemPublicId>`) : le serveur ne le lit pas.
 * Seuls des champs structurés et utiles aux proches y entrent, jamais un secret ; une valeur du Coffre restée chiffrée
 * (illisible sur cet appareil) n'y est jamais copiée.
 */
import { VAULT_PREFIX } from '@/features/vault/types';
import { isLegacyCipher, LEGACY_PREFIX } from '@/features/legacy/cipher';

/** Longueur maximale du JSON en clair (même borne que le texte d'un élément : le chiffré tient dans 8192). */
export const LEGACY_SNAPSHOT_MAX = 2000;
export const LEGACY_SNAPSHOT_VERSION = 1;
/** Longueur maximale d'une valeur texte de la copie. */
const VALUE_MAX = 160;
/** Nombre maximal de détails. */
const DETAILS_MAX = 8;

export type LegacySnapshot = {
    v: 1;
    name: string;
    institution?: string;
    reference?: string;
    amount?: number;
    currency?: string;
    details?: Record<string, string>;
};

/** Champs d'entrée d'une copie : valeurs vides, chiffrées ou non finies ignorées. */
export type LegacySnapshotInput = {
    name: string | null | undefined;
    institution?: string | null;
    reference?: string | null;
    amount?: number | null;
    currency?: string | null;
    details?: Record<string, string | number | null | undefined>;
};

/** Texte utilisable dans une copie : ni vide, ni chiffré (Coffre ou dossier), borné. */
export function snapshotText(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    // Valeur du Coffre (`enc:v1:`) ou du dossier (`enc:d1:`) restée chiffrée : illisible ici, jamais copiée.
    if (value.startsWith(VAULT_PREFIX) || value.startsWith(LEGACY_PREFIX)) return undefined;
    const trimmed = value.replace(/\s+/g, ' ').trim();
    if (!trimmed) return undefined;
    return trimmed.length > VALUE_MAX ? trimmed.slice(0, VALUE_MAX) : trimmed;
}

function snapshotNumber(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 100) / 100 : undefined;
}

/**
 * Copie normalisée, ou `null` sans nom lisible.
 * @param input Champs de l'entité (déjà déchiffrés par son module).
 */
export function buildLegacySnapshot(input: LegacySnapshotInput): LegacySnapshot | null {
    const name = snapshotText(input.name);
    if (!name) return null;
    const snapshot: LegacySnapshot = { v: LEGACY_SNAPSHOT_VERSION, name };
    const institution = snapshotText(input.institution);
    if (institution) snapshot.institution = institution;
    const reference = snapshotText(input.reference);
    if (reference) snapshot.reference = reference;
    const amount = snapshotNumber(input.amount);
    if (amount != null) {
        snapshot.amount = amount;
        const currency = snapshotText(input.currency);
        if (currency) snapshot.currency = currency.toUpperCase();
    }
    const details: Record<string, string> = {};
    for (const [key, raw] of Object.entries(input.details ?? {})) {
        if (Object.keys(details).length >= DETAILS_MAX) break;
        const value = typeof raw === 'number' ? (snapshotNumber(raw) ?? null)?.toString() : snapshotText(raw);
        if (value) details[key] = value;
    }
    if (Object.keys(details).length) snapshot.details = details;
    return snapshot;
}

/** JSON de la copie, sous `LEGACY_SNAPSHOT_MAX` : les détails, puis la référence, sautent si nécessaire. */
export function serializeLegacySnapshot(snapshot: LegacySnapshot): string {
    let text = JSON.stringify(snapshot);
    if (text.length <= LEGACY_SNAPSHOT_MAX) return text;
    const { details: _details, ...rest } = snapshot;
    text = JSON.stringify(rest);
    if (text.length <= LEGACY_SNAPSHOT_MAX) return text;
    const { reference: _reference, ...minimal } = rest;
    return JSON.stringify(minimal);
}

/** Copie lue d'un texte déchiffré ; `null` si absente, illisible (`enc:d1:`) ou mal formée. */
export function parseLegacySnapshot(text: string | null | undefined): LegacySnapshot | null {
    if (!text || isLegacyCipher(text)) return null;
    try {
        const value = JSON.parse(text) as Partial<LegacySnapshot> | null;
        if (!value || typeof value !== 'object' || value.v !== LEGACY_SNAPSHOT_VERSION || typeof value.name !== 'string') return null;
        const details =
            value.details && typeof value.details === 'object'
                ? Object.fromEntries(Object.entries(value.details).filter(([, entry]) => typeof entry === 'string'))
                : undefined;
        return {
            v: LEGACY_SNAPSHOT_VERSION,
            name: value.name,
            ...(typeof value.institution === 'string' ? { institution: value.institution } : {}),
            ...(typeof value.reference === 'string' ? { reference: value.reference } : {}),
            ...(typeof value.amount === 'number' && Number.isFinite(value.amount) ? { amount: value.amount } : {}),
            ...(typeof value.currency === 'string' ? { currency: value.currency } : {}),
            ...(details && Object.keys(details).length ? { details: details as Record<string, string> } : {})
        };
    } catch {
        return null;
    }
}
