import { reactive } from 'vue';
import {
    CURRENCY_OPTIONS,
    PLANNING_SETTING_BOUNDS,
    PLANNING_SETTING_KEYS,
    USER_SETTINGS_DEFAULTS,
    type DefaultCurrency,
    type PlanningSettingKey,
    type UserSettings
} from '@/features/user-settings/types';

/**
 * Réglages d'affichage et de calcul de l'utilisateur, lisibles depuis les fonctions de format (hors composant, sans Pinia).
 * Copie réactive tenue à jour par le store des réglages : un rendu ou un `computed` qui les lit se recalcule
 * quand l'utilisateur change de devise, de locale, de masquage ou d'un seuil.
 */
type DisplayPreferences = Pick<
    UserSettings,
    'locale' | 'defaultCurrency' | 'hideSensitiveAmounts' | 'showCents' | 'firstDayOfWeek' | PlanningSettingKey
> & {
    /** Fuseau IANA des réglages ; null tant qu'il n'est pas connu (fuseau du navigateur). */
    timezone: string | null;
};

const state = reactive<DisplayPreferences>({
    timezone: null,
    locale: USER_SETTINGS_DEFAULTS.locale,
    defaultCurrency: USER_SETTINGS_DEFAULTS.defaultCurrency,
    hideSensitiveAmounts: USER_SETTINGS_DEFAULTS.hideSensitiveAmounts,
    showCents: USER_SETTINGS_DEFAULTS.showCents,
    firstDayOfWeek: USER_SETTINGS_DEFAULTS.firstDayOfWeek,
    budgetAlertThreshold: USER_SETTINGS_DEFAULTS.budgetAlertThreshold,
    lowBalanceThreshold: USER_SETTINGS_DEFAULTS.lowBalanceThreshold,
    dueSoonDays: USER_SETTINGS_DEFAULTS.dueSoonDays,
    forecastAverageMonths: USER_SETTINGS_DEFAULTS.forecastAverageMonths,
    financialMonthStartDay: USER_SETTINGS_DEFAULTS.financialMonthStartDay,
    importDateWindowDays: USER_SETTINGS_DEFAULTS.importDateWindowDays,
    importAmountTolerancePercent: USER_SETTINGS_DEFAULTS.importAmountTolerancePercent,
    overdueGraceDays: USER_SETTINGS_DEFAULTS.overdueGraceDays,
    reminderHour: USER_SETTINGS_DEFAULTS.reminderHour,
    dashboardItemCount: USER_SETTINGS_DEFAULTS.dashboardItemCount,
    dashboardUpcomingDays: USER_SETTINGS_DEFAULTS.dashboardUpcomingDays,
    compoundScenarioSpread: USER_SETTINGS_DEFAULTS.compoundScenarioSpread,
    pillar3aSpreadYears: USER_SETTINGS_DEFAULTS.pillar3aSpreadYears,
    listPageSize: USER_SETTINGS_DEFAULTS.listPageSize,
    messageDurationPercent: USER_SETTINGS_DEFAULTS.messageDurationPercent,
    netWorthChartMonths: USER_SETTINGS_DEFAULTS.netWorthChartMonths
});

/** Copie les réglages d'affichage (appelé par le store à chaque chargement, sauvegarde ou réinitialisation). */
export function setDisplayPreferences(settings: Partial<DisplayPreferences> | null | undefined): void {
    state.locale = settings?.locale?.trim() || USER_SETTINGS_DEFAULTS.locale;
    state.defaultCurrency = resolveDefaultCurrency(settings?.defaultCurrency);
    state.hideSensitiveAmounts = !!settings?.hideSensitiveAmounts;
    state.showCents = settings?.showCents !== false;
    state.firstDayOfWeek = isIsoWeekday(settings?.firstDayOfWeek) ? settings.firstDayOfWeek : USER_SETTINGS_DEFAULTS.firstDayOfWeek;
    state.timezone = validTimeZone(settings?.timezone);
    for (const key of PLANNING_SETTING_KEYS) state[key] = planningValueOrDefault(key, settings?.[key]);
}

// ── devise ───────────────────────────────────────────────────────────────────

function isDefaultCurrency(value: unknown): value is DefaultCurrency {
    return typeof value === 'string' && (CURRENCY_OPTIONS as string[]).includes(value);
}

/** Devise valide des réglages, sinon la devise par défaut de l'application (seul repli autorisé). */
export function resolveDefaultCurrency(value: unknown): DefaultCurrency {
    return isDefaultCurrency(value) ? value : USER_SETTINGS_DEFAULTS.defaultCurrency;
}

/** Devise par défaut de l'utilisateur. */
export function userCurrency(): DefaultCurrency {
    return state.defaultCurrency;
}

/** Devise d'une donnée si elle en a une, sinon celle de l'utilisateur. Remplace les replis `'CHF'` en dur. */
export function currencyOrDefault<T extends string>(currency: T | null | undefined): T | DefaultCurrency {
    const trimmed = currency?.trim();
    return trimmed ? (trimmed as T) : userCurrency();
}

// ── locale de format ─────────────────────────────────────────────────────────

/** Région retenue quand seule la langue est connue (langue de l'interface sans réglage correspondant). */
const DEFAULT_REGION_BY_LANGUAGE: Record<string, string> = {
    fr: 'fr-CH',
    de: 'de-CH',
    it: 'it-CH',
    en: 'en-US'
};

function languageOf(locale: string): string {
    return locale.trim().toLowerCase().split(/[-_]/)[0] ?? '';
}

/**
 * Locale complète (`fr-CH`, `de-CH`…) pour `Intl` : dates, pourcentages, nombres.
 * - Sans argument : la locale des réglages.
 * - Avec la langue de l'interface (`fr`, `de-CH`…) : la locale des réglages si la langue est la même
 *   (la région n'est plus perdue), sinon une locale complète pour cette langue.
 */
export function resolveFormatLocale(requested?: string | null): string {
    const configured = state.locale;
    const asked = requested?.trim();
    if (!asked) return configured;
    if (languageOf(asked) === languageOf(configured)) return configured;
    if (asked.includes('-')) return asked;
    return DEFAULT_REGION_BY_LANGUAGE[languageOf(asked)] ?? asked;
}

// ── fuseau horaire ───────────────────────────────────────────────────────────

/** Fuseau IANA reconnu par le navigateur, sinon null. */
function validTimeZone(value: string | null | undefined): string | null {
    const zone = value?.trim();
    if (!zone) return null;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: zone });
        return zone;
    } catch {
        return null;
    }
}

/** Fuseau du navigateur (`UTC` s'il est inconnu). */
export function browserTimeZone(): string {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
        return 'UTC';
    }
}

/**
 * Fuseau de l'utilisateur : celui des réglages, sinon celui du navigateur.
 * Les heures du calendrier sont affichées et saisies dans ce fuseau, comme l'API les interprète.
 */
export function userTimeZone(): string {
    return state.timezone ?? browserTimeZone();
}

// ── premier jour de semaine ──────────────────────────────────────────────────

function isIsoWeekday(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 7;
}

/** Réglage ISO (1 = lundi … 7 = dimanche) → codage de `Date.getDay()` (0 = dimanche … 6 = samedi). */
export function isoToWeekdayIndex(iso: number | null | undefined): number {
    return (isIsoWeekday(iso) ? iso : USER_SETTINGS_DEFAULTS.firstDayOfWeek) % 7;
}

/** Premier jour de semaine de l'utilisateur, codage ISO (1 = lundi … 7 = dimanche). */
export function userFirstDayOfWeek(): number {
    return state.firstDayOfWeek;
}

// ── montants sensibles ───────────────────────────────────────────────────────

/** Texte affiché à la place d'un montant quand l'utilisateur masque les montants sensibles. */
export const MASKED_AMOUNT = '••••';

/** Vrai si l'utilisateur a choisi de masquer les montants sensibles. */
export function sensitiveAmountsHidden(): boolean {
    return state.hideSensitiveAmounts;
}

/** Vrai si les montants s'affichent avec leurs centimes (réglage `showCents`, oui par défaut). */
export function centsShown(): boolean {
    return state.showCents;
}

/** Durée d'un message ou d'un délai d'annulation allongée selon le réglage `messageDurationPercent` (100 % par défaut). */
export function userMessageDuration(baseMs: number): number {
    return Math.round((baseMs * state.messageDurationPercent) / 100);
}

/** Éléments par page des listes paginées (50 par défaut). */
export function userListPageSize(): number {
    return state.listPageSize;
}

// ── seuils et calculs (planification) ────────────────────────────────────────

/** La valeur si elle est dans les bornes de l'API, sinon le défaut (même règle que l'API à la lecture). */
function planningValueOrDefault(key: PlanningSettingKey, value: unknown): number {
    const { min, max } = PLANNING_SETTING_BOUNDS[key];
    return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : USER_SETTINGS_DEFAULTS[key];
}

/** Pourcentage consommé d'un budget à partir duquel il passe en avertissement (80 par défaut). */
export function userBudgetAlertThreshold(): number {
    return state.budgetAlertThreshold;
}

/** Solde plancher de l'utilisateur, dans sa devise par défaut (0 par défaut : l'alerte part sous zéro). */
export function userLowBalanceThreshold(): number {
    return state.lowBalanceThreshold;
}

/** Jours avant une échéance à partir desquels elle est « proche » (7 par défaut). */
export function userDueSoonDays(): number {
    return state.dueSoonDays;
}

/** Mois constatés pris pour les moyennes des prévisions (3 par défaut). */
export function userForecastAverageMonths(): number {
    return state.forecastAverageMonths;
}

/** Éléments affichés par liste du tableau de bord (5 par défaut). */
export function userDashboardItemCount(): number {
    return state.dashboardItemCount;
}

/** Horizon des prochaines échéances du tableau de bord, en jours (30 par défaut). */
export function userDashboardUpcomingDays(): number {
    return state.dashboardUpcomingDays;
}

/** Écart des scénarios des intérêts composés, en points de rendement (2 par défaut). */
export function userCompoundScenarioSpread(): number {
    return state.compoundScenarioSpread;
}

/** Années de consommation du capital 3a proposées par défaut (20 par défaut). */
export function userPillar3aSpreadYears(): number {
    return state.pillar3aSpreadYears;
}

/** Jour de début du mois financier (1 par défaut : mois civil). */
export function userFinancialMonthStartDay(): number {
    return state.financialMonthStartDay;
}
