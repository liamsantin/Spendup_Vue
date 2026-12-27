<script setup lang="ts">
/**
 * Calendrier : navigation, vues Jour, Semaine, Mois, Agenda et Année, formulaire d'événement. Charge les occurrences de la
 * période affichée (en vue Mois, toute la grille, jours des mois voisins compris) ; en mode démo, la même requête
 * est servie par `features/demo/calendar.ts`.
 *
 * Affichage pleine page (le titre de page est replié par AppCalendarPage) : les vues se choisissent dans la barre,
 * le détail d'un jour du Mois s'ouvre dans un panneau flottant (Échap le ferme).
 *
 * Raccourcis : `T` aujourd'hui, `J` / `K` période précédente / suivante, `C` nouvel événement, `1` à `5` les vues.
 */
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, SettingsIcon, XIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import { useCreateFromQuery } from '@/components/shared/board/useCreateFromQuery';
import AppDropdownFilter from '@/components/shared/dropdown-filter/AppDropdownFilter.vue';
import CalendarAgendaList from '@/features/calendar/components/agenda/CalendarAgendaList.vue';
import CalendarMonthGrid from '@/features/calendar/components/month/CalendarMonthGrid.vue';
import { calendarApi } from '@/features/calendar/api';
import { CALENDAR_PAY_KEY } from '@/features/calendar/pay';
import { recurringExpensesApi, recurringIncomesApi } from '@/features/recurring-payments/api';
import RecurringDueConfirmModal from '@/features/recurring-payments/components/modals/RecurringDueConfirmModal.vue';
import { isDueOpen } from '@/features/recurring-payments/format';
import type { RecurringDue, RecurringKind } from '@/features/recurring-payments/types';
import CalendarDayModal from '@/features/calendar/components/modals/CalendarDayModal.vue';
import CalendarEventFormModal from '@/features/calendar/components/modals/CalendarEventFormModal.vue';
import CalendarProfileModal from '@/features/calendar/components/modals/CalendarProfileModal.vue';
import CalendarEventScopeDialog from '@/features/calendar/components/modals/CalendarEventScopeDialog.vue';
import CalendarLayersPanel from '@/features/calendar/components/side/CalendarLayersPanel.vue';
import CalendarDayPanel from '@/features/calendar/components/side/CalendarDayPanel.vue';
import CalendarInvitations from '@/features/calendar/components/side/CalendarInvitations.vue';
import CalendarTimeGrid from '@/features/calendar/components/week/CalendarTimeGrid.vue';
import CalendarYearGrid from '@/features/calendar/components/year/CalendarYearGrid.vue';
import { useCalendarOccurrences } from '@/features/calendar/composables/useCalendarOccurrences';
import { useCalendarPreferences } from '@/features/calendar/composables/useCalendarPreferences';
import { addDaysYmd, monthGrid, parseYmd, visibleDays, weekDays, ymdOf } from '@/features/calendar/dates';
import {
    CALENDAR_LAYER_KEYS,
    EVENTS_LAYER,
    countByLayer,
    filterByLayers,
    loadSeenSources,
    newSourceKeys,
    saveSeenSources,
    takeLegacyHiddenLayers,
    yearLayersParam,
    type YearAmounts
} from '@/features/calendar/layers';
import { groupByDay } from '@/features/calendar/occurrences';
import { buildUpdateEventPayload, eventToFormFields, occurrenceStartOf } from '@/features/calendar/payload';
import {
    CALENDAR_VIEWS,
    type CalendarEvent,
    type CalendarForecast,
    type CalendarEventScope,
    type CalendarOccurrence,
    type CalendarProfile,
    type CalendarSourceList,
    type CalendarViewMode,
    type CalendarYear
} from '@/features/calendar/types';
import type { PlacedSpan } from '@/features/calendar/timegrid';
import { SETTINGS_PATHS } from '@/features/user-settings/settings-paths';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';
import { useTodayYmd } from '@/utils/helpers/today';
import { AppError } from '@/utils/errors/app-error';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';

/** L'agenda charge 30 jours de plus à chaque fois, jusqu'à un an (fenêtre maximale de l'API). */
const AGENDA_STEP_DAYS = 30;
const AGENDA_MAX_DAYS = 365;

const view = defineModel<CalendarViewMode>('view', { required: true });
/** Mois (bureau) : détail du jour dans un panneau flottant, ouvert au clic sur un jour. */
const dayOpen = ref(false);

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const { preferences, load: loadPreferences } = useCalendarPreferences();
const userSettings = useUserSettingsStore();

/** « Aujourd'hui » dans le fuseau des réglages (pas celui du navigateur), recalculé après minuit. */
const todayYmd = useTodayYmd(() => userSettings.current.timezone);
const selected = ref(todayYmd.value);
const agendaSpan = ref(AGENDA_STEP_DAYS);

const weekStartsOn = computed(() => preferences.value?.weekStartsOn ?? 1);
const showWeekends = computed(() => preferences.value?.showWeekends ?? true);
const showWeekNumbers = computed(() => preferences.value?.showWeekNumbers ?? false);
const hour24 = computed(() => preferences.value?.use24HourClock ?? true);
const dayStartHour = computed(() => preferences.value?.dayStartHour ?? 7);
const dayEndHour = computed(() => preferences.value?.dayEndHour ?? 22);
const defaultDuration = computed(() => preferences.value?.defaultDurationMinutes ?? 60);
const secondTimezone = computed(() => preferences.value?.secondTimezone ?? null);

const year = computed(() => Number(selected.value.slice(0, 4)));
const month = computed(() => Number(selected.value.slice(5, 7)) - 1);
const grid = computed(() => monthGrid(year.value, month.value, weekStartsOn.value));
const monthDays = computed(() => visibleDays(grid.value.days, showWeekends.value));
const monthColumns = computed(() => (showWeekends.value ? 7 : 5));
const week = computed(() => visibleDays(weekDays(selected.value, weekStartsOn.value), showWeekends.value));

function openSettings() {
    const base = route.path.startsWith('/demo') ? '/demo' : '/app';
    void router.push(`${base}${SETTINGS_PATHS.calendar.slice('/app'.length)}`);
}

const range = computed(() => {
    switch (view.value) {
        case 'day':
            return { from: selected.value, to: selected.value };
        case 'week':
            return { from: week.value[0], to: week.value[week.value.length - 1] };
        case 'agenda':
            return { from: selected.value, to: addDaysYmd(selected.value, agendaSpan.value - 1) };
        case 'year':
            // La vue Année lit `GET /api/calendar/year` : les occurrences ne servent qu'au jour choisi.
            return { from: selected.value, to: selected.value };
        default:
            return { from: grid.value.from, to: grid.value.to };
    }
});
const from = computed(() => range.value.from);
const to = computed(() => range.value.to);
const { items: allItems, loading, error, reload: reloadOccurrences } = useCalendarOccurrences(from, to);

/** Après un enregistrement : occurrences, et carte de la vue Année si elle est affichée. */
async function reload() {
    await Promise.all([reloadOccurrences(), loadYear()]);
}

// ── solde projeté (vues Mois, Semaine et Jour, réglage « Solde projeté ») ──
const forecast = ref<CalendarForecast | null>(null);
const showForecast = computed(() => !!preferences.value?.showProjectedBalance && view.value !== 'agenda' && view.value !== 'year');
const forecastByDay = computed(() =>
    showForecast.value && forecast.value ? new Map(forecast.value.days.map((d) => [d.date, d])) : undefined
);

async function loadForecast() {
    if (!showForecast.value) {
        forecast.value = null;
        return;
    }
    try {
        forecast.value = await calendarApi.forecast(from.value, to.value);
    } catch {
        forecast.value = null;
    }
}
watch([showForecast, from, to], () => void loadForecast(), { immediate: true });

/** Couches proposées : événements + sources activées (réglages, onglet Sources). Toutes si la lecture échoue. */
const layerKeys = ref<string[] | undefined>(undefined);
const profileOpen = ref(false);
const profileSaving = ref(false);
const profileError = ref<string | null>(null);

function applySources(list: CalendarSourceList) {
    layerKeys.value = [EVENTS_LAYER, ...list.items.filter((item) => item.isEnabled).map((item) => item.key)];
}

onMounted(async () => {
    try {
        const list = await calendarApi.sources();
        applySources(list);
        // Premier passage : proposer le profil de départ (jamais en mode démo ni si l'API ne le dit pas).
        profileOpen.value = list.profileChosen === false;
        if (!profileOpen.value) detectNewSources(list);
    } catch {
        layerKeys.value = undefined;
    }
});

/** Sources apparues depuis la dernière visite (désactivées par le profil) : bandeau pour les afficher ou les ignorer. */
const newSources = ref<{ key: string; label: string }[]>([]);
const newSourcesBusy = ref(false);
let allSourceKeys: string[] = [];

function detectNewSources(list: CalendarSourceList) {
    allSourceKeys = list.items.map((item) => item.key);
    const fresh = newSourceKeys(loadSeenSources(), list.items);
    newSources.value = list.items.filter((item) => fresh.includes(item.key)).map((item) => ({ key: item.key, label: item.label }));
    // Première visite sur cet appareil, ou rien de nouveau : on mémorise la liste sans bandeau.
    if (!newSources.value.length) saveSeenSources(allSourceKeys);
}

function ignoreNewSources() {
    saveSeenSources(allSourceKeys);
    newSources.value = [];
}

async function showNewSources() {
    newSourcesBusy.value = true;
    try {
        for (const source of newSources.value) await calendarApi.updateSource(source.key, { isEnabled: true });
        applySources(await calendarApi.sources());
        ignoreNewSources();
        await reload();
    } catch {
        profileError.value = t('calendarPage.firstOpen.error');
    } finally {
        newSourcesBusy.value = false;
    }
}

async function chooseProfile(profile: CalendarProfile) {
    profileSaving.value = true;
    profileError.value = null;
    try {
        const list = await calendarApi.setSourceProfile(profile);
        applySources(list);
        saveSeenSources(list.items.map((item) => item.key));
        profileOpen.value = false;
        await reload();
    } catch {
        profileError.value = t('calendarPage.firstOpen.error');
    } finally {
        profileSaving.value = false;
    }
}

/** Couches masquées : réglage `calendarHiddenLayers`, suivi d'un appareil à l'autre ; mis à jour tout de suite à l'écran. */
const hiddenLayers = ref<Set<string>>(new Set(userSettings.current.calendarHiddenLayers ?? []));
watch(
    () => userSettings.current.calendarHiddenLayers,
    (keys) => (hiddenLayers.value = new Set(keys ?? []))
);
const layerCounts = computed(() => countByLayer(allItems.value));
const items = computed(() => filterByLayers(allItems.value, hiddenLayers.value));

function saveHiddenLayers(next: ReadonlySet<string>) {
    hiddenLayers.value = new Set(next);
    void userSettings.patchSettings({ calendarHiddenLayers: [...next] }).catch(() => undefined);
}

function resetLayers() {
    saveHiddenLayers(new Set());
}

function toggleLayer(key: string) {
    const next = new Set(hiddenLayers.value);
    if (!next.delete(key)) next.add(key);
    saveHiddenLayers(next);
}

// Ancienne préférence locale : reprise une fois si le réglage serveur est vide.
void userSettings
    .ensureLoaded()
    .then(() => {
        const legacy = takeLegacyHiddenLayers();
        if (legacy.length && !(userSettings.current.calendarHiddenLayers ?? []).length) saveHiddenLayers(new Set(legacy));
    })
    .catch(() => undefined);

// ── vue Année (carte de chaleur, `GET /api/calendar/year`) ──
const yearData = ref<CalendarYear | null>(null);
const yearLoading = ref(false);
const yearError = ref(false);
const yearAmounts = ref<YearAmounts>('all');
let yearSeq = 0;

async function loadYear() {
    if (view.value !== 'year') return;
    const ticket = ++yearSeq;
    yearLoading.value = true;
    yearError.value = false;
    try {
        // filtres de couches appliqués aussi à la carte de chaleur (calculée par l'API) ; tout masqué : année vide
        const layers = yearLayersParam(layerKeys.value ?? [...CALENDAR_LAYER_KEYS], hiddenLayers.value, yearAmounts.value);
        const data =
            layers === ''
                ? { year: year.value, currency: null, maxOutgoing: 0, otherCurrencies: [], days: [] }
                : await calendarApi.year(year.value, layers);
        if (ticket === yearSeq) yearData.value = data;
    } catch {
        if (ticket === yearSeq) {
            yearData.value = null;
            yearError.value = true;
        }
    } finally {
        if (ticket === yearSeq) yearLoading.value = false;
    }
}
watch([view, year, hiddenLayers, yearAmounts], () => void loadYear(), { immediate: true });

function openMonth(monthIndex: number) {
    selected.value = ymdOf(new Date(year.value, monthIndex, 1));
    view.value = 'month';
}

watch(view, () => {
    agendaSpan.value = AGENDA_STEP_DAYS;
    dayOpen.value = false;
});

const byDay = computed(() => groupByDay(items.value));

// ── vue Mois ──
const monthPrefix = computed(() => selected.value.slice(0, 7));
const selectedItems = computed(() => byDay.value.get(selected.value) ?? []);
const selectedTitle = computed(() =>
    capitalize(
        new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { weekday: 'long', day: 'numeric', month: 'long' }).format(
            parseYmd(selected.value)
        )
    )
);

// ── vue Agenda ──
const agendaDays = computed(() => {
    if (view.value !== 'agenda') return [];
    const days: { ymd: string; items: CalendarOccurrence[] }[] = [];
    for (let ymd = from.value; ymd <= to.value; ymd = addDaysYmd(ymd, 1)) {
        const list = byDay.value.get(ymd);
        if (list?.length) days.push({ ymd, items: list });
    }
    return days;
});

function loadMoreAgenda() {
    agendaSpan.value = Math.min(agendaSpan.value + AGENDA_STEP_DAYS, AGENDA_MAX_DAYS);
}

// ── titre et navigation ──
function capitalize(label: string): string {
    return label.charAt(0).toUpperCase() + label.slice(1);
}

function rangeTitle(first: string, last: string): string {
    const sameYear = first.slice(0, 4) === last.slice(0, 4);
    const format = new Intl.DateTimeFormat(resolveFormatLocale(locale.value), {
        day: 'numeric',
        month: sameYear ? 'long' : 'short',
        year: 'numeric'
    });
    return format.formatRange(parseYmd(first), parseYmd(last));
}

const title = computed(() => {
    switch (view.value) {
        case 'day':
            return capitalize(
                new Intl.DateTimeFormat(resolveFormatLocale(locale.value), {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric'
                }).format(parseYmd(selected.value))
            );
        case 'week':
        case 'agenda':
            return rangeTitle(from.value, to.value);
        case 'year':
            return String(year.value);
        default:
            return capitalize(
                new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { month: 'long', year: 'numeric' }).format(
                    new Date(year.value, month.value, 1)
                )
            );
    }
});

function shift(delta: number) {
    switch (view.value) {
        case 'day':
            selected.value = addDaysYmd(selected.value, delta);
            break;
        case 'week':
            selected.value = addDaysYmd(selected.value, 7 * delta);
            break;
        case 'agenda':
            selected.value = addDaysYmd(selected.value, AGENDA_STEP_DAYS * delta);
            agendaSpan.value = AGENDA_STEP_DAYS;
            break;
        case 'year':
            selected.value = ymdOf(new Date(year.value + delta, 0, 1));
            break;
        default:
            selected.value = ymdOf(new Date(year.value, month.value + delta, 1));
    }
}

function goToday() {
    selected.value = todayYmd.value;
    agendaSpan.value = AGENDA_STEP_DAYS;
}

function select(ymd: string) {
    selected.value = ymd;
}

function onSelectDay(ymd: string) {
    select(ymd);
    dayOpen.value = true;
}

/** « Voir tout le jour » : tous les éléments du jour dans une modale. */
const dayModalOpen = ref(false);

function viewDay(ymd: string = selected.value) {
    select(ymd);
    dayOpen.value = false;
    dayModalOpen.value = true;
}

function openFromDayModal(occurrence: CalendarOccurrence) {
    dayModalOpen.value = false;
    openEvent(occurrence);
}

function createFromDayModal() {
    dayModalOpen.value = false;
    createEvent(selected.value);
}

function openDay(ymd: string) {
    selected.value = ymd;
    view.value = 'day';
}

// ── formulaire ──
const formOpen = ref(false);
const editing = ref<CalendarOccurrence | null>(null);
const draft = ref<{ date: string; time: string | null; endTime: string | null; title: string }>({
    date: todayYmd.value,
    time: null,
    endTime: null,
    title: ''
});

function createEvent(ymd = selected.value, time: string | null = null, eventTitle = '', endTime: string | null = null) {
    if (view.value === 'month') select(ymd);
    editing.value = null;
    openedEventId.value = null;
    draft.value = { date: ymd, time, endTime, title: eventTitle };
    formOpen.value = true;
}

// ── règlement d'une échéance récurrente (même fenêtre de confirmation que le module) ──
const payOpen = ref(false);
const payKind = ref<RecurringKind>('expense');
const payTemplateId = ref('');
const payAccountId = ref('');
const payMethodId = ref<string | null>(null);
const payDue = ref<RecurringDue | null>(null);
const payError = ref<string | null>(null);

async function startPay(occurrence: CalendarOccurrence) {
    const id = occurrence.entityPublicId;
    const date = occurrence.startDate;
    if (!id || !date) return;
    payError.value = null;
    const kind: RecurringKind = occurrence.sourceKey === 'recurringIncome' ? 'income' : 'expense';
    const api = kind === 'income' ? recurringIncomesApi : recurringExpensesApi;
    try {
        const [template, dues] = await Promise.all([api.get(id), api.listDues(id, { from: date, to: date })]);
        const due = dues.items.find((d) => d.scheduledAt === date && isDueOpen(d, kind));
        if (!due) {
            payError.value = t('calendarPage.payError');
            return;
        }
        payKind.value = kind;
        payTemplateId.value = id;
        payAccountId.value = template.accountPublicId ?? '';
        payMethodId.value = template.paymentMethodPublicId ?? null;
        payDue.value = due;
        payOpen.value = true;
    } catch {
        payError.value = t('calendarPage.payError');
    }
}
provide(CALENDAR_PAY_KEY, (occurrence) => void startPay(occurrence));

function openEvent(occurrence: CalendarOccurrence) {
    openedEventId.value = null;
    editing.value = occurrence;
    formOpen.value = true;
}

// ── invitations reçues : bandeau au-dessus du calendrier, rechargé après chaque modification ──
const invitationsVersion = ref(0);
/** Événement ouvert depuis une invitation (sans occurrence affichée). */
const openedEventId = ref<string | null>(null);

function openInvitation(eventPublicId: string) {
    editing.value = null;
    openedEventId.value = eventPublicId;
    formOpen.value = true;
}

useCreateFromQuery(() => createEvent());

// Lien d'une notification ou de la recherche (`?event=…`) : ouvre l'événement puis retire le paramètre.
watch(
    () => route.query.event,
    (id) => {
        if (typeof id !== 'string' || !id) return;
        openInvitation(id);
        const query = { ...route.query };
        delete query.event;
        void router.replace({ query });
    },
    { immediate: true }
);

function onEventChanged() {
    invitationsVersion.value++;
    reload();
}

// Un ancrage ouvert puis refermé sans rien saisir est supprimé côté serveur (jamais s'il porte une note, un invité ou un rappel).
watch(formOpen, async (open) => {
    const anchor = editing.value?.anchoredFrom;
    if (open || !anchor) return;
    try {
        await calendarApi.releaseAnchor(anchor.sourceKey, anchor.entityPublicId, anchor.date);
    } catch {
        // l'événement reste en place : sans conséquence
    }
    reload();
});

// ── glisser-déposer : le calcul d'horaire est dans la grille, l'enregistrement ici ──
type Reschedule = { occurrence: CalendarOccurrence } & PlacedSpan;

const dragRelease = ref(0);
const dragScopeOpen = ref(false);
const dragSaving = ref(false);
const dragError = ref<string | null>(null);
const dragPending = ref<Reschedule | null>(null);
const dragEvent = ref<CalendarEvent | null>(null);
const dragLocked = computed(() => dragSaving.value || dragScopeOpen.value || dragPending.value !== null);

function dragMessage(e: unknown): string {
    const status = AppError.fromUnknown(e).status;
    if (status === 409) return t('calendarPage.form.errors.conflict');
    if (status === 404) return t('calendarPage.form.errors.notFound');
    if (status === 403) return t('calendarPage.drag.forbidden');
    return t('calendarPage.drag.failed');
}

function rejectDrag() {
    dragScopeOpen.value = false;
    dragPending.value = null;
    dragEvent.value = null;
    dragRelease.value += 1;
}

async function onReschedule(change: Reschedule) {
    if (dragPending.value) return;
    if (!change.occurrence.eventPublicId) {
        dragRelease.value += 1;
        return;
    }
    dragError.value = null;
    dragPending.value = change;
    try {
        const event = await calendarApi.getEvent(change.occurrence.eventPublicId);
        dragEvent.value = event;
        if (event.recurrenceRule) dragScopeOpen.value = true;
        else await commitDrag('series');
    } catch (e) {
        dragError.value = dragMessage(e);
        rejectDrag();
    }
}

async function commitDrag(scope: CalendarEventScope) {
    const pending = dragPending.value;
    const event = dragEvent.value;
    if (!pending || !event || dragSaving.value) return;
    const initial = eventToFormFields(event, pending.occurrence);
    const built = buildUpdateEventPayload(
        { ...initial, startDate: pending.startDate, startTime: pending.startTime, endDate: pending.endDate, endTime: pending.endTime },
        { event, initial, scope, occurrenceStart: occurrenceStartOf(pending.occurrence) }
    );
    if (!built.ok || !built.changed) {
        rejectDrag();
        return;
    }
    dragSaving.value = true;
    dragScopeOpen.value = false;
    try {
        await calendarApi.updateEvent(event.publicId, built.payload);
        await reload();
        dragPending.value = null;
        dragEvent.value = null;
    } catch (e) {
        dragError.value = dragMessage(e);
        rejectDrag();
    } finally {
        dragSaving.value = false;
    }
}

function onDragScope(open: boolean) {
    dragScopeOpen.value = open;
    if (!open && !dragSaving.value && dragPending.value) rejectDrag();
}

// ── raccourcis clavier ──
const rootEl = ref<HTMLElement | null>(null);

function onKeydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
    if (formOpen.value || dragScopeOpen.value || document.querySelector('.app-overlay--active')) return;

    if (event.key === 'Escape') {
        if (!dayOpen.value) return;
        dayOpen.value = false;
        event.preventDefault();
        return;
    }

    // Raccourcis à une touche actifs seulement quand le focus est dans le calendrier (WCAG 2.1.4).
    if (!(target && rootEl.value?.contains(target))) return;

    const key = event.key.toLowerCase();
    const viewIndex = ['1', '2', '3', '4', '5'].indexOf(key);
    if (key === 't') goToday();
    else if (key === 'j') shift(-1);
    else if (key === 'k') shift(1);
    else if (key === 'c') createEvent();
    else if (viewIndex !== -1) view.value = CALENDAR_VIEWS[viewIndex];
    else return;
    event.preventDefault();
}

onMounted(() => {
    window.addEventListener('keydown', onKeydown);
    void loadPreferences();
});
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
</script>

<template>
    <div ref="rootEl" class="cal-root">
        <AppAlert v-if="view === 'year' && yearError" type="error" class="cal-alert">
            {{ t('calendarPage.loadError') }}
        </AppAlert>
        <AppAlert v-if="error" type="error" class="cal-alert">
            {{ t('calendarPage.loadError') }}
        </AppAlert>
        <AppAlert v-if="payError" type="warning" class="cal-alert" closable :dismiss-ms="6000" @dismiss="payError = null">
            {{ payError }}
        </AppAlert>
        <AppAlert v-if="dragError" type="error" class="cal-alert">
            {{ dragError }}
        </AppAlert>
        <CalendarInvitations :version="invitationsVersion" @open="openInvitation" @responded="reload" />
        <AppAlert v-if="newSources.length" type="info" class="cal-alert">
            <span>{{ t('calendarPage.newSources.text', { names: newSources.map((s) => s.label).join(', ') }, newSources.length) }}</span>
            <button type="button" class="su-btn su-btn--ink cal-alert__btn" :disabled="newSourcesBusy" @click="showNewSources">
                {{ t('calendarPage.newSources.show') }}
            </button>
            <button type="button" class="su-btn cal-alert__btn" :disabled="newSourcesBusy" @click="ignoreNewSources">
                {{ t('calendarPage.newSources.ignore') }}
            </button>
        </AppAlert>

        <!-- Navigation : boutons-icônes carrés, titre de la période 16 px 700, « Aujourd’hui » discret. -->
        <div class="cal-bar">
            <button
                type="button"
                class="su-orb"
                :aria-label="t('calendarPage.previous')"
                :title="`${t('calendarPage.previous')} (J)`"
                @click="shift(-1)"
            >
                <ChevronLeftIcon :size="18" stroke-width="1.8" />
            </button>
            <h2 class="cal-bar__title" :class="`cal-bar__title--${view}`" aria-live="polite">{{ title }}</h2>
            <button
                type="button"
                class="su-orb"
                :aria-label="t('calendarPage.next')"
                :title="`${t('calendarPage.next')} (K)`"
                @click="shift(1)"
            >
                <ChevronRightIcon :size="18" stroke-width="1.8" />
            </button>
            <!-- Le titre de page (et ses onglets) est replié sur bureau : les vues se choisissent ici. -->
            <nav class="su-tabs su-tabs--links cal-bar__views" :aria-label="t('calendarPage.views.label')">
                <button
                    v-for="(mode, index) in CALENDAR_VIEWS"
                    :key="mode"
                    type="button"
                    class="su-tab"
                    :class="{ 'is-active': view === mode }"
                    :aria-pressed="view === mode"
                    :title="`${t(`calendarPage.views.${mode}`)} (${index + 1})`"
                    @click="view = mode"
                >
                    <span class="su-tab__label" :data-label="t(`calendarPage.views.${mode}`)">{{ t(`calendarPage.views.${mode}`) }}</span>
                </button>
            </nav>
            <button type="button" class="su-btn su-btn--ghost cal-bar__today" :title="`${t('calendarPage.today')} (T)`" @click="goToday">
                {{ t('calendarPage.today') }}
            </button>
            <AppDropdownFilter
                class="cal-bar__filters"
                :label="t('calendarPage.filters')"
                :count="hiddenLayers.size"
                :reset-disabled="hiddenLayers.size === 0"
                :min-width="280"
                mobile-sheet
                @reset="resetLayers"
            >
                <CalendarLayersPanel :keys="layerKeys" :hidden="hiddenLayers" :counts="layerCounts" hide-title @toggle="toggleLayer" />
            </AppDropdownFilter>
            <button type="button" class="su-orb cal-bar__settings" :aria-label="t('calendarPage.settings.open')" @click="openSettings">
                <SettingsIcon :size="18" stroke-width="1.8" aria-hidden="true" />
            </button>
            <button type="button" class="su-btn su-btn--ink" :title="`${t('calendarPage.newEvent')} (C)`" @click="createEvent()">
                <PlusIcon :size="16" stroke-width="2" aria-hidden="true" />
                {{ t('calendarPage.newEvent') }}
            </button>
        </div>

        <!-- Seule cette zone défile : la barre ci-dessus reste fixe et la barre de défilement commence dessous. -->
        <div class="cal-scroll" :class="{ 'cal-scroll--fill': view === 'week' || view === 'day' }">
            <div v-if="view === 'month'" class="su-g12 cal">
                <CalendarMonthGrid
                    class="cal__month"
                    :month-prefix="monthPrefix"
                    :days="monthDays"
                    :columns="monthColumns"
                    :week-count="grid.weekCount"
                    :show-week-numbers="showWeekNumbers"
                    :by-day="byDay"
                    :selected="selected"
                    :today="todayYmd"
                    :label="title"
                    :forecast="forecastByDay"
                    :currency="forecast?.currency ?? null"
                    @select="onSelectDay"
                    @view-all="viewDay"
                    @create="createEvent"
                />

                <!-- Mobile : le détail du jour reste sous la grille (le panneau flottant est réservé au bureau). -->
                <aside class="cal__side">
                    <CalendarDayPanel :title="selectedTitle" :items="selectedItems" @open="openEvent" @view-all="viewDay()" />
                </aside>
            </div>

            <CalendarTimeGrid
                v-else-if="view === 'week' || view === 'day'"
                :key="view"
                :days="view === 'week' ? week : [selected]"
                :by-day="byDay"
                :today="todayYmd"
                :label="title"
                :day-links="view === 'week'"
                :hour24="hour24"
                :day-start-hour="dayStartHour"
                :day-end-hour="dayEndHour"
                :default-duration="defaultDuration"
                :second-timezone="secondTimezone"
                :show-week-numbers="showWeekNumbers"
                :forecast="forecastByDay"
                :currency="forecast?.currency ?? null"
                :release="dragRelease"
                :locked="dragLocked"
                @open="openEvent"
                @day="openDay"
                @more="createEvent($event.ymd, $event.time, $event.title, $event.endTime)"
                @created="reload"
                @reschedule="onReschedule"
            />

            <CalendarYearGrid
                v-else-if="view === 'year'"
                :year="year"
                :data="yearData"
                :loading="yearLoading"
                :today="todayYmd"
                :week-starts-on="weekStartsOn"
                :label="title"
                :amounts="yearAmounts"
                @day="openDay"
                @month="openMonth"
                @update:amounts="yearAmounts = $event"
            />

            <CalendarAgendaList
                v-else
                :days="agendaDays"
                :today="todayYmd"
                :label="title"
                :until="to"
                :can-load-more="agendaSpan < AGENDA_MAX_DAYS"
                :loading="loading"
                @open="openEvent"
                @more="loadMoreAgenda"
            />
        </div>

        <!-- Mois (bureau) : détail du jour choisi, flottant au-dessus de la grille. -->
        <aside v-if="view === 'month' && dayOpen" class="cal-float">
            <CalendarDayPanel floating :title="selectedTitle" :items="selectedItems" @open="openEvent" @view-all="viewDay()">
                <template #close>
                    <button type="button" class="su-orb cal-float__close" :aria-label="t('calendarPage.closeDay')" @click="dayOpen = false">
                        <XIcon :size="18" stroke-width="1.8" aria-hidden="true" />
                    </button>
                </template>
            </CalendarDayPanel>
        </aside>

        <RecurringDueConfirmModal
            v-model="payOpen"
            :kind="payKind"
            :template-public-id="payTemplateId"
            :account-public-id="payAccountId"
            :due="payDue"
            :default-payment-method-public-id="payMethodId"
            @confirmed="reload"
        />
        <CalendarProfileModal v-model="profileOpen" :saving="profileSaving" :error="profileError" @choose="chooseProfile" />

        <CalendarDayModal
            v-model="dayModalOpen"
            :title="selectedTitle"
            :items="selectedItems"
            @open="openFromDayModal"
            @create="createFromDayModal"
        />

        <CalendarEventFormModal
            v-model="formOpen"
            :event-public-id="editing?.eventPublicId ?? openedEventId"
            :occurrence="editing"
            :date="draft.date"
            :time="draft.time"
            :end-time="draft.endTime"
            :title="draft.title"
            @changed="onEventChanged"
        />

        <CalendarEventScopeDialog
            :model-value="dragScopeOpen"
            mode="save"
            allow-occurrence
            :loading="dragSaving"
            @update:model-value="onDragScope"
            @confirm="commitDrag"
        />
    </div>
</template>

<style scoped>
.cal-alert {
    margin: 0 0 16px;
}

/* ── structure : barre fixe, zone de vues défilante ──────────
   Sur bureau, la racine remplit le corps de page (voir AppCalendarPage) : la barre garde sa
   hauteur et seule `.cal-scroll` défile, sa barre de défilement démarre donc sous la barre. */
.cal-root {
    position: relative;
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    height: 100%;
}

.cal-scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
    padding-bottom: 16px;
    scrollbar-width: thin;
    overscroll-behavior: contain;
}

/* Semaine et Jour : la grille horaire gère son propre défilement (en-têtes fixes). */
.cal-scroll--fill {
    display: flex;
    flex-direction: column;
    overflow-y: hidden;
    padding-bottom: 0;
}

/* ── barre de navigation ─────────────────────────────── */
.cal-bar {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    margin: 0 0 8px;
    padding: 8px 0;
    background: var(--bg);
}

.cal-bar__filters {
    margin-left: auto;
}

.cal-bar__title {
    margin: 0 8px;
    flex: none;
    width: 19em;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 16px;
    font-weight: 700;
    letter-spacing: -0.025em;
    text-align: center;
    white-space: nowrap;
}

/* Largeur fixe par vue, calée sur le texte le plus long de cette vue (Agenda garde la valeur par défaut). */
.cal-bar__title--month {
    width: 11em;
}

.cal-bar__title--day {
    width: 15em;
}

.cal-bar__title--week {
    width: 16em;
}

.cal-bar__today {
    margin-left: auto;
    margin-right: 8px;
}

.cal__month {
    grid-column: 1 / -1;
}

/* le détail du jour est flottant sur bureau ; la colonne ne sert que sur mobile */
.cal__side {
    display: none;
    grid-column: 1 / -1;
    min-width: 0;
}

.cal-bar__views {
    flex: none;
    margin-left: 8px;
}

/* détail du jour flottant (Mois, bureau) */
.cal-float {
    position: absolute;
    right: 24px;
    bottom: 24px;
    z-index: 4;
    display: flex;
    flex-direction: column;
    width: min(420px, calc(100% - 48px));
    max-height: min(70%, 560px);
    overflow: hidden;
    border: 1px solid var(--ink);
    background: var(--bg);
    box-shadow: 0 12px 40px color-mix(in srgb, var(--ink) 20%, transparent);
}

.cal-float__close {
    margin: -4px 0 0;
}

@media (max-width: 767px) {
    /* mobile : la page entière défile, seule la barre reste collée en haut */
    .cal-root {
        display: block;
        height: auto;
    }

    .cal-scroll,
    .cal-scroll--fill {
        display: block;
        overflow: visible;
        padding-bottom: 0;
    }

    .cal-bar {
        position: sticky;
        top: 0;
        z-index: 5;
        flex-wrap: wrap;
    }

    /* mobile : les vues restent dans l'en-tête de page */
    .cal-bar__views,
    .cal-float {
        display: none;
    }

    .cal__side {
        display: block;
    }

    .cal-bar__title {
        flex: 1 1 auto;
        width: auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
    }
}
</style>
