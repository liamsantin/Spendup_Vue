export type ProfileVisibility = 'public' | 'friends' | 'private';
export type FriendRequestsFrom = 'everyone' | 'friends_of_friends' | 'friends' | 'nobody';
export type NotificationDigestFrequency = 'none' | 'daily' | 'weekly';
export type DefaultCurrency = 'CHF' | 'EUR' | 'USD' | 'GBP';
export type ThemeActive = 'light' | 'dark' | 'system';
export type DefaultDashboardView = 'overview' | 'budget' | 'transactions';

/** Contrat GET `/api/settings`. */
export type UserSettings = {
    profileVisibility: ProfileVisibility;
    discoverableInSearch: boolean;
    friendRequestsFrom: FriendRequestsFrom;
    profilePictureVisibility: ProfileVisibility;
    emailSecurityAlerts: boolean;
    emailFriendRequest: boolean;
    emailFinancialAlerts: boolean;
    pushNotifications: boolean;
    pushSecurityAlerts: boolean;
    pushFriendRequest: boolean;
    pushFinancialAlerts: boolean;
    pushCalendar: boolean;
    emailCalendar: boolean;
    notificationDigestFrequency: NotificationDigestFrequency;
    idleLogoutMinutes: number | null;
    require2faForSensitiveActions: boolean;
    trustedDeviceDurationDays: number;
    locale: string;
    timezone: string;
    defaultCurrency: DefaultCurrency;
    /** Premier jour de semaine, codage ISO : 1 = lundi … 7 = dimanche. */
    firstDayOfWeek: number;
    themeColor: string;
    themeDarkColor: string;
    themeActive: ThemeActive;
    defaultDashboardView: DefaultDashboardView;
    showBalanceOnDashboard: boolean;
    hideSensitiveAmounts: boolean;
    /** Pourcentage consommé d'un budget à partir duquel il passe en avertissement (50–100). */
    budgetAlertThreshold: number;
    /** Solde plancher, dans la devise par défaut : un solde projeté inférieur est « à risque » (0 = sous zéro). */
    lowBalanceThreshold: number;
    /** Jours avant une échéance à partir desquels elle est « proche » (1–60). */
    dueSoonDays: number;
    /** Mois constatés pris pour les moyennes des prévisions (1–12). */
    forecastAverageMonths: number;
    /** Jour de début du mois financier (1–28) ; 1 = mois civil. */
    financialMonthStartDay: number;
    /** Sections du menu masquées (le menu seulement : les pages restent accessibles). Jamais `dashboard`. */
    hiddenModules: string[];
    /** Ordre des sections du menu choisi par l'utilisateur ; vide = ordre par défaut. */
    navOrder: string[];
};

/** Sous-ensemble pour `PATCH /api/settings` (clés présentes = champs à appliquer). */
export type UserSettingsPatch = Partial<UserSettings>;

export const USER_SETTINGS_DEFAULTS: UserSettings = {
    profileVisibility: 'friends',
    discoverableInSearch: true,
    friendRequestsFrom: 'everyone',
    profilePictureVisibility: 'friends',
    emailSecurityAlerts: true,
    emailFriendRequest: true,
    emailFinancialAlerts: true,
    pushNotifications: true,
    pushSecurityAlerts: true,
    pushFriendRequest: true,
    pushFinancialAlerts: true,
    pushCalendar: true,
    emailCalendar: true,
    notificationDigestFrequency: 'none',
    idleLogoutMinutes: null,
    require2faForSensitiveActions: false,
    trustedDeviceDurationDays: 30,
    locale: 'fr-CH',
    timezone: 'Europe/Zurich',
    defaultCurrency: 'CHF',
    firstDayOfWeek: 1,
    themeColor: '#5D87FF',
    themeDarkColor: '#5D87FF',
    themeActive: 'light',
    defaultDashboardView: 'overview',
    showBalanceOnDashboard: true,
    hideSensitiveAmounts: false,
    budgetAlertThreshold: 80,
    lowBalanceThreshold: 0,
    dueSoonDays: 7,
    forecastAverageMonths: 3,
    financialMonthStartDay: 1,
    hiddenModules: [],
    navOrder: []
};

export const LOCALE_OPTIONS = [
    { value: 'fr-CH', labelKey: 'userSettings.regional.locales.frCH' },
    { value: 'de-CH', labelKey: 'userSettings.regional.locales.deCH' },
    { value: 'it-CH', labelKey: 'userSettings.regional.locales.itCH' },
    { value: 'en-US', labelKey: 'userSettings.regional.locales.enUS' }
] as const;

export const TIMEZONE_OPTIONS: string[] = [
    'Europe/Zurich',
    'Europe/Paris',
    'Europe/London',
    'Europe/Berlin',
    'America/New_York',
    'America/Los_Angeles',
    'Asia/Tokyo',
    'UTC'
];

export const CURRENCY_OPTIONS: DefaultCurrency[] = ['CHF', 'EUR', 'USD', 'GBP'];

/** Bornes API `idleLogoutMinutes` (null = désactivé). */
export const IDLE_LOGOUT_MINUTES_MIN = 5;
export const IDLE_LOGOUT_MINUTES_MAX = 10080;
export const IDLE_LOGOUT_MINUTES_DEFAULT = 30;

/** Bornes API `trustedDeviceDurationDays`. */
export const TRUSTED_DEVICE_DAYS_MIN = 1;
export const TRUSTED_DEVICE_DAYS_MAX = 365;

/** Réglages numériques de planification (alertes et calculs). */
export type PlanningSettingKey =
    | 'budgetAlertThreshold'
    | 'lowBalanceThreshold'
    | 'dueSoonDays'
    | 'forecastAverageMonths'
    | 'financialMonthStartDay';

/** Bornes API des réglages de planification ; `decimals` : 0 = entier. */
export const PLANNING_SETTING_BOUNDS: Record<PlanningSettingKey, { min: number; max: number; decimals: number }> = {
    budgetAlertThreshold: { min: 50, max: 100, decimals: 0 },
    lowBalanceThreshold: { min: 0, max: 1_000_000_000, decimals: 2 },
    dueSoonDays: { min: 1, max: 60, decimals: 0 },
    forecastAverageMonths: { min: 1, max: 12, decimals: 0 },
    financialMonthStartDay: { min: 1, max: 28, decimals: 0 }
};

export const PLANNING_SETTING_KEYS = Object.keys(PLANNING_SETTING_BOUNDS) as PlanningSettingKey[];

/** Identifiant d'une section du menu accepté par l'API (`hiddenModules`, `navOrder`). */
export const NAV_MODULE_ID_PATTERN = /^[a-z][a-z0-9-]{0,39}$/;
/** Nombre maximal d'identifiants dans `hiddenModules` ou `navOrder`. */
export const NAV_MODULE_LIST_MAX = 30;
/** Section toujours visible : jamais acceptée dans `hiddenModules`. */
export const ALWAYS_VISIBLE_MODULE = 'dashboard';
