import {
    ALWAYS_VISIBLE_MODULE,
    BUDGET_PERIOD_OPTIONS,
    CALENDAR_LAYER_KEY_PATTERN,
    HOME_PAGES,
    NAV_MODULE_ID_PATTERN,
    NAV_MODULE_LIST_MAX,
    PLANNING_SETTING_BOUNDS,
    PLANNING_SETTING_KEYS,
    USER_SETTINGS_DEFAULTS,
    type PlanningSettingKey,
    type UserSettings,
    type UserSettingsPatch
} from '@/features/user-settings/types';

/*
 * Réglages de planification (seuils, délais, mois financier) et listes du menu : bornes, nettoyage et validation
 * alignés sur l'API. Module sans dépendance (utilisé aussi par le mode démo).
 */

function roundTo(value: number, decimals: number): number {
    const factor = 10 ** decimals;
    return Math.round(value * factor) / factor;
}

/** Valeur bornée d'un réglage de planification (arrondie à l'entier ou au centime) ; non numérique = défaut. */
export function clampPlanningValue(key: PlanningSettingKey, value: unknown): number {
    const { min, max, decimals } = PLANNING_SETTING_BOUNDS[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) return USER_SETTINGS_DEFAULTS[key];
    return Math.min(max, Math.max(min, roundTo(value, decimals)));
}

/** Vrai si la valeur respecte les bornes et la précision de l'API (entier, ou 2 décimales). */
export function isValidPlanningValue(key: PlanningSettingKey, value: unknown): boolean {
    const { min, max, decimals } = PLANNING_SETTING_BOUNDS[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) return false;
    if (value < min || value > max) return false;
    return Math.abs(roundTo(value, decimals) - value) < 1e-9;
}

/**
 * Identifiants de sections retenus : chaînes au motif de l'API, sans doublon, 30 au plus ;
 * `dashboard` retiré quand la liste est celle des sections masquées.
 */
export function sanitizeModuleIds(value: unknown, forHiddenModules = false): string[] {
    if (!Array.isArray(value)) return [];
    const ids: string[] = [];
    for (const id of value) {
        if (typeof id !== 'string' || !NAV_MODULE_ID_PATTERN.test(id) || ids.includes(id)) continue;
        if (forHiddenModules && id === ALWAYS_VISIBLE_MODULE) continue;
        ids.push(id);
        if (ids.length === NAV_MODULE_LIST_MAX) break;
    }
    return ids;
}

/** Vrai si la liste est acceptée telle quelle par l'API (`hiddenModules` ou `navOrder`). */
export function isValidModuleList(value: unknown, forHiddenModules = false): boolean {
    if (!Array.isArray(value) || value.length > NAV_MODULE_LIST_MAX) return false;
    return sanitizeModuleIds(value, forHiddenModules).length === value.length;
}

/** Bornes les réglages de planification et nettoie les listes du menu (avant envoi, et à la lecture). */
export function normalizePlanningSettings(settings: UserSettings): UserSettings {
    const next: UserSettings = { ...settings };
    for (const key of PLANNING_SETTING_KEYS) next[key] = clampPlanningValue(key, settings[key]);
    next.hiddenModules = sanitizeModuleIds(settings.hiddenModules, true);
    next.navOrder = sanitizeModuleIds(settings.navOrder);
    next.dashboardHiddenWidgets = sanitizeModuleIds(settings.dashboardHiddenWidgets);
    next.homePage = (HOME_PAGES as readonly string[]).includes(settings.homePage) ? settings.homePage : USER_SETTINGS_DEFAULTS.homePage;
    const quiet = validQuietHours(settings.quietHoursStart, settings.quietHoursEnd);
    next.quietHoursStart = quiet?.start ?? null;
    next.quietHoursEnd = quiet?.end ?? null;
    next.defaultExpenseCategoryPublicId = settings.defaultExpenseCategoryPublicId?.trim() || null;
    next.defaultPaymentMethodPublicId = settings.defaultPaymentMethodPublicId?.trim() || null;
    next.showCents = settings.showCents !== false;
    next.rememberListFilters = settings.rememberListFilters === true;
    next.defaultBudgetPeriod = (BUDGET_PERIOD_OPTIONS as readonly string[]).includes(settings.defaultBudgetPeriod)
        ? settings.defaultBudgetPeriod
        : USER_SETTINGS_DEFAULTS.defaultBudgetPeriod;
    next.calendarHiddenLayers = sanitizeLayerKeys(settings.calendarHiddenLayers);
    return next;
}

/** Clés de calques retenues : au motif de l'API, sans doublon, 30 au plus. */
export function sanitizeLayerKeys(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    const keys: string[] = [];
    for (const key of value) {
        if (typeof key !== 'string' || !CALENDAR_LAYER_KEY_PATTERN.test(key) || keys.includes(key)) continue;
        keys.push(key);
        if (keys.length === NAV_MODULE_LIST_MAX) break;
    }
    return keys;
}

/** Heures calmes valides (deux heures entières 0–23, différentes), sinon null (désactivées). */
export function validQuietHours(start: unknown, end: unknown): { start: number; end: number } | null {
    const isHour = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 23;
    return isHour(start) && isHour(end) && start !== end ? { start, end } : null;
}

/**
 * Vrai si `hour` (0–23) tombe dans les heures calmes [début, fin[ ; une plage peut passer minuit (22 → 7).
 * Heures calmes absentes ou invalides : jamais.
 */
export function isQuietHour(hour: number, start: number | null, end: number | null): boolean {
    const quiet = validQuietHours(start, end);
    if (!quiet) return false;
    return quiet.start < quiet.end ? hour >= quiet.start && hour < quiet.end : hour >= quiet.start || hour < quiet.end;
}

/** Réponse de l'API complétée par les défauts (champs absents d'une API plus ancienne), planification bornée. */
export function withSettingsDefaults(raw: Partial<UserSettings> | null | undefined): UserSettings {
    return normalizePlanningSettings({ ...USER_SETTINGS_DEFAULTS, ...(raw ?? {}) });
}

/** Champs de planification ou du menu refusés par l'API dans un PUT / PATCH (clés présentes seulement). */
export function invalidPlanningFields(patch: UserSettingsPatch): string[] {
    const invalid: string[] = PLANNING_SETTING_KEYS.filter((key) => key in patch && !isValidPlanningValue(key, patch[key]));
    if ('hiddenModules' in patch && !isValidModuleList(patch.hiddenModules, true)) invalid.push('hiddenModules');
    if ('navOrder' in patch && !isValidModuleList(patch.navOrder)) invalid.push('navOrder');
    if ('dashboardHiddenWidgets' in patch && !isValidModuleList(patch.dashboardHiddenWidgets)) invalid.push('dashboardHiddenWidgets');
    return invalid;
}
