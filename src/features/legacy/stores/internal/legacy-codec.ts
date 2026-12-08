import { isLegacyCipher } from '@/features/legacy/cipher';
import { openField, sealField } from '@/features/legacy/crypto';
import type { LegacyDossier, LegacyItem } from '@/features/legacy/types';
import { LEGACY_DOSSIER_TABLE, LEGACY_INTRO_COLUMN, LEGACY_ITEM_TABLE, LEGACY_SNAPSHOT_COLUMN } from '@/features/legacy/types';
import { AppError } from '@/utils/errors/app-error';

/**
 * Passage clair ↔ chiffré des textes du dossier. Réel : clé du dossier (`enc:d1:`). Démo : identité (données d'exemple
 * en clair, ni réseau ni écriture sur l'appareil).
 */
export type LegacyCodec = {
    /** Chiffre une valeur ; `null` ou vide → `null` ; une valeur déjà chiffrée passe telle quelle. */
    seal(table: string, column: string, publicId: string, plaintext: string | null): Promise<string | null>;
    /** Déchiffre une valeur ; illisible → la valeur chiffrée est rendue telle quelle (l'écran affiche le cadenas). */
    open(table: string, column: string, publicId: string, value: string | null): Promise<string | null>;
};

export const LEGACY_KEY_MISSING_CODE = 'LEGACY_KEY_MISSING';

export const identityCodec: LegacyCodec = {
    async seal(_table, _column, _publicId, plaintext) {
        return plaintext == null || plaintext === '' ? null : plaintext;
    },
    async open(_table, _column, _publicId, value) {
        return value;
    }
};

/**
 * Codec de la clé du dossier. Sans clé (emballage illisible), la lecture rend les valeurs chiffrées et l'écriture
 * d'un texte en clair est refusée : rien ne part en clair.
 */
export function dossierKeyCodec(dk: CryptoKey | null): LegacyCodec {
    return {
        async seal(table, column, publicId, plaintext) {
            if (plaintext == null || plaintext === '') return null;
            if (isLegacyCipher(plaintext)) return plaintext;
            if (!dk) throw new AppError('La clé du dossier est illisible sur cet appareil.', 0, LEGACY_KEY_MISSING_CODE);
            return sealField(dk, table, column, publicId, plaintext);
        },
        async open(table, column, publicId, value) {
            if (!isLegacyCipher(value) || !dk) return value;
            const result = await openField(dk, table, column, publicId, value);
            return result.ok ? result.value : value;
        }
    };
}

/** Élément tel que renvoyé par l'API → textes lisibles. */
export async function openItem(codec: LegacyCodec, item: LegacyItem): Promise<LegacyItem> {
    const [title, body, location, snapshot] = await Promise.all([
        codec.open(LEGACY_ITEM_TABLE, 'title', item.publicId, item.title),
        codec.open(LEGACY_ITEM_TABLE, 'body', item.publicId, item.body ?? null),
        codec.open(LEGACY_ITEM_TABLE, 'location', item.publicId, item.location ?? null),
        codec.open(LEGACY_ITEM_TABLE, LEGACY_SNAPSHOT_COLUMN, item.publicId, item.snapshot ?? null)
    ]);
    return {
        ...item,
        title: title ?? '',
        body,
        location,
        entityType: item.entityType ?? null,
        entityPublicId: item.entityPublicId ?? null,
        snapshot,
        snapshotAt: item.snapshotAt ?? null
    };
}

/** Dossier tel que renvoyé par l'API → textes lisibles. */
export async function openDossier(codec: LegacyCodec, dossier: LegacyDossier): Promise<LegacyDossier> {
    const [intro, items] = await Promise.all([
        codec.open(LEGACY_DOSSIER_TABLE, LEGACY_INTRO_COLUMN, dossier.publicId, dossier.intro ?? null),
        Promise.all((dossier.items ?? []).map((item) => openItem(codec, item)))
    ]);
    return { ...dossier, intro, items };
}
