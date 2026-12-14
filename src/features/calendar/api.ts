import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import type {
    CalendarGuestInvitation,
    CalendarPoll,
    CalendarPollAnswer,
    CalendarPollOptionInput,
    CalendarFreeSlotsRequest,
    CalendarFreeSlotsResult,
    CalendarEvent,
    CalendarBudgetTransaction,
    CalendarBudgetLineInput,
    CalendarTransactionBudgetEvent,
    CalendarEventBudget,
    CalendarBudgetSplit,
    CalendarEventSavingsGoal,
    CalendarSplitRole,
    SetCalendarEventBudgetPayload,
    CalendarForecast,
    CalendarYear,
    CalendarEventScope,
    CalendarInfo,
    CalendarInvitation,
    CalendarParticipantList,
    CalendarRsvpStatus,
    CalendarFamilyShare,
    CalendarList,
    CalendarShare,
    CalendarShareList,
    CalendarOccurrencesQuery,
    CalendarOccurrencesResult,
    CalendarPreferences,
    CalendarSourceExclusion,
    CalendarProfile,
    CalendarFeed,
    CalendarSubscription,
    CreateCalendarSubscriptionPayload,
    UpdateCalendarSubscriptionPayload,
    CalendarIcsImportResult,
    CalendarSourceList,
    CreatedCalendarFeed,
    CalendarSourceSetting,
    UpdateCalendarSourcePayload,
    CreateCalendarEventPayload,
    UpdateCalendarPreferencesPayload,
    UpdateCalendarEventPayload
} from '@/features/calendar/types';

export const calendarApi = {
    occurrences(query: CalendarOccurrencesQuery) {
        const params = new URLSearchParams({ from: query.from, to: query.to });
        if (query.q?.trim()) params.set('q', query.q.trim());
        if (query.layers) params.set('layers', query.layers);
        return fetchWrapper.get(`/api/calendar/occurrences?${params.toString()}`) as Promise<CalendarOccurrencesResult>;
    },

    forecast(from: string, to: string) {
        return fetchWrapper.get(`/api/calendar/forecast?${new URLSearchParams({ from, to }).toString()}`) as Promise<CalendarForecast>;
    },

    /** Vue Année : jours ayant au moins un élément, montants dans une seule devise. */
    year(year: number, layers?: string) {
        const params = new URLSearchParams({ year: String(year) });
        if (layers !== undefined) params.set('layers', layers);
        return fetchWrapper.get(`/api/calendar/year?${params.toString()}`) as Promise<CalendarYear>;
    },

    /** Créneau commun : créneaux libres pour soi et les participants qui ont partagé leurs disponibilités. */
    freeSlots(body: CalendarFreeSlotsRequest) {
        return fetchWrapper.post('/api/calendar/free-slots', body) as Promise<CalendarFreeSlotsResult>;
    },

    calendars() {
        return fetchWrapper.get('/api/calendars') as Promise<CalendarList>;
    },

    /** Calendrier Famille : `calendarType: 'famille'` (membre actif, 10 au plus). */
    createCalendar(payload: { name: string; calendarType?: string; color?: string | null }) {
        return fetchWrapper.post('/api/calendars', payload) as Promise<CalendarInfo>;
    },

    preferences() {
        return fetchWrapper.get('/api/calendar/preferences') as Promise<CalendarPreferences>;
    },

    updatePreferences(payload: UpdateCalendarPreferencesPayload) {
        return fetchWrapper.patch('/api/calendar/preferences', payload) as Promise<CalendarPreferences>;
    },

    sources() {
        return fetchWrapper.get('/api/calendar/sources') as Promise<CalendarSourceList>;
    },

    updateSource(key: string, payload: UpdateCalendarSourcePayload) {
        return fetchWrapper.patch(`/api/calendar/sources/${encodeURIComponent(key)}`, payload) as Promise<CalendarSourceSetting>;
    },

    setSourceProfile(profile: CalendarProfile) {
        return fetchWrapper.put('/api/calendar/sources/profile', { profile }) as Promise<CalendarSourceList>;
    },

    /** Calendrier en `.ics` (propriétaire ou calendrier Famille). */
    exportCalendarIcs(calendarPublicId: string) {
        return fetchWrapper.getBlob(`/api/calendars/${encodeURIComponent(calendarPublicId)}/ics`);
    },

    /** Événement en `.ics` (organisateur ou invité). */
    exportEventIcs(eventPublicId: string) {
        return fetchWrapper.getBlob(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/ics`);
    },

    /** Importe le texte d'un `.ics` (1 Mo, 500 événements au plus). */
    importIcs(calendarPublicId: string, ics: string) {
        return fetchWrapper.post(`/api/calendars/${encodeURIComponent(calendarPublicId)}/ics/import`, {
            ics
        }) as Promise<CalendarIcsImportResult>;
    },

    feeds() {
        return fetchWrapper.get('/api/calendar/feeds') as Promise<{ items: CalendarFeed[] }>;
    },

    createFeed(payload: { name?: string; showAmounts: boolean }) {
        return fetchWrapper.post('/api/calendar/feeds', payload) as Promise<CreatedCalendarFeed>;
    },

    /** Fenêtre couverte par un flux actif (l'adresse ne change pas). */
    updateFeed(publicId: string, payload: { pastDays?: number; futureDays?: number }) {
        return fetchWrapper.patch(`/api/calendar/feeds/${encodeURIComponent(publicId)}`, payload) as Promise<CalendarFeed>;
    },

    revokeFeed(publicId: string) {
        return fetchWrapper.delete(`/api/calendar/feeds/${encodeURIComponent(publicId)}`) as Promise<void>;
    },

    subscriptions() {
        return fetchWrapper.get('/api/calendar/subscriptions') as Promise<{ items: CalendarSubscription[] }>;
    },

    /** S'abonne : le flux est récupéré tout de suite par le serveur (refusé s'il est injoignable ou illisible). */
    createSubscription(payload: CreateCalendarSubscriptionPayload) {
        return fetchWrapper.post('/api/calendar/subscriptions', payload) as Promise<CalendarSubscription>;
    },

    updateSubscription(calendarId: string, payload: UpdateCalendarSubscriptionPayload) {
        return fetchWrapper.patch(
            `/api/calendar/subscriptions/${encodeURIComponent(calendarId)}`,
            payload
        ) as Promise<CalendarSubscription>;
    },

    /** Actualise tout de suite (au plus une fois par minute) ; un échec revient dans `lastError`. */
    refreshSubscription(calendarId: string) {
        return fetchWrapper.post(
            `/api/calendar/subscriptions/${encodeURIComponent(calendarId)}/refresh`,
            {}
        ) as Promise<CalendarSubscription>;
    },

    deleteSubscription(calendarId: string) {
        return fetchWrapper.delete(`/api/calendar/subscriptions/${encodeURIComponent(calendarId)}`) as Promise<void>;
    },

    exclusions() {
        return fetchWrapper.get('/api/calendar/exclusions') as Promise<{ items: CalendarSourceExclusion[] }>;
    },

    exclude(sourceKey: string, entityPublicId: string) {
        return fetchWrapper.post('/api/calendar/exclusions', { sourceKey, entityPublicId }) as Promise<CalendarSourceExclusion>;
    },

    /** Supprime l'événement ancré d'une journée s'il est resté vide (aucune note, aucun invité, aucun rappel). */
    releaseAnchor(sourceKey: string, entityPublicId: string, date: string) {
        return fetchWrapper.post(`/api/calendar/sources/${encodeURIComponent(sourceKey)}/anchor/release`, {
            entityPublicId,
            date
        }) as Promise<void>;
    },

    /** Événement d'une journée ancré sur une occurrence de source (créé au besoin) : note, rappel, invités. */
    anchor(sourceKey: string, entityPublicId: string, date: string) {
        return fetchWrapper.post(`/api/calendar/sources/${encodeURIComponent(sourceKey)}/anchor`, {
            entityPublicId,
            date
        }) as Promise<CalendarEvent>;
    },

    include(sourceKey: string, entityPublicId: string) {
        return fetchWrapper.delete(
            `/api/calendar/exclusions/${encodeURIComponent(sourceKey)}/${encodeURIComponent(entityPublicId)}`
        ) as Promise<void>;
    },

    getEvent(publicId: string) {
        return fetchWrapper.get(`/api/calendar-events/${encodeURIComponent(publicId)}`) as Promise<CalendarEvent>;
    },

    createEvent(payload: CreateCalendarEventPayload) {
        return fetchWrapper.post('/api/calendar-events', payload) as Promise<CalendarEvent>;
    },

    updateEvent(publicId: string, payload: UpdateCalendarEventPayload) {
        return fetchWrapper.patch(`/api/calendar-events/${encodeURIComponent(publicId)}`, payload) as Promise<CalendarEvent>;
    },

    deleteEvent(publicId: string, rowVersion: number, scope: CalendarEventScope, occurrenceStart?: string) {
        const params = new URLSearchParams({ rowVersion: String(rowVersion), scope });
        if (occurrenceStart) params.set('occurrenceStart', occurrenceStart);
        return fetchWrapper.delete(`/api/calendar-events/${encodeURIComponent(publicId)}?${params.toString()}`) as Promise<void>;
    },

    eventBudget(eventPublicId: string) {
        return fetchWrapper.get(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget`) as Promise<CalendarEventBudget>;
    },

    setEventBudget(eventPublicId: string, payload: SetCalendarEventBudgetPayload) {
        return fetchWrapper.put(
            `/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget`,
            payload
        ) as Promise<CalendarEventBudget>;
    },

    deleteEventBudget(eventPublicId: string) {
        return fetchWrapper.delete(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget`) as Promise<void>;
    },

    attachBudgetTransaction(eventPublicId: string, transactionPublicId: string, linePublicId?: string | null) {
        return fetchWrapper.post(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/transactions`, {
            transactionPublicId,
            ...(linePublicId ? { linePublicId } : {})
        }) as Promise<CalendarEventBudget>;
    },

    /** Classe une dépense rattachée dans un poste (`null` : hors poste). */
    setBudgetTransactionLine(eventPublicId: string, transactionPublicId: string, linePublicId: string | null) {
        return fetchWrapper.put(
            `/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/transactions/${encodeURIComponent(transactionPublicId)}/line`,
            { linePublicId }
        ) as Promise<CalendarEventBudget>;
    },

    addBudgetLine(eventPublicId: string, line: CalendarBudgetLineInput) {
        return fetchWrapper.post(
            `/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/lines`,
            line
        ) as Promise<CalendarEventBudget>;
    },

    updateBudgetLine(eventPublicId: string, linePublicId: string, line: CalendarBudgetLineInput) {
        return fetchWrapper.put(
            `/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/lines/${encodeURIComponent(linePublicId)}`,
            line
        ) as Promise<CalendarEventBudget>;
    },

    deleteBudgetLine(eventPublicId: string, linePublicId: string) {
        return fetchWrapper.delete(
            `/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/lines/${encodeURIComponent(linePublicId)}`
        ) as Promise<CalendarEventBudget>;
    },

    /** Événements à budget d'une dépense : rattachés, puis ceux dont la période couvre sa date. */
    transactionBudgetEvents(transactionPublicId: string) {
        return fetchWrapper.get(`/api/calendar/transactions/${encodeURIComponent(transactionPublicId)}/budget-events`) as Promise<{
            items: CalendarTransactionBudgetEvent[];
        }>;
    },

    detachBudgetTransaction(eventPublicId: string, transactionPublicId: string) {
        return fetchWrapper.delete(
            `/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/transactions/${encodeURIComponent(transactionPublicId)}`
        ) as Promise<CalendarEventBudget>;
    },

    participants(eventPublicId: string) {
        return fetchWrapper.get(
            `/api/calendar-events/${encodeURIComponent(eventPublicId)}/participants`
        ) as Promise<CalendarParticipantList>;
    },

    invite(eventPublicId: string, userPublicId: string, message?: string) {
        return fetchWrapper.post(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/participants`, {
            userPublicId,
            ...(message?.trim() ? { message: message.trim() } : {})
        }) as Promise<CalendarParticipantList>;
    },

    poll(eventPublicId: string) {
        return fetchWrapper.get(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/poll`) as Promise<CalendarPoll>;
    },

    savePoll(eventPublicId: string, options: CalendarPollOptionInput[]) {
        return fetchWrapper.put(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/poll`, { options }) as Promise<CalendarPoll>;
    },

    votePoll(eventPublicId: string, votes: { optionPublicId: string; answer: CalendarPollAnswer }[]) {
        return fetchWrapper.put(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/poll/votes`, { votes }) as Promise<CalendarPoll>;
    },

    closePoll(eventPublicId: string, optionPublicId: string) {
        return fetchWrapper.post(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/poll/close`, {
            optionPublicId
        }) as Promise<CalendarPoll>;
    },

    deletePoll(eventPublicId: string) {
        return fetchWrapper.delete(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/poll`) as Promise<void>;
    },

    /** Invite une personne sans compte : e-mail avec fichier .ics et lien de réponse. */
    inviteEmail(eventPublicId: string, email: string, message?: string) {
        return fetchWrapper.post(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/participants`, {
            userPublicId: null,
            email: email.trim(),
            ...(message?.trim() ? { message: message.trim() } : {})
        }) as Promise<CalendarParticipantList>;
    },

    /** Invitation d'un invité sans compte, lue par le jeton du lien (sans connexion). */
    guestInvitation(token: string) {
        return fetchWrapper.get(`/api/calendar/guest-invitations/${encodeURIComponent(token)}`) as Promise<CalendarGuestInvitation>;
    },

    /** Disponibilités de l'invité sans compte pour le sondage de dates ouvert. */
    voteGuestPoll(token: string, votes: { optionPublicId: string; answer: CalendarPollAnswer }[]) {
        return fetchWrapper.put(`/api/calendar/guest-invitations/${encodeURIComponent(token)}/poll`, {
            votes
        }) as Promise<CalendarGuestInvitation>;
    },

    respondGuestInvitation(token: string, status: CalendarRsvpStatus) {
        return fetchWrapper.put(`/api/calendar/guest-invitations/${encodeURIComponent(token)}/response`, {
            status
        }) as Promise<CalendarGuestInvitation>;
    },

    /** Retire un invité : identifiant public, ou adresse e-mail d'un invité sans compte. */
    removeParticipant(eventPublicId: string, userPublicId: string) {
        return fetchWrapper.delete(
            `/api/calendar-events/${encodeURIComponent(eventPublicId)}/participants/${encodeURIComponent(userPublicId)}`
        ) as Promise<void>;
    },

    respond(eventPublicId: string, status: CalendarRsvpStatus, commentaire?: string) {
        return fetchWrapper.put(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/response`, {
            status,
            ...(commentaire?.trim() ? { commentaire: commentaire.trim() } : {})
        }) as Promise<CalendarParticipantList>;
    },

    /** Invitations reçues ; par défaut celles en attente de réponse. */
    invitations(pendingOnly = true) {
        return fetchWrapper.get(`/api/calendar/invitations?pendingOnly=${pendingOnly}`) as Promise<{ items: CalendarInvitation[] }>;
    },

    shares(calendarPublicId: string) {
        return fetchWrapper.get(`/api/calendars/${encodeURIComponent(calendarPublicId)}/shares`) as Promise<CalendarShareList>;
    },

    /** Partage à un ami, ou change le niveau d'un partage existant. */
    share(calendarPublicId: string, userPublicId: string, permission: string) {
        return fetchWrapper.put(`/api/calendars/${encodeURIComponent(calendarPublicId)}/shares/${encodeURIComponent(userPublicId)}`, {
            permission
        }) as Promise<CalendarShare>;
    },

    unshare(calendarPublicId: string, userPublicId: string) {
        return fetchWrapper.delete(
            `/api/calendars/${encodeURIComponent(calendarPublicId)}/shares/${encodeURIComponent(userPublicId)}`
        ) as Promise<void>;
    },

    /** Le destinataire quitte un calendrier partagé. */
    shareWithFamily(calendarPublicId: string, permission: string) {
        return fetchWrapper.put(`/api/calendars/${encodeURIComponent(calendarPublicId)}/shares/family`, {
            permission
        }) as Promise<CalendarFamilyShare>;
    },

    unshareFamily(calendarPublicId: string) {
        return fetchWrapper.delete(`/api/calendars/${encodeURIComponent(calendarPublicId)}/shares/family`) as Promise<void>;
    },

    leaveShare(calendarPublicId: string) {
        return fetchWrapper.post(`/api/calendars/${encodeURIComponent(calendarPublicId)}/shares/leave`, {}) as Promise<void>;
    },

    /** Réglages du destinataire : couleur (vide = celle du propriétaire), masquage. */
    updateMyShare(calendarPublicId: string, payload: { color?: string; isHidden?: boolean }) {
        return fetchWrapper.patch(`/api/calendars/${encodeURIComponent(calendarPublicId)}/shares/me`, payload) as Promise<CalendarInfo>;
    },

    budgetSplit(eventPublicId: string) {
        return fetchWrapper.get(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/split`) as Promise<CalendarBudgetSplit>;
    },

    /** Crée les dettes partagées dues à l'appelant ; échéance optionnelle (`yyyy-MM-dd`). */
    createSplitDebts(eventPublicId: string, dueDate?: string) {
        return fetchWrapper.post(
            `/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/split/debts`,
            dueDate ? { dueDate } : {}
        ) as Promise<CalendarBudgetSplit>;
    },

    /** Part d'un invité : pourcentage ou montant fixe ; `{}` revient à la part égale. */
    setSplitShare(eventPublicId: string, userPublicId: string, share: { percent?: number; fixedAmount?: number }) {
        return fetchWrapper.put(
            `/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/split/shares/${encodeURIComponent(userPublicId)}`,
            share
        ) as Promise<CalendarBudgetSplit>;
    },

    setParticipantRole(eventPublicId: string, userPublicId: string, role: CalendarSplitRole) {
        return fetchWrapper.put(
            `/api/calendar-events/${encodeURIComponent(eventPublicId)}/participants/${encodeURIComponent(userPublicId)}/role`,
            { role }
        ) as Promise<CalendarParticipantList>;
    },

    eventSavingsGoal(eventPublicId: string) {
        return fetchWrapper.get(
            `/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/savings-goal`
        ) as Promise<CalendarEventSavingsGoal>;
    },

    /** Crée un objectif dédié ; sans valeur, la proposition du serveur (budget prévu, veille du début). */
    createEventSavingsGoal(eventPublicId: string, payload: { name?: string; targetAmount?: number; targetDate?: string } = {}) {
        return fetchWrapper.post(
            `/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/savings-goal`,
            payload
        ) as Promise<CalendarEventSavingsGoal>;
    },

    linkEventSavingsGoal(eventPublicId: string, goalPublicId: string) {
        return fetchWrapper.put(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/savings-goal`, {
            goalPublicId
        }) as Promise<CalendarEventSavingsGoal>;
    },

    unlinkEventSavingsGoal(eventPublicId: string) {
        return fetchWrapper.delete(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/savings-goal`) as Promise<void>;
    },

    /** Bilan PDF de l'événement. */
    budgetReportPdf(eventPublicId: string) {
        return fetchWrapper.getBlob(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/report.pdf`);
    },

    budgetSuggestions(eventPublicId: string) {
        return fetchWrapper.get(`/api/calendar-events/${encodeURIComponent(eventPublicId)}/budget/suggestions`) as Promise<{
            items: CalendarBudgetTransaction[];
        }>;
    }
};
