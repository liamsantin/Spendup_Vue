import type { BenchRoute } from '../index';
import type { StepUpRequiredDetails } from '@/features/auth/types';
import type {
    CalendarFeed,
    CalendarIcsImportResult,
    CalendarInfo,
    CalendarList,
    CalendarShareList,
    CalendarSourceExclusion,
    CalendarSubscription
} from '@/features/calendar/types';
import type { CountriesResult } from '@/features/countries/types';
import type { VaultStatus } from '@/features/vault/types';
import { AppError } from '@/utils/errors/app-error';

/**
 * Banc visuel — réponses simulées de la zone « parametres ». Données fixes, cohérentes avec la démo (Sacha, foyer
 * « Famille Démo », amis Marc, Chloé et Adam, CHF, dates de 2026 avant le 15 décembre).
 *
 * Appels verrouillés par la démo (403) :
 * - Coffre (`POST /api/vault`) : sans preuve, l'API demande une confirmation d'identité (step-up) ; le dialogue
 *   global « Confirmation requise » s'ouvre alors depuis « Définir une phrase de Coffre » (Sécurité). Variante
 *   mot de passe et code à 6 chiffres. Avec une preuve, la création reste verrouillée comme en démo.
 * - Calendrier Famille (`POST /api/calendars`) : le calendrier créé est renvoyé (nom saisi, identifiant fixe).
 * - Import `.ics` : compte rendu fixe (importés, déjà présents, non lus) affiché sous le formulaire.
 *
 * Jeux de données (`replaces`, seulement dans les tests qui les demandent avec `test.use({ benchData: [...] })`) :
 * - `parametres-pays` : liste des pays (la démo la sert vide) ; la Suisse fait apparaître le canton (Profil) ;
 * - `parametres-coffre-ferme` : Coffre actif, clés absentes de l'appareil (Sécurité : périmètre, rappel du code de
 *   récupération, désactivation) ;
 * - `parametres-coffre-verrouille` : emballage par mot de passe perdu, code de récupération enregistré (bandeau global
 *   « Coffre verrouillé » de `VaultHost`, restauration et remise à zéro) ;
 * - `parametres-confirmation-google` : baisser une protection de session demande une confirmation par Google ou
 *   Infomaniak (variante externe du dialogue « Confirmation requise ») ;
 * - `parametres-calendrier-listes` : calendriers partagés, reçus et Famille, flux (actifs et révoqué), abonnements
 *   (jours fériés, flux externe, flux en échec) et éléments masqués (la démo les sert vides).
 *
 * Les appels `/api/auth/*` (profil, appareils, code d'assistance, accès techniques, transparence, double
 * authentification) ne passent pas par ce mécanisme : la démo les bloque avant tout envoi (voir le rapport).
 */

/* ───────────────────────────── Appels verrouillés ───────────────────────────── */

const VAULT_STEP_UP: StepUpRequiredDetails = {
    requiresPassword: true,
    requiresOtp: true,
    requiresGoogleIdToken: false,
    acceptedMethods: ['password', 'otp']
};

function createVault(body: unknown): never {
    const proof = (body as { stepUp?: unknown } | undefined)?.stepUp;
    if (proof) throw new AppError('Disponible avec un compte.', 403);
    throw new AppError('Confirmation d’identité requise.', 403, 'STEP_UP_REQUIRED', VAULT_STEP_UP);
}

function familyCalendar(body: unknown): CalendarInfo {
    const name = (body as { name?: string } | undefined)?.name?.trim();
    return {
        publicId: 'BENCHFAMCAL1',
        name: name || 'Famille',
        description: null,
        calendarType: 'famille',
        color: '#0d9488',
        timezone: 'Europe/Zurich',
        isOwner: true,
        permission: 'manage',
        isHidden: false
    };
}

const ICS_IMPORT: CalendarIcsImportResult = {
    created: 4,
    skipped: 2,
    errors: ['Événement « Réunion de parents » : date de début manquante.']
};

/* ───────────────────────────── Profil : pays ───────────────────────────── */

/** Comme l'API : triés par nom. */
const COUNTRIES: CountriesResult = {
    items: [
        { id: 276, code: 'DE', codeAlpha3: 'DEU', name: 'Allemagne' },
        { id: 40, code: 'AT', codeAlpha3: 'AUT', name: 'Autriche' },
        { id: 250, code: 'FR', codeAlpha3: 'FRA', name: 'France' },
        { id: 380, code: 'IT', codeAlpha3: 'ITA', name: 'Italie' },
        { id: 438, code: 'LI', codeAlpha3: 'LIE', name: 'Liechtenstein' },
        { id: 756, code: 'CH', codeAlpha3: 'CHE', name: 'Suisse' }
    ]
};

/* ───────────────────────────── Sécurité : Coffre et confirmation ───────────────────────────── */

/** Coffre actif créé en mars ; les clés ne sont pas sur l'appareil du banc (« Coffre fermé sur cet appareil »). */
const VAULT_CLOSED: VaultStatus = {
    exists: true,
    state: 'active',
    version: 1,
    kdf: 'pbkdf2',
    iterations: 600000,
    memoryKiB: null,
    parallelism: null,
    salt: 'YmFuYy12aXN1ZWwtc2VsLXNhY2hh',
    dekWrappedPassword: 'YmFuYy12aXN1ZWwtZGVrLWVtYmFsbGVlLXBhci1waHJhc2U',
    recoverySalt: null,
    dekWrappedRecovery: null,
    hasRecovery: false,
    recoveryCreatedAt: null,
    locked: false,
    plan: 'free',
    allowedScope: 'core',
    pendingCount: 0,
    activatedAt: '2026-03-02T09:30:00.000Z',
    publicKey: null,
    privateKeyWrapped: null
};

/** Mot de passe réinitialisé sans code : plus d'emballage par mot de passe, code de récupération enregistré en avril. */
const VAULT_WRAP_LOST: VaultStatus = {
    ...VAULT_CLOSED,
    dekWrappedPassword: null,
    recoverySalt: 'YmFuYy12aXN1ZWwtc2VsLXJlY3VwZXJhdGlvbg',
    dekWrappedRecovery: 'YmFuYy12aXN1ZWwtZGVrLWVtYmFsbGVlLXBhci1jb2Rl',
    hasRecovery: true,
    recoveryCreatedAt: '2026-04-18T14:20:00.000Z'
};

/** Baisser une protection se confirme (règle de l'API) : compte externe, Google ou Infomaniak. */
const SETTINGS_STEP_UP: StepUpRequiredDetails = {
    requiresPassword: false,
    requiresOtp: false,
    requiresGoogleIdToken: true,
    requiresInfomaniak: true,
    acceptedMethods: ['google', 'infomaniak']
};

function weakenSettings(body: unknown): never {
    const proof = (body as { stepUp?: unknown } | undefined)?.stepUp;
    if (proof) throw new AppError('Disponible avec un compte.', 403);
    throw new AppError('Confirmation d’identité requise.', 403, 'STEP_UP_REQUIRED', SETTINGS_STEP_UP);
}

/* ───────────────────────────── Calendrier : listes remplies ───────────────────────────── */

const FAMILY_NAME = 'Famille Démo';

const CALENDARS: CalendarList = {
    familyName: FAMILY_NAME,
    items: [
        {
            publicId: 'DEMOCAL',
            name: 'Personnel',
            description: null,
            calendarType: 'personnel',
            color: null,
            timezone: null,
            isOwner: true,
            permission: 'manage',
            isHidden: false
        },
        {
            publicId: 'BENCHCALTRAV',
            name: 'Travail',
            description: null,
            calendarType: 'personnel',
            color: '#2563eb',
            timezone: 'Europe/Zurich',
            isOwner: true,
            permission: 'manage',
            isHidden: false
        },
        // Reçu au niveau « gestion » : partage géré pour son propriétaire, et listé parmi les calendriers reçus.
        {
            publicId: 'BENCHCALNAGE',
            name: 'Club de natation',
            description: null,
            calendarType: 'personnel',
            color: '#0891b2',
            timezone: 'Europe/Zurich',
            isOwner: false,
            permission: 'manage',
            isHidden: false,
            viaFamily: false,
            ownerName: 'Adam Rossi'
        },
        {
            publicId: 'BENCHCALMARC',
            name: 'Agenda de Marc',
            description: null,
            calendarType: 'personnel',
            color: '#f97316',
            timezone: 'Europe/Zurich',
            isOwner: false,
            permission: 'read',
            isHidden: false,
            viaFamily: false,
            ownerName: 'Marc Engel'
        },
        // Reçu par le partage à la famille : ni couleur propre, ni départ.
        {
            publicId: 'BENCHCALCHLO',
            name: 'Gardes de Chloé',
            description: null,
            calendarType: 'personnel',
            color: null,
            timezone: 'Europe/Zurich',
            isOwner: false,
            permission: 'freeBusy',
            isHidden: true,
            viaFamily: true,
            ownerName: 'Chloé Nguyen'
        },
        {
            publicId: 'BENCHFAMCALV',
            name: 'Vacances',
            description: null,
            calendarType: 'famille',
            color: '#0d9488',
            timezone: 'Europe/Zurich',
            isOwner: true,
            permission: 'manage',
            isHidden: false
        },
        {
            publicId: 'BENCHFAMCALR',
            name: 'Repas du dimanche',
            description: null,
            calendarType: 'famille',
            color: null,
            timezone: 'Europe/Zurich',
            isOwner: false,
            permission: 'write',
            isHidden: true
        },
        // Calendriers des abonnements ci-dessous (lecture seule, hors partage).
        {
            publicId: 'BENCHSUBVD',
            name: 'Jours fériés VD',
            description: null,
            calendarType: 'abonnement',
            color: '#64748b',
            timezone: 'Europe/Zurich',
            isOwner: true,
            permission: 'read',
            isHidden: false
        },
        {
            publicId: 'BENCHSUBECO',
            name: 'Vacances scolaires',
            description: null,
            calendarType: 'abonnement',
            color: '#a855f7',
            timezone: 'Europe/Zurich',
            isOwner: true,
            permission: 'read',
            isHidden: false
        },
        {
            publicId: 'BENCHSUBHC',
            name: 'Matchs du HC',
            description: null,
            calendarType: 'abonnement',
            color: null,
            timezone: 'Europe/Zurich',
            isOwner: true,
            permission: 'read',
            isHidden: false
        }
    ]
};

/** Partages par calendrier : deux amis et la famille sur « Personnel », personne sur « Travail ». */
const SHARES: Record<string, CalendarShareList> = {
    DEMOCAL: {
        items: [
            { userPublicId: 'FRDMARC', displayName: 'Marc Engel', permission: 'read' },
            { userPublicId: 'FRDCHLO', displayName: 'Chloé Nguyen', permission: 'write' }
        ],
        family: { familyName: FAMILY_NAME, permission: 'freeBusy' }
    },
    BENCHCALNAGE: {
        items: [{ userPublicId: 'FRDCHLO', displayName: 'Chloé Nguyen', permission: 'freeBusy' }],
        family: null
    }
};

function sharesOf(calendarPublicId: string): CalendarShareList {
    return SHARES[calendarPublicId] ?? { items: [], family: null };
}

/** Deux flux actifs (l'un lu ce matin, l'autre jamais) et un flux révoqué en juin. */
const FEEDS: CalendarFeed[] = [
    {
        publicId: 'BENCHFEEDTEL',
        name: 'Téléphone',
        showAmounts: true,
        createdAt: '2026-09-14T08:30:00.000Z',
        lastUsedAt: '2026-12-15T06:12:00.000Z',
        revokedAt: null,
        pastDays: 7,
        futureDays: 358
    },
    {
        publicId: 'BENCHFEEDBUR',
        name: 'Agenda du bureau',
        showAmounts: false,
        createdAt: '2026-11-03T17:45:00.000Z',
        lastUsedAt: null,
        revokedAt: null,
        pastDays: 30,
        futureDays: 180
    },
    {
        publicId: 'BENCHFEEDTAB',
        name: 'Ancienne tablette',
        showAmounts: false,
        createdAt: '2026-02-10T10:00:00.000Z',
        lastUsedAt: '2026-06-01T07:00:00.000Z',
        revokedAt: '2026-06-20T09:15:00.000Z',
        pastDays: 7,
        futureDays: 358
    }
];

/** Jours fériés vaudois, flux externe actualisé chaque semaine, flux en échec mis en pause. */
const SUBSCRIPTIONS: CalendarSubscription[] = [
    {
        calendarId: 'BENCHSUBVD',
        kind: 'holidays',
        name: 'Jours fériés VD',
        host: null,
        canton: 'VD',
        color: '#64748b',
        refreshMinutes: 1440,
        isEnabled: true,
        lastFetchedAt: '2026-12-15T03:00:00.000Z',
        lastError: null,
        eventCount: 11,
        createdAt: '2026-01-05T09:00:00.000Z'
    },
    {
        calendarId: 'BENCHSUBECO',
        kind: 'ics',
        name: 'Vacances scolaires',
        host: 'www.vd.ch',
        canton: null,
        color: '#a855f7',
        refreshMinutes: 10080,
        isEnabled: true,
        lastFetchedAt: '2026-12-14T22:00:00.000Z',
        lastError: null,
        eventCount: 14,
        createdAt: '2026-08-20T19:10:00.000Z'
    },
    {
        calendarId: 'BENCHSUBHC',
        kind: 'ics',
        name: 'Matchs du HC',
        host: 'calendrier.example.org',
        canton: null,
        color: null,
        refreshMinutes: 360,
        isEnabled: false,
        lastFetchedAt: '2026-11-28T18:30:00.000Z',
        lastError: 'le serveur a répondu 404',
        eventCount: 0,
        createdAt: '2026-10-02T12:00:00.000Z'
    }
];

/** Éléments financiers masqués du calendrier (dépense récurrente et contrat de la démo). */
const EXCLUSIONS: CalendarSourceExclusion[] = [
    { sourceKey: 'recurringExpense', entityPublicId: 'REXNFL1', label: 'Netflix' },
    { sourceKey: 'contract', entityPublicId: 'CTRFIT1', label: 'Salle de sport' }
];

const CALENDAR_LISTS = 'parametres-calendrier-listes';

export const routes: BenchRoute[] = [
    { method: 'POST', pattern: '/api/vault', respond: (_params, _query, body) => createVault(body) },
    { method: 'POST', pattern: '/api/calendars', respond: (_params, _query, body) => familyCalendar(body) },
    { method: 'POST', pattern: '/api/calendars/:id/ics/import', respond: () => ICS_IMPORT },

    { method: 'GET', pattern: '/api/countries', replaces: 'parametres-pays', respond: () => COUNTRIES },
    { method: 'GET', pattern: '/api/vault', replaces: 'parametres-coffre-ferme', respond: () => ({ ...VAULT_CLOSED }) },
    { method: 'GET', pattern: '/api/vault', replaces: 'parametres-coffre-verrouille', respond: () => ({ ...VAULT_WRAP_LOST }) },
    {
        method: 'PATCH',
        pattern: '/api/settings',
        replaces: 'parametres-confirmation-google',
        respond: (_params, _query, body) => weakenSettings(body)
    },

    { method: 'GET', pattern: '/api/calendars', replaces: CALENDAR_LISTS, respond: () => structuredClone(CALENDARS) },
    { method: 'GET', pattern: '/api/calendars/:id/shares', replaces: CALENDAR_LISTS, respond: ({ id }) => structuredClone(sharesOf(id)) },
    { method: 'GET', pattern: '/api/calendar/feeds', replaces: CALENDAR_LISTS, respond: () => ({ items: structuredClone(FEEDS) }) },
    {
        method: 'GET',
        pattern: '/api/calendar/subscriptions',
        replaces: CALENDAR_LISTS,
        respond: () => ({ items: structuredClone(SUBSCRIPTIONS) })
    },
    {
        method: 'GET',
        pattern: '/api/calendar/exclusions',
        replaces: CALENDAR_LISTS,
        respond: () => ({ items: structuredClone(EXCLUSIONS) })
    }
];
