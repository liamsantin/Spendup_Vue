/** Réglage `receiveExchangesFrom` (roadmap Échanges, section 11). */
export type ReceiveExchangesFrom = 'paired' | 'nobody';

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
    /** Rappels de dette d’un créancier (roadmap Échanges) ; faux : aucun ne m’arrive. */
    allowDebtReminders: boolean;
    /** Qui peut m’envoyer un fichier, une fiche ou un modèle (roadmap Échanges) : `paired` (amis et foyer) ou `nobody`. */
    receiveExchangesFrom: ReceiveExchangesFrom;
    /** Envois reçus et leurs suites : inbox + temps réel. */
    pushExchange: boolean;
    /** E-mail à la réception d’un envoi. */
    emailExchange: boolean;
    /** Rappels avant le dernier jour pour résilier un contrat : inbox + temps réel (roadmap Contrats, phase 3). */
    pushContract: boolean;
    /** Rappels avant le dernier jour pour résilier un contrat : e-mail. */
    emailContract: boolean;
    /** Premier rappel, en jours avant le dernier jour pour résilier, quand le contrat n'en fixe pas (1 à 120). */
    contractReminderDays: number;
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
    /** Import : écart maximal en jours entre une ligne et l'échéance récurrente rapprochée (1–30). */
    importDateWindowDays: number;
    /** Import : écart de montant toléré pour le rapprochement, en % du prévu (0–50 ; au moins 1.00). */
    importAmountTolerancePercent: number;
    /** Jours de grâce avant qu'une échéance récurrente non réglée passe « en retard » (0–30). */
    overdueGraceDays: number;
    /** Heure locale (0–23) d'envoi des rappels financiers, du récapitulatif et des bilans d'événement. */
    reminderHour: number;
    /** Widgets masqués du tableau de bord (identifiants de `DASHBOARD_WIDGETS`). */
    dashboardHiddenWidgets: string[];
    /** Éléments affichés par liste du tableau de bord : transactions récentes, catégories, échéances, comptes, calendrier (3–20). */
    dashboardItemCount: number;
    /** Horizon des prochaines échéances du tableau de bord, en jours (7–90). */
    dashboardUpcomingDays: number;
    /** Intérêts composés : écart, en points de rendement, des scénarios pessimiste et optimiste (1–10). */
    compoundScenarioSpread: number;
    /** Retraite : années de consommation du capital 3a proposées par défaut (1–40). */
    pillar3aSpreadYears: number;
    /** Page ouverte après la connexion, quand aucun lien de retour n'est en attente. */
    homePage: HomePage;
    /** Début des heures calmes (0–23, heure locale) : ni chip ni notification système ; null = désactivé. */
    quietHoursStart: number | null;
    /** Fin des heures calmes (0–23, exclue) ; null = désactivé. */
    quietHoursEnd: number | null;
    /** Catégorie proposée pour une nouvelle dépense (identifiant public) ; null = aucune. */
    defaultExpenseCategoryPublicId: string | null;
    /** Moyen de paiement proposé pour une nouvelle transaction sur son compte ; null = aucun. */
    defaultPaymentMethodPublicId: string | null;
    /** Éléments par page des listes paginées (transactions), 10–200. */
    listPageSize: number;
    /** Durée d'affichage des messages et des délais d'annulation, en % de la durée normale (100–400). */
    messageDurationPercent: number;
    /** Mois affichés par défaut dans les graphiques de patrimoine (3–60). */
    netWorthChartMonths: number;
    /** Affiche les centimes des montants ; sinon arrondis à l'unité (affichage seulement). */
    showCents: boolean;
    /** Garde filtres, tris et « inactifs affichés » des listes en revenant sur la page (pour la session). */
    rememberListFilters: boolean;
    /** Période proposée pour un nouveau budget. */
    defaultBudgetPeriod: 'hebdomadaire' | 'mensuel' | 'trimestriel' | 'annuel';
    /** Calques masqués du calendrier (`events` ou clés de source), suivis d'un appareil à l'autre. */
    calendarHiddenLayers: string[];
    /** Sections du menu masquées (le menu seulement : les pages restent accessibles). Jamais `dashboard`. */
    hiddenModules: string[];
    /** Ordre des sections du menu choisi par l'utilisateur ; vide = ordre par défaut. */
    navOrder: string[];
    /** Accueil guidé déjà ouvert : il ne s'ouvre plus de lui-même après la connexion. */
    onboardingSeen: boolean;
};

/** Sous-ensemble pour `PATCH /api/settings` (clés présentes = champs à appliquer). */
export type UserSettingsPatch = Partial<UserSettings>;

export const USER_SETTINGS_DEFAULTS: UserSettings = {
    profileVisibility: 'friends',
    discoverableInSearch: false,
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
    allowDebtReminders: true,
    receiveExchangesFrom: 'paired',
    pushExchange: true,
    emailExchange: false,
    pushContract: true,
    emailContract: false,
    contractReminderDays: 30,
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
    importDateWindowDays: 7,
    importAmountTolerancePercent: 10,
    overdueGraceDays: 0,
    reminderHour: 8,
    dashboardHiddenWidgets: [],
    dashboardItemCount: 5,
    dashboardUpcomingDays: 30,
    compoundScenarioSpread: 2,
    pillar3aSpreadYears: 20,
    homePage: 'dashboard',
    quietHoursStart: null,
    quietHoursEnd: null,
    defaultExpenseCategoryPublicId: null,
    defaultPaymentMethodPublicId: null,
    listPageSize: 50,
    messageDurationPercent: 100,
    netWorthChartMonths: 12,
    showCents: true,
    rememberListFilters: false,
    defaultBudgetPeriod: 'mensuel',
    calendarHiddenLayers: [],
    hiddenModules: [],
    navOrder: [],
    // Réglage absent de la réponse : on n'envoie pas l'utilisateur vers l'accueil guidé.
    onboardingSeen: true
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
    | 'financialMonthStartDay'
    | 'importDateWindowDays'
    | 'importAmountTolerancePercent'
    | 'overdueGraceDays'
    | 'reminderHour'
    | 'dashboardItemCount'
    | 'dashboardUpcomingDays'
    | 'compoundScenarioSpread'
    | 'pillar3aSpreadYears'
    | 'listPageSize'
    | 'messageDurationPercent'
    | 'netWorthChartMonths';

/** Bornes API des réglages de planification ; `decimals` : 0 = entier. */
export const PLANNING_SETTING_BOUNDS: Record<PlanningSettingKey, { min: number; max: number; decimals: number }> = {
    budgetAlertThreshold: { min: 50, max: 100, decimals: 0 },
    lowBalanceThreshold: { min: 0, max: 1_000_000_000, decimals: 2 },
    dueSoonDays: { min: 1, max: 60, decimals: 0 },
    forecastAverageMonths: { min: 1, max: 12, decimals: 0 },
    financialMonthStartDay: { min: 1, max: 28, decimals: 0 },
    importDateWindowDays: { min: 1, max: 30, decimals: 0 },
    importAmountTolerancePercent: { min: 0, max: 50, decimals: 0 },
    overdueGraceDays: { min: 0, max: 30, decimals: 0 },
    reminderHour: { min: 0, max: 23, decimals: 0 },
    dashboardItemCount: { min: 3, max: 20, decimals: 0 },
    dashboardUpcomingDays: { min: 7, max: 90, decimals: 0 },
    compoundScenarioSpread: { min: 1, max: 10, decimals: 0 },
    pillar3aSpreadYears: { min: 1, max: 40, decimals: 0 },
    listPageSize: { min: 10, max: 200, decimals: 0 },
    messageDurationPercent: { min: 100, max: 400, decimals: 0 },
    netWorthChartMonths: { min: 3, max: 60, decimals: 0 }
};

/** Périodes proposées pour un nouveau budget (`defaultBudgetPeriod`). */
export const BUDGET_PERIOD_OPTIONS = ['hebdomadaire', 'mensuel', 'trimestriel', 'annuel'] as const;

/** Clé d'un calque du calendrier acceptée par l'API (`calendarHiddenLayers`). */
export const CALENDAR_LAYER_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9-]{0,39}$/;

/** Pages proposées comme page d'accueil après la connexion (`homePage`), acceptées par l'API. */
export const HOME_PAGES = ['dashboard', 'calendar', 'transactions', 'accounts', 'budgets', 'recurring'] as const;
export type HomePage = (typeof HOME_PAGES)[number];

/** Widgets du tableau de bord que l'utilisateur peut masquer (`dashboardHiddenWidgets`), dans l'ordre d'affichage. */
export const DASHBOARD_WIDGETS = [
    'getting-started',
    'remaining',
    'recent',
    'spending',
    'upcoming',
    'calendar',
    'contracts',
    'accounts',
    'budgets',
    'savings-goals'
] as const;
export type DashboardWidget = (typeof DASHBOARD_WIDGETS)[number];

export const PLANNING_SETTING_KEYS = Object.keys(PLANNING_SETTING_BOUNDS) as PlanningSettingKey[];

/** Identifiant d'une section du menu accepté par l'API (`hiddenModules`, `navOrder`). */
export const NAV_MODULE_ID_PATTERN = /^[a-z][a-z0-9-]{0,39}$/;
/** Nombre maximal d'identifiants dans `hiddenModules` ou `navOrder`. */
export const NAV_MODULE_LIST_MAX = 30;
/** Section toujours visible : jamais acceptée dans `hiddenModules`. */
export const ALWAYS_VISIBLE_MODULE = 'dashboard';
