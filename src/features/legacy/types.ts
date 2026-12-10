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
 * Nature de l'entité du compte liée à un élément — `LegacyEntityType` de l'API. `asset` couvre toute la hiérarchie des
 * actifs (épargne, immobilier, crypto, véhicule, objet de valeur, autre) ; `file` est un fichier de la bibliothèque.
 */
export type LegacyEntityType =
    | 'account'
    | 'asset'
    | 'investmentPosition'
    | 'liability'
    | 'personalLoan'
    | 'sharedDebt'
    | 'insurance'
    | 'leasing'
    | 'recurringExpense'
    | 'contract'
    | 'retirementProfile'
    | 'tier'
    | 'file'
    | 'taxEntry';

export const LEGACY_ENTITY_TYPES: readonly LegacyEntityType[] = [
    'account',
    'asset',
    'investmentPosition',
    'liability',
    'personalLoan',
    'sharedDebt',
    'insurance',
    'leasing',
    'recurringExpense',
    'contract',
    'retirementProfile',
    'tier',
    'file',
    'taxEntry'
];

/** Période de rappel de la revue, en mois (`null` : pas de rappel). */
export type LegacyReviewMonths = 6 | 12 | 24;
export const LEGACY_REVIEW_MONTHS: readonly LegacyReviewMonths[] = [6, 12, 24];

/** Inactivité (D6) : mois sans connexion avant de prévenir les proches ; désactivée par défaut. */
export type LegacyInactivityMonths = 6 | 12;
export const LEGACY_INACTIVITY_MONTHS: readonly LegacyInactivityMonths[] = [6, 12];

/**
 * Élément du dossier — `LegacyItem` de l'API. Côté serveur, `title`, `body`, `location` et `snapshot` sont des valeurs
 * `enc:d1:` ; dans le store, ils sont déchiffrés (une valeur restée `enc:d1:` est illisible sur cet appareil).
 * `snapshot` déchiffré est le JSON d'un `LegacySnapshot` (voir `snapshot.ts`).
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
    /** Entité du compte liée (avec `entityPublicId`), ou `null`. */
    entityType?: LegacyEntityType | null;
    /** Identifiant public de l'entité liée, en clair (le serveur la détient déjà). */
    entityPublicId?: string | null;
    /** Copie datée des champs utiles de l'entité liée (`enc:d1:` côté serveur). */
    snapshot?: string | null;
    /** Date de la copie, posée par le serveur quand elle change. */
    snapshotAt?: string | null;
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
    /** Dernière revue (`null` : jamais revu). */
    reviewedAt?: string | null;
    /** Période de rappel de la revue (`null` : pas de rappel). */
    reviewMonths?: number | null;
    /** Prochaine revue, calculée par le serveur : (`reviewedAt` ?? `createdAt`) + `reviewMonths` mois. */
    reviewDueAt?: string | null;
    /** Inactivité : mois sans connexion avant de prévenir les proches (`null` : désactivée). */
    inactivityMonths?: number | null;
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

/** Lien d'un élément vers une entité du compte (les deux à `null` ou les deux posés), et sa copie chiffrée. */
export type LegacyItemLinkPayload = {
    entityType?: LegacyEntityType | null;
    entityPublicId?: string | null;
    /** Autorisée seulement avec un lien. */
    snapshot?: string | null;
};

/** `POST /api/legacy/items`. 409 `CONFLICT` si un autre élément du dossier lie déjà la même entité. */
export type CreateLegacyItemPayload = LegacyItemLinkPayload & {
    publicId: string;
    section: LegacySection;
    title: string;
    body?: string | null;
    location?: string | null;
};

/** `PUT /api/legacy/items/{publicId}` : état complet (lien omis ou `null` : délié, copie effacée). */
export type UpdateLegacyItemPayload = LegacyItemLinkPayload & {
    section: LegacySection;
    title: string;
    body?: string | null;
    location?: string | null;
};

/** `POST /api/legacy/dossier/review` : marque le dossier revu maintenant et fixe la période du rappel. */
export type ReviewLegacyDossierPayload = {
    reviewMonths: LegacyReviewMonths | null;
};

/** `PUT /api/legacy/dossier/inactivity` : 6 ou 12 mois, `null` désactive. L'activer demande l'offre, la couper jamais. */
export type SetLegacyInactivityPayload = {
    months: LegacyInactivityMonths | null;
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
export const LEGACY_SNAPSHOT_COLUMN = 'snapshot';
export const LEGACY_ITEM_COLUMNS = ['title', 'body', 'location', 'snapshot'] as const;
export type LegacyItemColumn = (typeof LEGACY_ITEM_COLUMNS)[number];
