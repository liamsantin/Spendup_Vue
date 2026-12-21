import type { BenchRoute } from '../index';
import type { Account, AccountShare, AccountSharesListResult, AccountsListResult } from '@/features/accounts/types';
import type { BudgetList } from '@/features/budgets/types';
import type {
    CalendarBudgetSplit,
    CalendarBudgetTransaction,
    CalendarEvent,
    CalendarEventBudget,
    CalendarEventSavingsGoal,
    CalendarInvitation,
    CalendarParticipant,
    CalendarParticipantList,
    CalendarPoll
} from '@/features/calendar/types';
import { handleDemoRequest } from '@/features/demo/handle';
import { DEMO_USER_PUBLIC_ID } from '@/features/demo/user';
import type {
    Family,
    FamilyInvitationCode,
    FamilyJoinPreview,
    FamilyPermissions,
    FamilyUserSummary,
    ReceivedFamilyInvitation
} from '@/features/family/types';
import type { SavingsGoalList } from '@/features/savings-goals/types';
import { AppError } from '@/utils/errors/app-error';

/**
 * Banc visuel — zone « accueil » (réseau, calendrier, partages, foyer). Données fixes.
 * - Sans `replaces` : réponses aux appels verrouillés par la démo (403), dans tous les tests.
 * - Avec `replaces` : jeux de données `accueil-*`, seulement dans les tests qui les demandent (`benchData`) ;
 *   ils remplissent des listes que la démo sert vides (partages, invitations). Les autres tests gardent l'état de la démo.
 */

// ── Budget d'un événement (appels verrouillés) ──

/** Événement de la démo qui porte un budget : « Week-end au Tessin » (du 20 au 22 décembre). */
const TRIP_EVENT_ID = 'DEMOEVTTESS';

/** Les autres événements n'ont pas de budget : l'API répond 404 (le formulaire d'ajout s'affiche). */
function tripOnly<T>(id: string, value: T): T {
    if (id !== TRIP_EVENT_ID) throw new AppError('Aucun budget pour cet événement.', 404);
    return value;
}

/** Dépenses déjà rattachées au voyage : un poste en alerte, un poste dépassé, une dépense hors poste. */
const TRIP_TRANSACTIONS: CalendarBudgetTransaction[] = [
    {
        publicId: 'BENCHTXTRAIN',
        label: 'CFF — Lausanne ⇄ Lugano',
        operationDate: '2026-12-05',
        amount: -96,
        currency: 'CHF',
        transactionType: 'expense',
        linePublicId: 'BENCHLNTRANS'
    },
    {
        publicId: 'BENCHTXHOTEL',
        label: 'Hôtel Lago — acompte',
        operationDate: '2026-12-08',
        amount: -420,
        currency: 'CHF',
        transactionType: 'expense',
        linePublicId: 'BENCHLNLOGE'
    },
    {
        publicId: 'BENCHTXGUIDE',
        label: 'Librairie Payot — guide du Tessin',
        operationDate: '2026-12-10',
        amount: -24.9,
        currency: 'CHF',
        transactionType: 'expense',
        linePublicId: null
    }
];

const TRIP_BUDGET: CalendarEventBudget = {
    eventType: 'vacances',
    plannedBudget: 800,
    currency: 'CHF',
    notes: 'Train, hôtel au bord du lac et repas à trois.',
    spent: 540.9,
    remaining: 259.1,
    percent: 67.6,
    exceeded: false,
    warning: false,
    transactions: TRIP_TRANSACTIONS,
    lines: [
        {
            publicId: 'BENCHLNTRANS',
            label: 'Transport',
            plannedAmount: 120,
            spent: 96,
            remaining: 24,
            percent: 80,
            exceeded: false,
            warning: true,
            count: 1
        },
        {
            publicId: 'BENCHLNLOGE',
            label: 'Logement',
            plannedAmount: 380,
            spent: 420,
            remaining: -40,
            percent: 110.5,
            exceeded: true,
            count: 1
        },
        {
            publicId: 'BENCHLNREPAS',
            label: 'Repas',
            plannedAmount: 200,
            spent: 0,
            remaining: 200,
            percent: 0,
            exceeded: false,
            count: 0
        }
    ],
    unassignedSpent: 24.9,
    linesExceedPlanned: false
};

/** Partage des frais : parts égales, une part fixe ; un remboursement possible, un bloqué (pas ami). */
const TRIP_SPLIT: CalendarBudgetSplit = {
    currency: 'CHF',
    total: 540.9,
    people: [
        {
            userPublicId: 'DEMO001',
            displayName: 'Sacha Démo',
            role: 'organisateur',
            sharesCost: true,
            paid: 540.9,
            share: 175.3,
            balance: 365.6,
            outstanding: 365.6
        },
        {
            userPublicId: 'FRDMARC',
            displayName: 'Marc Engel',
            role: 'participant',
            sharesCost: true,
            paid: 0,
            share: 175.3,
            balance: -175.3,
            outstanding: -175.3
        },
        {
            userPublicId: 'FRDCHLO',
            displayName: 'Chloé Nguyen',
            role: 'participant',
            sharesCost: true,
            paid: 0,
            share: 175.3,
            balance: -175.3,
            outstanding: -175.3
        },
        {
            userPublicId: 'FRDLEAM',
            displayName: 'Léa Morel',
            role: 'beneficiaire',
            sharesCost: true,
            paid: 0,
            share: 15,
            balance: -15,
            outstanding: -15,
            shareFixedAmount: 15
        }
    ],
    transfers: [
        {
            fromUserPublicId: 'FRDMARC',
            fromName: 'Marc Engel',
            toUserPublicId: 'DEMO001',
            toName: 'Sacha Démo',
            amount: 175.3,
            canCreate: true,
            blockedReason: null
        },
        {
            fromUserPublicId: 'FRDCHLO',
            fromName: 'Chloé Nguyen',
            toUserPublicId: 'DEMO001',
            toName: 'Sacha Démo',
            amount: 175.3,
            canCreate: true,
            blockedReason: null
        },
        {
            fromUserPublicId: 'FRDLEAM',
            fromName: 'Léa Morel',
            toUserPublicId: 'DEMO001',
            toName: 'Sacha Démo',
            amount: 15,
            canCreate: false,
            blockedReason: 'notFriend'
        }
    ],
    debts: []
};

/** Pas encore d'objectif d'épargne : proposition = budget prévu, la veille du départ. */
const TRIP_GOAL: CalendarEventSavingsGoal = {
    goal: null,
    currency: 'CHF',
    suggestedTarget: 800,
    suggestedTargetDate: '2026-12-19',
    monthsLeft: 1,
    monthlyNeeded: 800
};

// ── Personnes (annuaire de la démo, src/features/demo/friends.ts) ──

const MARC: FamilyUserSummary = {
    publicId: 'FRDMARC',
    username: 'marc',
    firstName: 'Marc',
    name: 'Engel',
    profilePicture: '/avatar/user-1'
};
const ADAM: FamilyUserSummary = {
    publicId: 'FRDADAM',
    username: 'adam',
    firstName: 'Adam',
    name: 'Rossi',
    profilePicture: '/avatar/user-3'
};
const NOAH: FamilyUserSummary = {
    publicId: 'FRDNOAH',
    username: 'noah',
    firstName: 'Noah',
    name: 'Keller',
    profilePicture: '/avatar/user-8'
};
const INES: FamilyUserSummary = {
    publicId: 'FRDINES',
    username: 'ines',
    firstName: 'Inès',
    name: 'Barbosa',
    profilePicture: '/avatar/user-9'
};

/** Réponse de la démo à la même requête (les jeux de données la complètent). */
function demo<T>(method: string, path: string, query?: URLSearchParams): T {
    const search = query?.toString();
    return handleDemoRequest(method, search ? `${path}?${search}` : path) as T;
}

// ── Partages (/partages) : jeux `accueil-partages-foyer`, `accueil-partages`, `accueil-partages-membre` ──

/** Compte ajouté à la liste de la démo (titulaire, rôle et champs masqués selon le cas). */
function account(
    input: Pick<Account, 'publicId' | 'name' | 'type' | 'isOwned' | 'myRole'> & Partial<Pick<Account, 'isFamily' | 'familyCanManage'>>,
    balance: number | null,
    hiddenFields: Account['hiddenFields'] = []
): Account {
    return {
        currency: 'CHF',
        initialBalance: balance,
        currentBalance: balance,
        iban: null,
        accountNumber: null,
        color: '#E9A23B',
        institutionTierPublicId: null,
        institutionName: null,
        bank: null,
        isPrimary: false,
        isActive: true,
        createdAt: '2026-03-16T08:00:00.000Z',
        updatedAt: null,
        hiddenFields,
        ...input
    };
}

/** Compte commun de « Famille Démo » : Sacha, propriétaire du foyer, le gère. */
const FAMILY_ACCOUNT_OWNER = account(
    {
        publicId: 'BENCHACCFOYER',
        name: 'Compte du ménage',
        type: 'courant',
        isOwned: true,
        myRole: 'owner',
        isFamily: true,
        familyCanManage: true
    },
    2350.75
);

/** Même compte vu par un simple membre du foyer : il y saisit des transactions, sans le gérer. */
const FAMILY_ACCOUNT_MEMBER: Account = { ...FAMILY_ACCOUNT_OWNER, isOwned: false, myRole: 'editor', familyCanManage: false };

/** Comptes prêtés à Sacha par des amis : Marc (modification), Adam (lecture, solde masqué). */
const LENT_BY_MARC = account(
    { publicId: 'BENCHACCMARC', name: 'Compte vacances de Marc', type: 'epargne', isOwned: false, myRole: 'editor' },
    1840
);
const LENT_BY_ADAM = account(
    { publicId: 'BENCHACCADAM', name: 'Cagnotte colocation', type: 'courant', isOwned: false, myRole: 'viewer' },
    null,
    ['iban', 'balance']
);

function share(
    publicId: string,
    userPublicId: string,
    displayName: string,
    role: AccountShare['role'],
    invitedRole: AccountShare['invitedRole'],
    hiddenFields: AccountShare['hiddenFields'],
    createdAt: string
): AccountShare {
    return { publicId, userPublicId, displayName, photoUrl: null, role, invitedRole, hiddenFields, createdAt, updatedAt: createdAt };
}

/** Comptes de Sacha ouverts à des amis : chaque état (modification, lecture, invitation en attente). */
const ACCOUNT_SHARES: Record<string, AccountShare[]> = {
    ACCCOUR: [
        share('BENCHSHMARC', 'FRDMARC', 'Marc Engel', 'editor', 'editor', [], '2026-04-02T18:20:00.000Z'),
        share('BENCHSHADAM', 'FRDADAM', 'Adam Rossi', 'pending', 'viewer', ['iban'], '2026-12-11T12:05:00.000Z')
    ],
    ACCSAVE: [share('BENCHSHCHLO', 'FRDCHLO', 'Chloé Nguyen', 'viewer', 'viewer', ['balance'], '2026-09-14T07:45:00.000Z')]
};

/** Ressources du foyer : le budget « Courses » et l'objectif « Vacances d'été » de la démo deviennent communs. */
const FAMILY_BUDGETS = new Set(['BDGFOOD']);
const FAMILY_GOALS = new Set(['GOALVAC']);

/** Droits d'un simple membre du foyer (mêmes règles que l'API). */
const MEMBER_PERMISSIONS: FamilyPermissions = {
    canEdit: false,
    canInvite: false,
    canManageCode: false,
    canRemoveMembers: false,
    canManageRoles: false,
    canTransferOwnership: false,
    canDissolve: false,
    canLeave: true,
    canManageResources: false
};

/** « Famille Démo » vue par Sacha simple membre (Marc propriétaire). */
const FAMILY_AS_MEMBER: Family = {
    publicId: 'FAMDEMO',
    name: 'Famille Démo',
    description: 'Le foyer de Sacha, Marc et Chloé.',
    currency: 'CHF',
    owner: MARC,
    myRole: 'membre',
    memberCount: 3,
    seatsUsed: 3,
    maxMembers: 5,
    rowVersion: 1,
    createdAt: '2026-02-01T09:00:00.000Z',
    permissions: MEMBER_PERMISSIONS,
    plan: { state: 'ok', readOnlyFrom: null, dissolvesAt: null }
};

const sharesRoutes: BenchRoute[] = [
    {
        method: 'GET',
        pattern: '/api/budgets',
        replaces: 'accueil-partages-foyer',
        respond: (_params, query): BudgetList => {
            const list = demo<BudgetList>('GET', '/api/budgets', query);
            return { ...list, items: list.items.map((item) => (FAMILY_BUDGETS.has(item.publicId) ? { ...item, isFamily: true } : item)) };
        }
    },
    {
        method: 'GET',
        pattern: '/api/savings-goals',
        replaces: 'accueil-partages-foyer',
        respond: (_params, query): SavingsGoalList => {
            const list = demo<SavingsGoalList>('GET', '/api/savings-goals', query);
            return { ...list, items: list.items.map((item) => (FAMILY_GOALS.has(item.publicId) ? { ...item, isFamily: true } : item)) };
        }
    },
    {
        method: 'GET',
        pattern: '/api/accounts',
        replaces: 'accueil-partages',
        respond: (): AccountsListResult => ({
            items: [...demo<AccountsListResult>('GET', '/api/accounts').items, FAMILY_ACCOUNT_OWNER, LENT_BY_MARC, LENT_BY_ADAM]
        })
    },
    {
        method: 'GET',
        pattern: '/api/accounts/:id/shares',
        replaces: 'accueil-partages',
        respond: ({ id }): AccountSharesListResult => ({ items: ACCOUNT_SHARES[id] ?? [] })
    },
    {
        method: 'GET',
        pattern: '/api/accounts',
        replaces: 'accueil-partages-membre',
        respond: (): AccountsListResult => ({
            items: [...demo<AccountsListResult>('GET', '/api/accounts').items, FAMILY_ACCOUNT_MEMBER, LENT_BY_ADAM]
        })
    },
    { method: 'GET', pattern: '/api/family', replaces: 'accueil-partages-membre', respond: () => FAMILY_AS_MEMBER }
];

// ── Foyer : jeux `accueil-sans-foyer`, `accueil-foyer-invitations`, `accueil-foyer-invitation-unique`,
//    `accueil-foyer-rejoindre`, `accueil-foyer-code-expire` ──

/** Invitations reçues : seulement sans foyer (l'API refuse d'inviter une personne qui en a déjà un). */
const RECEIVED_ROSSI: ReceivedFamilyInvitation = {
    invitationPublicId: 'BENCHFINVROSS',
    familyName: 'Famille Rossi',
    invitedBy: ADAM,
    owner: ADAM,
    memberCount: 3,
    invitedAt: '2026-12-12T17:40:00.000Z'
};
const RECEIVED_KELLER: ReceivedFamilyInvitation = {
    invitationPublicId: 'BENCHFINVKELL',
    familyName: 'Colocation Keller',
    invitedBy: INES,
    owner: NOAH,
    memberCount: 2,
    invitedAt: '2026-12-03T08:15:00.000Z'
};

/** Liens d'invitation : un foyer qu'on peut rejoindre, un foyer complet ; tout autre code est inconnu (comme la démo). */
const JOIN_PREVIEWS: Record<string, FamilyJoinPreview> = {
    RQ7MXT4K: { familyName: 'Famille Rossi', owner: ADAM, memberCount: 3, maxMembers: 5, isFull: false },
    HP3ZW9FN: { familyName: 'Colocation Keller', owner: NOAH, memberCount: 5, maxMembers: 5, isFull: true }
};

/** Code de la démo activé puis expiré le 8 décembre (une semaine avant l'instant du banc). */
const EXPIRED_CODE: FamilyInvitationCode = { code: 'SACHA234', isActive: true, expiresAt: '2026-12-08T09:00:00.000Z' };

const familyRoutes: BenchRoute[] = [
    // 204 : pas de foyer (la page affiche « Créer mon foyer » et « Rejoindre un foyer »).
    { method: 'GET', pattern: '/api/family', replaces: 'accueil-sans-foyer', respond: () => undefined },
    {
        method: 'GET',
        pattern: '/api/family/invitations/received',
        replaces: 'accueil-foyer-invitations',
        respond: (): ReceivedFamilyInvitation[] => [RECEIVED_ROSSI, RECEIVED_KELLER]
    },
    {
        method: 'GET',
        pattern: '/api/family/invitations/received',
        replaces: 'accueil-foyer-invitation-unique',
        respond: (): ReceivedFamilyInvitation[] => [RECEIVED_ROSSI]
    },
    {
        method: 'GET',
        pattern: '/api/family/join/:code',
        replaces: 'accueil-foyer-rejoindre',
        respond: ({ code }): FamilyJoinPreview => {
            const preview = JOIN_PREVIEWS[code];
            if (!preview) throw new AppError('Code d’invitation introuvable.', 404);
            return preview;
        }
    },
    { method: 'GET', pattern: '/api/family/code', replaces: 'accueil-foyer-code-expire', respond: () => EXPIRED_CODE }
];

// ── Calendrier : jeu `accueil-calendrier-invitations` (invitations reçues, invités, sondage de dates) ──

const CALENDAR_DATA = 'accueil-calendrier-invitations';
/** Réponse enregistrée (PUT …/response) : l'instant du banc, en UTC. */
const RESPONDED_AT = '2026-12-15T09:00:00.000Z';

function invitedEvent(input: Partial<CalendarEvent> & Pick<CalendarEvent, 'publicId' | 'calendarPublicId' | 'title'>): CalendarEvent {
    return {
        description: null,
        lieu: null,
        isFullDay: false,
        startUtc: null,
        endUtc: null,
        timezone: null,
        startDate: null,
        endDate: null,
        recurrenceRule: null,
        visibilite: 'prive',
        status: 'planifie',
        reminders: [],
        rowVersion: 1,
        ...input
    };
}

/** Événements d'amis auxquels Sacha est invitée (calendriers qu'elle ne peut pas modifier : lecture seule). */
const INVITED_EVENTS: Record<string, CalendarEvent> = {
    BENCHEVTANNI: invitedEvent({
        publicId: 'BENCHEVTANNI',
        calendarPublicId: 'BENCHCALMARC',
        title: 'Anniversaire de Marc',
        description: 'Apéro puis souper au bord du lac.',
        lieu: 'Café du Grütli, Lausanne',
        startUtc: '2026-12-19T18:00:00.000Z',
        endUtc: '2026-12-19T22:00:00.000Z',
        timezone: 'Europe/Zurich'
    }),
    BENCHEVTMRCH: invitedEvent({
        publicId: 'BENCHEVTMRCH',
        calendarPublicId: 'BENCHCALADAM',
        title: 'Marché de Noël de Montreux',
        lieu: 'Quai de Montreux',
        startUtc: '2026-12-17T16:30:00.000Z',
        endUtc: '2026-12-17T19:00:00.000Z',
        timezone: 'Europe/Zurich'
    }),
    BENCHEVTSKI: invitedEvent({
        publicId: 'BENCHEVTSKI',
        calendarPublicId: 'BENCHCALCHLO',
        title: 'Journée ski à Villars',
        isFullDay: true,
        startDate: '2026-12-27',
        endDate: '2026-12-27'
    })
};

/** Invitations en attente (`pendingOnly`), une avec message, une journée entière. */
const INVITATIONS: CalendarInvitation[] = [
    {
        eventPublicId: 'BENCHEVTANNI',
        title: 'Anniversaire de Marc',
        organizerName: 'Marc Engel',
        isFullDay: false,
        startUtc: '2026-12-19T18:00:00.000Z',
        startDate: null,
        message: 'Apéro puis souper, on compte sur toi !',
        status: 'invite'
    },
    {
        eventPublicId: 'BENCHEVTMRCH',
        title: 'Marché de Noël de Montreux',
        organizerName: 'Adam Rossi',
        isFullDay: false,
        startUtc: '2026-12-17T16:30:00.000Z',
        startDate: null,
        message: null,
        status: 'invite'
    },
    {
        eventPublicId: 'BENCHEVTSKI',
        title: 'Journée ski à Villars',
        organizerName: 'Chloé Nguyen',
        isFullDay: true,
        startUtc: null,
        startDate: '2026-12-27',
        message: 'Départ en train à 7 h 40.',
        status: 'invite'
    }
];

function guest(
    userPublicId: string | null,
    displayName: string | null,
    role: string,
    status: string,
    respondedAt: string | null = null,
    extra: Partial<CalendarParticipant> = {}
): CalendarParticipant {
    return { userPublicId, displayName, role, status, message: null, respondedAt, email: null, ...extra };
}

/** Invités par événement : chaque réponse (acceptée, peut-être, refusée, en attente) et un invité par e-mail. */
const PARTICIPANTS: Record<string, CalendarParticipant[]> = {
    // Sacha organise le voyage : tous ses amis sont invités, Léa (sans lien d'amitié) l'est par e-mail.
    [TRIP_EVENT_ID]: [
        guest(DEMO_USER_PUBLIC_ID, 'Sacha Démo', 'organisateur', 'accepte', '2026-11-20T10:00:00.000Z'),
        guest('FRDMARC', 'Marc Engel', 'participant', 'accepte', '2026-11-21T19:12:00.000Z'),
        guest('FRDCHLO', 'Chloé Nguyen', 'participant', 'peutEtre', '2026-11-22T08:30:00.000Z'),
        guest('FRDADAM', 'Adam Rossi', 'participant', 'refuse', '2026-11-23T17:05:00.000Z', {
            message: 'Je travaille ce week-end, désolé !'
        }),
        guest(null, null, 'participant', 'invite', null, { email: 'lea.morel@exemple.ch' })
    ],
    // Marc invite Sacha : sa réponse est attendue.
    BENCHEVTANNI: [
        guest('FRDMARC', 'Marc Engel', 'organisateur', 'accepte', '2026-12-01T09:00:00.000Z'),
        guest(DEMO_USER_PUBLIC_ID, 'Sacha Démo', 'participant', 'invite', null, { message: 'On compte sur toi !' }),
        guest('FRDCHLO', 'Chloé Nguyen', 'participant', 'accepte', '2026-12-02T19:12:00.000Z'),
        guest('FRDADAM', 'Adam Rossi', 'participant', 'peutEtre', '2026-12-03T07:45:00.000Z'),
        guest('FRDINES', 'Inès Barbosa', 'participant', 'refuse', '2026-12-04T12:30:00.000Z'),
        guest(null, null, 'participant', 'invite', null, { email: 'lea.morel@exemple.ch' })
    ],
    BENCHEVTMRCH: [
        guest('FRDADAM', 'Adam Rossi', 'organisateur', 'accepte', '2026-12-10T08:00:00.000Z'),
        guest(DEMO_USER_PUBLIC_ID, 'Sacha Démo', 'participant', 'invite')
    ],
    BENCHEVTSKI: [
        guest('FRDCHLO', 'Chloé Nguyen', 'organisateur', 'accepte', '2026-12-06T16:00:00.000Z'),
        guest(DEMO_USER_PUBLIC_ID, 'Sacha Démo', 'participant', 'invite'),
        guest('FRDMARC', 'Marc Engel', 'participant', 'accepte', '2026-12-07T10:20:00.000Z')
    ]
};

/** Liste et décompte, comme `Summarize` de l'API (organisateur compris). */
function participantList(items: CalendarParticipant[]): CalendarParticipantList {
    const count = (status: string) => items.filter((item) => item.status === status).length;
    return { items, accepted: count('accepte'), declined: count('refuse'), maybe: count('peutEtre'), pending: count('invite') };
}

/** Sondages de dates : le voyage (Sacha organise, journées entières) et l'anniversaire (Sacha vote, créneaux horaires). */
const POLLS: Record<string, CalendarPoll> = {
    [TRIP_EVENT_ID]: {
        isOrganizer: true,
        canVote: false,
        isFullDay: true,
        timezone: null,
        options: [
            {
                publicId: 'BENCHPOLT1',
                startUtc: null,
                endUtc: null,
                startDate: '2026-12-20',
                endDate: '2026-12-22',
                yes: 2,
                maybe: 1,
                no: 0,
                myAnswer: null,
                votes: [
                    { userPublicId: 'FRDMARC', displayName: 'Marc Engel', answer: 'oui' },
                    { userPublicId: 'FRDCHLO', displayName: 'Chloé Nguyen', answer: 'peutEtre' },
                    { userPublicId: null, displayName: 'lea.morel@exemple.ch', answer: 'oui' }
                ]
            },
            {
                publicId: 'BENCHPOLT2',
                startUtc: null,
                endUtc: null,
                startDate: '2026-12-26',
                endDate: '2026-12-28',
                yes: 1,
                maybe: 1,
                no: 1,
                myAnswer: null,
                votes: [
                    { userPublicId: 'FRDMARC', displayName: 'Marc Engel', answer: 'non' },
                    { userPublicId: 'FRDCHLO', displayName: 'Chloé Nguyen', answer: 'oui' },
                    { userPublicId: null, displayName: 'lea.morel@exemple.ch', answer: 'peutEtre' }
                ]
            },
            {
                publicId: 'BENCHPOLT3',
                startUtc: null,
                endUtc: null,
                startDate: '2027-01-02',
                endDate: '2027-01-04',
                yes: 0,
                maybe: 0,
                no: 3,
                myAnswer: null,
                votes: [
                    { userPublicId: 'FRDMARC', displayName: 'Marc Engel', answer: 'non' },
                    { userPublicId: 'FRDCHLO', displayName: 'Chloé Nguyen', answer: 'non' },
                    { userPublicId: null, displayName: 'lea.morel@exemple.ch', answer: 'non' }
                ]
            }
        ]
    },
    BENCHEVTANNI: {
        isOrganizer: false,
        canVote: true,
        isFullDay: false,
        timezone: 'Europe/Zurich',
        options: [
            {
                publicId: 'BENCHPOLA1',
                startUtc: '2026-12-18T18:00:00.000Z',
                endUtc: '2026-12-18T22:00:00.000Z',
                startDate: null,
                endDate: null,
                yes: 2,
                maybe: 1,
                no: 0,
                myAnswer: 'peutEtre',
                votes: [
                    { userPublicId: 'FRDMARC', displayName: 'Marc Engel', answer: 'oui' },
                    { userPublicId: 'FRDCHLO', displayName: 'Chloé Nguyen', answer: 'oui' },
                    { userPublicId: DEMO_USER_PUBLIC_ID, displayName: 'Sacha Démo', answer: 'peutEtre' }
                ]
            },
            {
                publicId: 'BENCHPOLA2',
                startUtc: '2026-12-19T18:00:00.000Z',
                endUtc: '2026-12-19T22:00:00.000Z',
                startDate: null,
                endDate: null,
                yes: 3,
                maybe: 0,
                no: 1,
                myAnswer: 'oui',
                votes: [
                    { userPublicId: 'FRDMARC', displayName: 'Marc Engel', answer: 'oui' },
                    { userPublicId: 'FRDCHLO', displayName: 'Chloé Nguyen', answer: 'oui' },
                    { userPublicId: 'FRDINES', displayName: 'Inès Barbosa', answer: 'non' },
                    { userPublicId: DEMO_USER_PUBLIC_ID, displayName: 'Sacha Démo', answer: 'oui' }
                ]
            },
            {
                publicId: 'BENCHPOLA3',
                startUtc: '2026-12-20T11:00:00.000Z',
                endUtc: '2026-12-20T14:00:00.000Z',
                startDate: null,
                endDate: null,
                yes: 0,
                maybe: 1,
                no: 3,
                myAnswer: 'non',
                votes: [
                    { userPublicId: 'FRDMARC', displayName: 'Marc Engel', answer: 'non' },
                    { userPublicId: 'FRDCHLO', displayName: 'Chloé Nguyen', answer: 'peutEtre' },
                    { userPublicId: 'FRDINES', displayName: 'Inès Barbosa', answer: 'non' },
                    { userPublicId: DEMO_USER_PUBLIC_ID, displayName: 'Sacha Démo', answer: 'non' }
                ]
            }
        ]
    }
};

const eventPath = (id: string, rest = '') => `/api/calendar-events/${encodeURIComponent(id)}${rest}`;

const calendarRoutes: BenchRoute[] = [
    { method: 'GET', pattern: '/api/calendar/invitations', replaces: CALENDAR_DATA, respond: () => ({ items: INVITATIONS }) },
    // Événement d'un ami (invitation) ; les événements de Sacha restent ceux de la démo.
    {
        method: 'GET',
        pattern: '/api/calendar-events/:id',
        replaces: CALENDAR_DATA,
        respond: ({ id }) => INVITED_EVENTS[id] ?? demo('GET', eventPath(id))
    },
    {
        method: 'GET',
        pattern: '/api/calendar-events/:id/participants',
        replaces: CALENDAR_DATA,
        respond: ({ id }) => (PARTICIPANTS[id] ? participantList(PARTICIPANTS[id]) : demo('GET', eventPath(id, '/participants')))
    },
    {
        method: 'GET',
        pattern: '/api/calendar-events/:id/poll',
        replaces: CALENDAR_DATA,
        respond: ({ id }) => POLLS[id] ?? demo('GET', eventPath(id, '/poll'))
    },
    // Réponse de Sacha à une invitation (bandeau ou fenêtre de l'événement) : enregistrée, liste renvoyée à jour.
    {
        method: 'PUT',
        pattern: '/api/calendar-events/:id/response',
        replaces: CALENDAR_DATA,
        respond: ({ id }, _query, body) => {
            const status = String((body as { status?: string } | null)?.status ?? '');
            const items = (PARTICIPANTS[id] ?? []).map((item) =>
                item.userPublicId === DEMO_USER_PUBLIC_ID ? { ...item, status, respondedAt: RESPONDED_AT } : item
            );
            return participantList(items);
        }
    }
];

/**
 * Création rapide refusée (`accueil-calendrier-creation-refusee`) : la démo enregistre tout nouvel événement ; ce jeu
 * renvoie l'erreur de l'API quand le calendrier par défaut a disparu entre-temps, pour photographier le message.
 */
const quickCreateRoutes: BenchRoute[] = [
    {
        method: 'POST',
        pattern: '/api/calendar-events',
        replaces: 'accueil-calendrier-creation-refusee',
        respond: () => {
            throw new AppError('Calendrier introuvable.', 404);
        }
    }
];

export const routes: BenchRoute[] = [
    { method: 'GET', pattern: '/api/calendar-events/:id/budget', respond: ({ id }) => tripOnly(id, TRIP_BUDGET) },
    { method: 'GET', pattern: '/api/calendar-events/:id/budget/suggestions', respond: () => ({ items: [] }) },
    { method: 'GET', pattern: '/api/calendar-events/:id/budget/split', respond: ({ id }) => tripOnly(id, TRIP_SPLIT) },
    { method: 'GET', pattern: '/api/calendar-events/:id/budget/savings-goal', respond: ({ id }) => tripOnly(id, TRIP_GOAL) },
    ...sharesRoutes,
    ...familyRoutes,
    ...calendarRoutes,
    ...quickCreateRoutes
];
