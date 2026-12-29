import type { SavingsGoal } from '@/features/savings-goals/types';

/** Sources financières projetées par l'API (`ICalendarSourceProvider`). */
export const CALENDAR_SOURCE_KEYS = [
    'recurringExpense',
    'recurringIncome',
    'savingsGoal',
    'sharedDebt',
    'personalLoan',
    'liability',
    'taxInstallment',
    'realEstate',
    'budget',
    'contract',
    'lamal',
    'transactions'
] as const;

export type CalendarSourceKey = (typeof CALENDAR_SOURCE_KEYS)[number];

/** Vues du calendrier, dans l'ordre des raccourcis `1` à `5`. */
export const CALENDAR_VIEWS = ['day', 'week', 'month', 'agenda', 'year'] as const;

export type CalendarViewMode = (typeof CALENDAR_VIEWS)[number];

/** Famille visuelle d'une occurrence : événement saisi ou nature de la source. */
export type CalendarTone = 'event' | 'income' | 'expense' | 'due' | 'goal';

/**
 * Occurrence affichable (`GET /api/calendar/occurrences`) : événement saisi déplié ou occurrence virtuelle d'une source.
 * Horaire : `startUtc` / `endUtc` (ISO avec décalage). Journée entière : `startDate` / `endDate` (`yyyy-MM-dd`, inclusives).
 */
export type CalendarOccurrence = {
    /** Événement : `{publicId}:{début d'origine}` ; source : `{source}:{entité}:{date}`. */
    id: string;
    /** Null pour un événement saisi. */
    sourceKey: string | null;
    eventPublicId: string | null;
    entityPublicId: string | null;
    title: string;
    isFullDay: boolean;
    startUtc: string | null;
    endUtc: string | null;
    startDate: string | null;
    endDate: string | null;
    /** Signé : négatif = sortie. Null en mode discret ou sans montant. */
    amount: number | null;
    currency: string | null;
    /** Ex. `annule` pour un événement annulé gardé chez l'invité. */
    status: string | null;
    color: string | null;
    isRecurring: boolean;
    isModified: boolean;
    /** Lieu et description de l'occurrence : ceux de l'exception, sinon de la série. Absents hors événement saisi. */
    lieu?: string | null;
    description?: string | null;
    /** Membre de la famille qui partage la source ; null pour ses propres éléments. */
    sharedBy?: string | null;
    /** Présent sur l'occurrence d'un événement ancré ouvert depuis une source : sert à libérer l'ancrage resté vide. */
    anchoredFrom?: { sourceKey: string; entityPublicId: string; date: string } | null;
};

export type CalendarOccurrencesResult = {
    from: string;
    to: string;
    items: CalendarOccurrence[];
};

/** Calendrier de l'utilisateur (`GET /api/calendars`). `permission` : freeBusy, read, write, manage. */
export type CalendarInfo = {
    publicId: string;
    name: string;
    description: string | null;
    calendarType: string;
    color: string | null;
    timezone: string | null;
    isOwner: boolean;
    permission: string;
    isHidden: boolean;
    /** Reçu seulement par le partage à la famille : ni couleur propre, ni masquage, ni départ. */
    viaFamily?: boolean;
    /** Calendrier reçu : nom de son propriétaire. */
    ownerName?: string | null;
};

/** `GET /api/calendars` : `familyName` = foyer actif de l'utilisateur, nul sans famille. */
export type CalendarList = { items: CalendarInfo[]; familyName?: string | null };

/** Réglages généraux (`GET /api/calendar/preferences`). Groupes Affichage, Création, Fuseau. */
export type CalendarPreferences = {
    defaultView: string;
    weekStartsOn: number;
    showWeekends: boolean;
    showWeekNumbers: boolean;
    use24HourClock: boolean;
    dayStartHour: number;
    dayEndHour: number;
    defaultCalendarId: string | null;
    defaultDurationMinutes: number;
    defaultVisibilite: string;
    defaultReminderMinutes: number | null;
    timezone: string;
    secondTimezone: string | null;
    /** Mode discret : le serveur n'envoie aucun montant. */
    discreetMode: boolean;
    /** Affiche le solde projeté sous chaque jour du mois. */
    showProjectedBalance?: boolean;
    /** Compte (publicId) sur lequel porte le solde projeté ; null : tous les comptes. */
    referenceAccountId?: string | null;
    /** Résumé du calendrier : aucun, chaque jour ou chaque semaine (premier jour de la semaine, 07:00). */
    digestFrequency?: CalendarDigestFrequency;
    /** Social : qui peut m'inviter (`nobody`, `friends`, `everyone`). */
    eventInvitesFrom?: CalendarInvitesFrom;
    /** Social : invitation d'un membre de la famille acceptée d'office. */
    autoAcceptFamilyInvites?: boolean;
    /** Social : invitations refusées gardées dans l'agenda. */
    showDeclinedEvents?: boolean;
};

export const CALENDAR_INVITES_FROM = ['nobody', 'friends', 'everyone'] as const;
export type CalendarInvitesFrom = (typeof CALENDAR_INVITES_FROM)[number];

export const CALENDAR_DIGEST_FREQUENCIES = ['none', 'daily', 'weekly'] as const;
export type CalendarDigestFrequency = (typeof CALENDAR_DIGEST_FREQUENCIES)[number];

/** Modification partielle. Chaîne vide pour `defaultCalendarId` ou `secondTimezone` : effacer. */
export type UpdateCalendarPreferencesPayload = {
    defaultView?: string;
    weekStartsOn?: number;
    showWeekends?: boolean;
    showWeekNumbers?: boolean;
    use24HourClock?: boolean;
    dayStartHour?: number;
    dayEndHour?: number;
    defaultCalendarId?: string;
    defaultDurationMinutes?: number;
    defaultVisibilite?: string;
    defaultReminderMinutes?: number;
    clearDefaultReminder?: boolean;
    timezone?: string;
    secondTimezone?: string;
    discreetMode?: boolean;
    showProjectedBalance?: boolean;
    /** Chaîne vide : tous les comptes. */
    referenceAccountId?: string;
    digestFrequency?: CalendarDigestFrequency;
    eventInvitesFrom?: CalendarInvitesFrom;
    autoAcceptFamilyInvites?: boolean;
    showDeclinedEvents?: boolean;
};

/** Solde projeté à la fin d'un jour (`GET /api/calendar/forecast`). */
export type CalendarForecastDay = { date: string; balance: number; delta: number; atRisk: boolean };

export type CalendarForecast = {
    currency: string | null;
    startBalance: number;
    minBalance: number | null;
    firstRiskDate: string | null;
    discreet: boolean;
    days: CalendarForecastDay[];
};

export type CalendarReminder = { beforeMinutes: number; canal: string };

/**
 * Événement saisi (`/api/calendar-events/{publicId}`). Horaire : `startUtc` / `endUtc` + `timezone` ;
 * journée entière : `startDate` / `endDate` (inclusives). `recurrenceRule` : RRULE sans préfixe.
 */
export type CalendarEvent = {
    publicId: string;
    calendarPublicId: string;
    title: string;
    description: string | null;
    lieu: string | null;
    isFullDay: boolean;
    startUtc: string | null;
    endUtc: string | null;
    timezone: string | null;
    startDate: string | null;
    endDate: string | null;
    recurrenceRule: string | null;
    visibilite: string;
    status: string;
    reminders: CalendarReminder[];
    /** Invités (organisateur compris s'il figure dans la table) ; absent en mode démo ancien. */
    participants?: CalendarParticipant[];
    rowVersion: number;
};

/** Réponse d'un participant : `invite` (en attente), `accepte`, `refuse`, `peutEtre`. */
export const CALENDAR_RSVP_STATUSES = ['accepte', 'peutEtre', 'refuse'] as const;
export type CalendarRsvpStatus = (typeof CALENDAR_RSVP_STATUSES)[number];

/** Participant d'un événement. `role` : organisateur, participant, payeur, beneficiaire, observateur. */
export type CalendarParticipant = {
    userPublicId: string | null;
    displayName: string | null;
    role: string;
    status: string;
    message: string | null;
    respondedAt: string | null;
    /** Invité sans compte (invitation par e-mail) : son adresse ; `userPublicId` et `displayName` sont alors nuls. */
    email?: string | null;
};

/** Créneau proposé dans un sondage de dates (heures UTC, ou jours pour une journée entière). */
export type CalendarPollOptionInput = {
    startUtc?: string | null;
    endUtc?: string | null;
    startDate?: string | null;
    endDate?: string | null;
};

export type CalendarPollAnswer = 'oui' | 'peutEtre' | 'non';
export const CALENDAR_POLL_ANSWERS: readonly CalendarPollAnswer[] = ['oui', 'peutEtre', 'non'];

export type CalendarPollOption = {
    publicId: string;
    startUtc: string | null;
    endUtc: string | null;
    startDate: string | null;
    endDate: string | null;
    yes: number;
    maybe: number;
    no: number;
    myAnswer: CalendarPollAnswer | null;
    votes: { userPublicId: string | null; displayName: string; answer: CalendarPollAnswer }[];
};

/** Sondage de dates d'un événement (`GET /api/calendar-events/{id}/poll`) ; sans créneau, aucun sondage ouvert. */
export type CalendarPoll = {
    isOrganizer: boolean;
    canVote: boolean;
    isFullDay: boolean;
    timezone: string | null;
    options: CalendarPollOption[];
};

/** Invitation vue par un invité sans compte depuis le lien de l'e-mail (`GET /api/calendar/guest-invitations/{token}`). */
export type CalendarGuestInvitation = {
    eventTitle: string;
    organizerName: string;
    isFullDay: boolean;
    startUtc: string | null;
    endUtc: string | null;
    startDate: string | null;
    endDate: string | null;
    timezone: string | null;
    location: string | null;
    isRecurring: boolean;
    status: string;
    isCanceled: boolean;
    /** Sondage de dates ouvert, avec les seules réponses de l'invité ; vide sans sondage ou après un refus. */
    pollOptions?: CalendarGuestPollOption[];
};

/** Créneau du sondage vu par un invité sans compte. */
export type CalendarGuestPollOption = {
    publicId: string;
    startUtc: string | null;
    endUtc: string | null;
    startDate: string | null;
    endDate: string | null;
    myAnswer: CalendarPollAnswer | null;
};

/** Participants + décompte (`GET /api/calendar-events/{id}/participants`). */
export type CalendarParticipantList = {
    items: CalendarParticipant[];
    accepted: number;
    declined: number;
    maybe: number;
    pending: number;
};

/** Invitation reçue (`GET /api/calendar/invitations`). */
export type CalendarInvitation = {
    eventPublicId: string;
    title: string;
    organizerName: string | null;
    isFullDay: boolean;
    startUtc: string | null;
    startDate: string | null;
    message: string | null;
    status: string;
};

/** Niveaux de partage d'un calendrier à un ami, du plus restreint au plus large. */
export const CALENDAR_SHARE_PERMISSIONS = ['freeBusy', 'read', 'write', 'manage'] as const;
export type CalendarSharePermission = (typeof CALENDAR_SHARE_PERMISSIONS)[number];

/** Partage d'un calendrier (`GET /api/calendars/{id}/shares`). */
export type CalendarShare = { userPublicId: string; displayName: string; permission: string };

/** Niveaux d'un partage à la famille (la gestion reste individuelle). */
export const CALENDAR_FAMILY_SHARE_PERMISSIONS = ['freeBusy', 'read', 'write'] as const;

/** Partage d'un calendrier personnel à la famille. */
export type CalendarFamilyShare = { familyName: string; permission: string };

/** `GET /api/calendars/{id}/shares`. */
export type CalendarShareList = { items: CalendarShare[]; family?: CalendarFamilyShare | null };

export type CreateCalendarEventPayload = {
    calendarPublicId: string | null;
    title: string;
    isFullDay: boolean;
    startUtc?: string;
    endUtc?: string;
    timezone?: string;
    startDate?: string;
    endDate?: string;
    description?: string;
    lieu?: string;
    recurrenceRule?: string;
    /** Absent : rappel par défaut des réglages ; `[]` : aucun rappel. */
    reminders?: CalendarReminder[];
    /** Budget facultatif, créé avec l'événement (la saisie invalide refuse tout). */
    budget?: SetCalendarEventBudgetPayload;
};

/** Portée d'une modification ou d'une suppression sur un événement récurrent. */
export type CalendarEventScope = 'series' | 'occurrence' | 'following';

/** Modification partielle : champs absents inchangés, chaîne vide = effacer (description, lieu, règle). */
export type UpdateCalendarEventPayload = {
    rowVersion: number;
    title?: string;
    description?: string;
    lieu?: string;
    startUtc?: string;
    endUtc?: string;
    timezone?: string;
    startDate?: string;
    endDate?: string;
    recurrenceRule?: string;
    reminders?: CalendarReminder[];
    scope: CalendarEventScope;
    occurrenceStart?: string;
};

export type CalendarOccurrencesQuery = {
    /** `yyyy-MM-dd`, inclus. */
    from: string;
    /** `yyyy-MM-dd`, inclus. */
    to: string;
    q?: string;
    /** Couches séparées par des virgules (`events`, clés de source) ; absent = toutes les couches activées. */
    layers?: string;
};

export const CALENDAR_DISPLAY_MODES = ['detailed', 'dailyTotal', 'markerOnly'] as const;
export type CalendarDisplayMode = (typeof CALENDAR_DISPLAY_MODES)[number];
export const CALENDAR_PROFILES = ['minimal', 'equilibre', 'complet'] as const;
export type CalendarProfile = (typeof CALENDAR_PROFILES)[number];

/** Réglage effectif d'une source (`GET /api/calendar/sources`). */
export type CalendarSourceSetting = {
    key: string;
    label: string;
    color: string;
    isEnabled: boolean;
    displayMode: CalendarDisplayMode;
    minAmount: number | null;
    /** Réglé à la main (différent des valeurs du profil). */
    isCustom: boolean;
    includeInFeed: boolean;
    shareWithFamily: boolean;
    /** Minutes avant 08:00 le jour de l'échéance ; null = aucun rappel. */
    reminderMinutes?: number | null;
    /** Comptes (publicId) retenus ; absent ou vide = tous. */
    accountIds?: string[] | null;
    /** Catégories (publicId) retenues ; absent ou vide = toutes. */
    categoryIds?: string[] | null;
};

/** `profileChosen` : faux tant que l'utilisateur n'a jamais choisi de profil (absent en mode démo). */
export type CalendarSourceList = { profile: CalendarProfile; items: CalendarSourceSetting[]; profileChosen?: boolean };

export type UpdateCalendarSourcePayload = {
    isEnabled?: boolean;
    displayMode?: CalendarDisplayMode;
    minAmount?: number;
    clearMinAmount?: boolean;
    reminderMinutes?: number;
    clearReminder?: boolean;
    /** Liste vide : retirer le filtre. */
    accountIds?: string[];
    categoryIds?: string[];
    includeInFeed?: boolean;
    shareWithFamily?: boolean;
};

/** Flux d'abonnement `.ics` (`GET /api/calendar/feeds`) ; le jeton n'est jamais relisible. */
export type CalendarFeed = {
    publicId: string;
    name: string;
    showAmounts: boolean;
    createdAt: string;
    lastUsedAt: string | null;
    revokedAt: string | null;
    /** Jours passés couverts (0 à 90, 7 par défaut). */
    pastDays?: number;
    /** Jours à venir couverts (30 à 730, 358 par défaut). */
    futureDays?: number;
};

/** Flux créé : `token` et `feedPath` ne sont renvoyés qu'une fois. */
export type CreatedCalendarFeed = { feed: CalendarFeed; token: string; feedPath: string };

/**
 * Abonnement entrant (`GET /api/calendar/subscriptions`) : flux ICS externe (`ics`) ou jours fériés d'un canton (`holidays`).
 * `calendarId` = identifiant public de son calendrier en lecture seule ; l'URL n'est jamais relue (seul `host`).
 */
export type CalendarSubscription = {
    calendarId: string;
    kind: 'ics' | 'holidays';
    name: string;
    host: string | null;
    canton: string | null;
    color: string | null;
    refreshMinutes: number;
    isEnabled: boolean;
    lastFetchedAt: string | null;
    lastError: string | null;
    eventCount: number;
    createdAt: string;
};

export type CreateCalendarSubscriptionPayload = {
    kind: 'ics' | 'holidays';
    name?: string;
    url?: string;
    canton?: string;
    color?: string | null;
    refreshMinutes?: number;
};

export type UpdateCalendarSubscriptionPayload = {
    name?: string;
    color?: string;
    refreshMinutes?: number;
    isEnabled?: boolean;
};

/** Bilan d'un import `.ics` (`POST /api/calendars/{id}/ics/import`) : UID déjà connus ignorés. */
export type CalendarIcsImportResult = { created: number; skipped: number; errors: string[] };

/** Élément d'une source masqué par l'utilisateur (`GET /api/calendar/exclusions`). */
export type CalendarSourceExclusion = { sourceKey: string; entityPublicId: string; label: string };

export const CALENDAR_BUDGET_TYPES = ['vacances', 'demenagement', 'naissance', 'mariage', 'achatImportant', 'projet', 'other'] as const;
export type CalendarBudgetType = (typeof CALENDAR_BUDGET_TYPES)[number];

/** Transaction rattachée ou suggérée ; montant positif pour une dépense, négatif pour un remboursement. */
export type CalendarBudgetTransaction = {
    publicId: string;
    label: string;
    operationDate: string;
    amount: number;
    currency: string;
    transactionType: string;
    /** Poste du budget ; nul ou absent : hors poste (ou suggestion). */
    linePublicId?: string | null;
};

/** Prévu / réel d'un poste du budget (transport, logement…). */
export type CalendarBudgetLine = {
    publicId: string;
    label: string;
    plannedAmount: number;
    spent: number;
    remaining: number;
    percent: number | null;
    exceeded: boolean;
    count: number;
    /** Presque atteint (calculé par l'API) : au moins le seuil d'alerte de l'utilisateur (`budgetAlertThreshold`, 80 % par défaut) sans dépasser le prévu. */
    warning?: boolean;
    /** Catégorie de dépense du poste (sous-catégories comprises) : les dépenses rattachées s'y classent seules. */
    categoryPublicId?: string | null;
    /** Autres catégories classées dans le poste. */
    extraCategoryPublicIds?: string[] | null;
    /** Seuil d'alerte propre au poste (50 à 100 %) ; nul : celui de l'utilisateur. */
    warningThreshold?: number | null;
};

/** Événement à budget proposé pour une dépense : période (dates locales), rattachement en cours et poste. */
export type CalendarTransactionBudgetEvent = {
    eventPublicId: string;
    title: string;
    from: string;
    to: string;
    currency: string;
    attached: boolean;
    linePublicId?: string | null;
    lineLabel?: string | null;
};

/** Saisie d'un poste : libellé, montant prévu, catégorie de classement automatique (facultative). */
export type CalendarBudgetLineInput = {
    label: string;
    plannedAmount: number;
    categoryPublicId?: string | null;
    extraCategoryPublicIds?: string[];
    warningThreshold?: number | null;
};

/** Prévu / réel d'un événement (`GET /api/calendar-events/{id}/budget`). */
export type CalendarEventBudget = {
    eventType: string;
    plannedBudget: number;
    currency: string;
    notes: string | null;
    spent: number;
    remaining: number;
    percent: number | null;
    exceeded: boolean;
    transactions: CalendarBudgetTransaction[];
    lines?: CalendarBudgetLine[];
    /** Dépensé hors poste. */
    unassignedSpent?: number;
    /** La somme des postes dépasse le budget prévu. */
    linesExceedPlanned?: boolean;
    /** Presque atteint (calculé par l'API) : au moins le seuil d'alerte de l'utilisateur (`budgetAlertThreshold`, 80 % par défaut) sans dépasser le prévu. */
    warning?: boolean;
};

/** Rôles attribuables pour le partage des frais (`organisateur` ne l'est pas). */
export const CALENDAR_SPLIT_ROLES = ['participant', 'payeur', 'beneficiaire', 'observateur'] as const;
export type CalendarSplitRole = (typeof CALENDAR_SPLIT_ROLES)[number];

/** Personne du partage. `role` null : n'est plus participant mais garde une dette liée. `outstanding` positif : on lui doit. */
export type CalendarSplitPerson = {
    userPublicId: string;
    displayName: string;
    role: string | null;
    sharesCost: boolean;
    paid: number;
    share: number;
    balance: number;
    outstanding: number;
    /** Part choisie par l'organisateur ; les deux nuls : part égale du reste. */
    sharePercent?: number | null;
    shareFixedAmount?: number | null;
};

/** Mode de part d'un invité dans le partage des frais. */
export type CalendarSplitShareMode = 'equal' | 'percent' | 'fixed';

/** Remboursement proposé ; `blockedReason` : `notCreditor` ou `notFriend` (ni ami ni membre du foyer) quand `canCreate` est faux. */
export type CalendarSplitTransfer = {
    fromUserPublicId: string;
    fromName: string;
    toUserPublicId: string;
    toName: string;
    amount: number;
    canCreate: boolean;
    blockedReason: string | null;
};

export type CalendarSplitDebt = {
    publicId: string;
    debtorUserPublicId: string;
    creditorUserPublicId: string;
    amount: number;
    repaidAmount: number;
    currency: string;
    status: string;
};

/**
 * Partage des frais (`GET /api/calendar-events/{id}/budget/split`) : parts choisies d'abord, le reste à parts égales.
 * `sharesExceedTotal` : les parts choisies dépassent le total et ont été réduites en proportion.
 */
export type CalendarBudgetSplit = {
    currency: string;
    total: number;
    people: CalendarSplitPerson[];
    transfers: CalendarSplitTransfer[];
    debts: CalendarSplitDebt[];
    sharesExceedTotal?: boolean;
};

/** Objectif d'épargne dédié (`goal` null sans objectif) et proposition ; `suggestedTargetDate` null si l'événement a commencé. */
export type CalendarEventSavingsGoal = {
    goal: SavingsGoal | null;
    currency: string;
    suggestedTarget: number;
    suggestedTargetDate: string | null;
    monthsLeft: number | null;
    monthlyNeeded: number | null;
};

export type SetCalendarEventBudgetPayload = { eventType: string; plannedBudget: number; currency?: string; notes?: string };

/** Un jour de la vue Année : éléments, total sortant et entrant (devise de la réponse). */
export type CalendarYearDay = { date: string; count: number; outgoing: number; incoming: number };

/** `GET /api/calendar/year` : jours ayant au moins un élément ; `maxOutgoing` sert d'échelle à la carte de chaleur. */
/** `POST /api/calendar/free-slots` : créneaux libres du demandeur et des participants ayant partagé leurs disponibilités. */
export type CalendarFreeSlotsRequest = {
    fromUtc: string;
    toUtc: string;
    durationMinutes: number;
    participantPublicIds: string[];
    dayStartHour?: number | null;
    dayEndHour?: number | null;
    /** Vrai : une journée entière (vacances, déménagement…) rend la journée occupée. */
    fullDayBusy?: boolean;
};

export type CalendarFreeSlot = { startUtc: string; endUtc: string };

export type CalendarFreeSlotsResult = {
    slots: CalendarFreeSlot[];
    consideredParticipants: string[];
    /** Participants sans partage libre / occupé : leurs disponibilités ne sont pas connues. */
    notShared: string[];
};

export type CalendarYear = {
    year: number;
    currency: string | null;
    maxOutgoing: number;
    otherCurrencies: string[];
    days: CalendarYearDay[];
};
