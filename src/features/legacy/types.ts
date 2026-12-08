import type { StepUpProof } from '@/features/auth/types';

/** Parties du dossier, jetons de l'API (`LegacySection`), dans l'ordre d'affichage (voir `sections.ts`). */
export type LegacySection =
    | 'essentials'
    | 'originals'
    | 'accounts'
    | 'pension'
    | 'insurance'
    | 'property'
    | 'debts'
    | 'contracts'
    | 'valuables'
    | 'digital'
    | 'people'
    | 'gifts'
    | 'wishes'
    | 'incapacity';

/**
 * Élément du dossier — `LegacyItem` de l'API. Côté serveur, `title`, `body` et `location` sont des valeurs `enc:d1:` ;
 * dans le store, ils sont déchiffrés (une valeur restée `enc:d1:` est illisible sur cet appareil).
 */
export type LegacyItem = {
    publicId: string;
    section: LegacySection;
    title: string;
    body: string | null;
    location: string | null;
    sortOrder: number;
    createdAt: string;
    updatedAt: string | null;
};

/** Dossier du propriétaire — `LegacyDossier` de l'API (éléments triés par partie puis `sortOrder`). */
export type LegacyDossier = {
    publicId: string;
    /** Clé du dossier emballée par la DEK du Coffre (`base64url(iv || chiffré || tag)`, sans préfixe). */
    dkWrappedOwner: string;
    intro: string | null;
    items: LegacyItem[];
    createdAt: string;
    updatedAt: string | null;
};

/** `GET /api/legacy/dossier` : jamais 404 pour « pas de dossier ». */
export type LegacyDossierEnvelope = {
    exists: boolean;
    dossier: LegacyDossier | null;
};

/** `POST /api/legacy/dossier`. `publicId` est tiré par le client (il entre dans l'AAD). */
export type CreateLegacyDossierPayload = {
    publicId: string;
    dkWrappedOwner: string;
    intro?: string | null;
};

/** `PUT /api/legacy/dossier` (`null` efface l'introduction). */
export type UpdateLegacyDossierPayload = {
    intro: string | null;
};

/** `DELETE /api/legacy/dossier` (`StepUpRequest`). */
export type DeleteLegacyDossierPayload = {
    stepUp?: StepUpProof;
};

/** `POST /api/legacy/items`. */
export type CreateLegacyItemPayload = {
    publicId: string;
    section: LegacySection;
    title: string;
    body?: string | null;
    location?: string | null;
};

/** `PUT /api/legacy/items/{publicId}` : état complet. */
export type UpdateLegacyItemPayload = {
    section: LegacySection;
    title: string;
    body?: string | null;
    location?: string | null;
};

/** `PUT /api/legacy/items/order` : exactement les éléments de la partie, dans le nouvel ordre. */
export type ReorderLegacyItemsPayload = {
    section: LegacySection;
    publicIds: string[];
};

/** Accès au dossier sur cet appareil : Coffre absent, fermé, ou prêt (démo comprise). */
export type LegacyAccess = 'unknown' | 'noVault' | 'locked' | 'ready';

/** Tables et colonnes chiffrées par la clé du dossier (AAD `table:colonne:publicId`). */
export const LEGACY_DOSSIER_TABLE = 'legacy_dossier';
export const LEGACY_ITEM_TABLE = 'legacy_item';
export const LEGACY_INTRO_COLUMN = 'intro';
export const LEGACY_DK_COLUMN = 'dk_wrapped_owner';
export const LEGACY_ITEM_COLUMNS = ['title', 'body', 'location'] as const;
export type LegacyItemColumn = (typeof LEGACY_ITEM_COLUMNS)[number];
