export type TierNature = 'person' | 'company' | 'organization' | 'administration' | 'unknown';

export type TierRole =
    | 'contactPersonnel'
    | 'banque'
    | 'assurance'
    | 'employeur'
    | 'bailleur'
    | 'service'
    | 'fournisseur'
    | 'administration'
    | 'medecin'
    | 'preteur'
    | 'emprunteur'
    | 'other';

export type TierPersonPayload = {
    firstName: string | null;
    lastName: string | null;
    /** Date calendaire `yyyy-MM-dd`, jamais dans le futur. */
    birthDate: string | null;
};

export type TierCompanyPayload = {
    legalName: string | null;
    vatNumber: string | null;
    companyRegistrationNumber: string | null;
};

export type TierOrganizationPayload = {
    officialName: string | null;
    organizationType: string | null;
};

/** Volet banque en réponse. Hors référentiel : `bankPublicId`, `bankName` et `countryCode` valent `null`. */
export type TierBank = {
    bankPublicId: string | null;
    bankName: string | null;
    bic: string | null;
    iid: string | null;
    countryCode: string | null;
};

/**
 * Volet banque en écriture : un établissement du référentiel (BIC / IID repris, ne pas les envoyer),
 * ou une banque hors référentiel (BIC 8 ou 11 caractères, IID 1 à 5 chiffres).
 */
export type TierBankPayload = { bankPublicId: string } | { bic: string | null; iid: string | null };

export type Tier = {
    publicId: string;
    name: string;
    nature: TierNature;
    /** Stocké en minuscules côté serveur. */
    email: string | null;
    phone: string | null;
    /** Toujours une URL absolue `https://…` ou `http://…` en réponse. */
    website: string | null;
    /** IBAN compact (créancier d'une QR-facture), ou `null`. */
    iban?: string | null;
    notes: string | null;
    /** Ordre stable (ordre de l’énumération). */
    roles: TierRole[];
    person: TierPersonPayload | null;
    company: TierCompanyPayload | null;
    organization: TierOrganizationPayload | null;
    /** `null` si le tier n’est pas une banque. Un tier banque porte toujours le rôle `banque`. */
    bank: TierBank | null;
    /** Organisme qui reçoit des dons déductibles (choix de la personne). */
    donationEligible?: boolean;
    /** Tier du foyer. Absent ou faux : plan personnel. */
    isFamily?: boolean;
    createdAt: string;
    updatedAt: string | null;
};

export type TierList = {
    items: Tier[];
    page: number;
    pageSize: number;
    totalCount: number;
};

export type ListTiersQuery = {
    nature?: TierNature;
    role?: TierRole;
    /** `true` : seules banques sélectionnables pour un compte ; `false` : tous les autres tiers. */
    isBank?: boolean;
    search?: string;
    page?: number;
    pageSize?: number;
};

/** Corps POST / PUT — état complet du tier. */
export type TierWritePayload = {
    name: string;
    nature: TierNature;
    email: string | null;
    phone: string | null;
    website: string | null;
    /** IBAN (clé contrôlée par l'API), ou `null`. */
    iban?: string | null;
    notes: string | null;
    roles: TierRole[];
    person: TierPersonPayload | null;
    company: TierCompanyPayload | null;
    organization: TierOrganizationPayload | null;
    /** PUT = état complet : `null` retire le volet (`400` si le tier est la banque d’un compte). */
    bank: TierBankPayload | null;
    /** Organisme éligible aux dons (organisation seulement ; absent = inchangé). */
    donationEligible?: boolean;
};

export type CreateTierPayload = TierWritePayload & {
    /** Identifiant public choisi par le client (GUID minuscule) pour chiffrer avant l’envoi ; absent : le serveur le génère. */
    publicId?: string;
    /** `true` : tier du foyer, réservé à un responsable. */
    family?: boolean;
};
export type UpdateTierPayload = TierWritePayload;

export const TIER_NATURES: TierNature[] = ['person', 'company', 'organization', 'administration', 'unknown'];

export const TIER_ROLES: TierRole[] = [
    'contactPersonnel',
    'banque',
    'assurance',
    'employeur',
    'bailleur',
    'service',
    'fournisseur',
    'administration',
    'medecin',
    'preteur',
    'emprunteur',
    'other'
];

/** Natures qui portent un volet (objet toujours présent en réponse). */
export const TIER_NATURES_WITH_PANEL: TierNature[] = ['person', 'company', 'organization'];

export const TIER_NAME_MAX = 200;
export const TIER_EMAIL_MAX = 180;
export const TIER_PHONE_MAX = 50;
export const TIER_NOTES_MAX = 4000;
export const TIER_SEARCH_MAX = 100;
export const TIER_PERSON_NAME_MAX = 100;
export const TIER_COMPANY_LEGAL_NAME_MAX = 200;
export const TIER_COMPANY_IDENTIFIER_MAX = 100;
export const TIER_ORGANIZATION_NAME_MAX = 200;
export const TIER_ORGANIZATION_TYPE_MAX = 100;

export const TIER_PAGE_SIZE_DEFAULT = 50;
export const TIER_PAGE_SIZE_MAX = 200;
