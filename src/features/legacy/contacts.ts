/**
 * Proches de confiance (Transmission, phase 4) : types des routes `/api/legacy/contacts` et `/api/legacy/entrusted`,
 * réglages par défaut et limites (mêmes valeurs que `LegacyContactRules` côté API).
 *
 * Une désignation refusée, quittée ou révoquée disparaît (la trace reste au journal de sécurité des deux parties) :
 * seuls les statuts `invited` et `accepted` existent. L'enveloppe et le contenu ne sortent que par la lecture d'un accès
 * ouvert (phase 5) : `latestRequest` dit où en est la demande, jamais la clé.
 */
import type { StepUpProof } from '@/features/auth/types';
import type { LegacyFirstDayKey } from '@/features/legacy/print/first-days';
import { LEGACY_SECTIONS } from '@/features/legacy/sections';
import type { LegacyItem, LegacySection } from '@/features/legacy/types';

export type LegacyContactStatus = 'invited' | 'accepted';

/** Motif d'une demande d'accès : décès ou incapacité. */
export type LegacyRequestReason = 'death' | 'incapacity';
/** État d'une demande. Une seule `pending` ou `opened` à la fois pour un proche. */
export type LegacyRequestStatus = 'pending' | 'refused' | 'opened' | 'cancelled' | 'revoked' | 'closed';

/** Dernière demande d'accès, sans l'enveloppe de la clé. */
export type LegacyRequestSummary = {
    publicId: string;
    reason: LegacyRequestReason;
    status: LegacyRequestStatus;
    requestedAt: string;
    notifiedAt: string | null;
    opensAt: string | null;
    decidedAt: string | null;
    openedAt: string | null;
    /** Avant cette date, une nouvelle demande est refusée (30 jours après un refus). */
    blockedUntil: string | null;
};

/** Demande ou ouverture directe : motif, et preuve de step-up quand le serveur la réclame. */
export type LegacyAccessReasonPayload = { reason: LegacyRequestReason; stepUp?: StepUpProof };

/** Dossier ouvert renvoyé au proche : enveloppe et éléments des seules parties choisies. */
export type LegacyOpenedContent = {
    requestPublicId: string;
    contactPublicId: string;
    dossierPublicId: string;
    ownerName: string;
    reason: LegacyRequestReason;
    openedAt: string;
    sections: LegacySection[];
    dkWrappedContact: string;
    intro: string | null;
    items: LegacyItem[];
    /** Effacement prévu : douze mois après la première ouverture pour décès encore active ; `null` sinon (phase 7). */
    erasesAt?: string | null;
};

/**
 * Ligne cochée de la liste « premiers jours » (phase 7), partagée entre les proches qui ont un accès ouvert pour décès.
 * Les lignes non cochées n'existent pas côté serveur : la liste est générée sur l'appareil.
 */
export type LegacyTask = {
    task: LegacyFirstDayKey;
    doneAt: string;
    /** Nom du proche qui a coché, `null` si son compte a été effacé. */
    doneBy: string | null;
    doneByMe: boolean;
};

export type LegacyRelation = 'partner' | 'child' | 'parent' | 'sibling' | 'relative' | 'friend' | 'advisor' | 'other';
export const LEGACY_RELATIONS: readonly LegacyRelation[] = [
    'partner',
    'child',
    'parent',
    'sibling',
    'relative',
    'friend',
    'advisor',
    'other'
];

/** Délai d'attente avant une ouverture (phase 5), en jours. */
export type LegacyWaitDays = 3 | 7 | 14 | 30;
export const LEGACY_WAIT_DAYS: readonly LegacyWaitDays[] = [3, 7, 14, 30];
export const LEGACY_DEFAULT_WAIT_DAYS: LegacyWaitDays = 7;
export const LEGACY_CONTACTS_MAX = 10;
export const LEGACY_CONTACT_TABLE = 'legacy_contact';
export const LEGACY_CONTACT_ENVELOPE_COLUMN = 'dk_wrapped_contact';

/** Réglages d'un proche : parties ouvertes, délai, motifs autorisés. */
export type LegacyContactSettings = {
    relation: LegacyRelation;
    sections: LegacySection[];
    waitDays: LegacyWaitDays;
    mayRequestDeath: boolean;
    mayRequestIncapacity: boolean;
};

/** Proche vu par le propriétaire — `GET /api/legacy/contacts`. */
export type LegacyContact = LegacyContactSettings & {
    publicId: string;
    status: LegacyContactStatus;
    /** Adresse saisie, tant que l'invitation n'est pas acceptée. */
    inviteEmail: string | null;
    /** Nom du proche, après acceptation. */
    contactName: string | null;
    invitedAt: string;
    invitationExpiresAt: string | null;
    acceptedAt: string | null;
    /** Clé publique actuelle du proche (empreinte à comparer), après acceptation. */
    contactPublicKey: string | null;
    sealed: boolean;
    sealedAt: string | null;
    /** Dernière demande d'accès, ou null. */
    latestRequest?: LegacyRequestSummary | null;
};

/** Dossier confié, vu par le proche — `GET /api/legacy/entrusted`. Existence et réglages seulement. */
export type LegacyEntrusted = Omit<LegacyContactSettings, 'relation'> & {
    publicId: string;
    status: LegacyContactStatus;
    ownerName: string;
    relation: LegacyRelation;
    invitedAt: string;
    invitationExpiresAt: string | null;
    acceptedAt: string | null;
    sealed: boolean;
    /** Dernière demande d'accès, ou null. */
    latestRequest?: LegacyRequestSummary | null;
};

export type InviteLegacyContactPayload = LegacyContactSettings & { email: string };
export type UpdateLegacyContactPayload = LegacyContactSettings;
export type SealLegacyContactPayload = { dkWrappedContact: string; contactPublicKey: string };

/** Réglages d'un nouveau proche : toutes les parties, 7 jours, les deux motifs. */
export function defaultLegacyContactSettings(relation: LegacyRelation = 'relative'): LegacyContactSettings {
    return {
        relation,
        sections: [...LEGACY_SECTIONS],
        waitDays: LEGACY_DEFAULT_WAIT_DAYS,
        mayRequestDeath: true,
        mayRequestIncapacity: true
    };
}

/** Réglages valides : au moins une partie et un motif, délai connu. */
export function isValidLegacyContactSettings(settings: LegacyContactSettings): boolean {
    return (
        settings.sections.length > 0 &&
        LEGACY_WAIT_DAYS.includes(settings.waitDays) &&
        (settings.mayRequestDeath || settings.mayRequestIncapacity) &&
        LEGACY_RELATIONS.includes(settings.relation)
    );
}

/** AAD de l'enveloppe de la clé du dossier pour un proche. */
export function contactEnvelopeAad(contactPublicId: string): string {
    // Même forme que `legacyAad` (crypto.ts), sans l'importer : ce module reste sans dépendance vers les stores (démo).
    return `${LEGACY_CONTACT_TABLE}:${LEGACY_CONTACT_ENVELOPE_COLUMN}:${contactPublicId}`;
}

/** Adresse plausible (le serveur valide la même forme). */
export function isPlausibleEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
