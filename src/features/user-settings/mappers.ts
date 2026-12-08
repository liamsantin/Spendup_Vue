import { useAppSettingsStore } from '@/app/stores/app-settings-store';
import { isAppLocale, type AppLocale } from '@/plugins/i18n';
import { HEX_TO_DARK_THEME, HEX_TO_LIGHT_THEME, normalizeHex } from '@/features/user-settings/themeColorOptions';
import {
    IDLE_LOGOUT_MINUTES_MAX,
    IDLE_LOGOUT_MINUTES_MIN,
    TRUSTED_DEVICE_DAYS_MAX,
    TRUSTED_DEVICE_DAYS_MIN,
    type ThemeActive,
    type UserSettings,
    type UserSettingsPatch
} from '@/features/user-settings/types';

function clampInt(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, Math.round(value)));
}

/** Normalise les champs sécurité avant PUT (aligné validation API). */
export function normalizeSecuritySettings(settings: UserSettings): UserSettings {
    const idle = settings.idleLogoutMinutes;
    const idleLogoutMinutes =
        idle == null || !Number.isFinite(idle) ? null : clampInt(idle, IDLE_LOGOUT_MINUTES_MIN, IDLE_LOGOUT_MINUTES_MAX);

    return {
        ...settings,
        idleLogoutMinutes,
        trustedDeviceDurationDays: clampInt(settings.trustedDeviceDurationDays, TRUSTED_DEVICE_DAYS_MIN, TRUSTED_DEVICE_DAYS_MAX),
        require2faForSensitiveActions: !!settings.require2faForSensitiveActions
    };
}

/** Mappe la locale des réglages (`fr-CH`, `en-US`, `de-CH`, `it-CH`…) → locale i18n `fr` / `en` / `de-CH` / `it-CH`. */
export function localeToAppLocale(locale: string): AppLocale {
    const base = locale.trim().toLowerCase().split('-')[0] ?? 'fr';
    if (base === 'de') return 'de-CH';
    if (base === 'it') return 'it-CH';
    return isAppLocale(base) ? base : 'fr';
}

/** `true` si le système demande le mode sombre (`prefers-color-scheme`). */
function systemPrefersDark(): boolean {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
        : false;
}

/** Mode sombre effectif : `dark`, ou `system` quand le système le demande. */
export function resolveDarkMode(themeActive: ThemeActive, prefersDark: boolean): boolean {
    if (themeActive === 'dark') return true;
    if (themeActive === 'system') return prefersDark;
    return false;
}

/**
 * Thème Vuetify à appliquer : la couleur choisie (jour ou nuit) donne la famille ;
 * une couleur hors catalogue garde la famille courante, dans la bonne variante claire ou sombre.
 */
export function resolveVuetifyTheme(settings: UserSettings, dark: boolean, currentTheme: string): string {
    const hex = normalizeHex(dark ? settings.themeDarkColor : settings.themeColor);
    const mapped = dark ? HEX_TO_DARK_THEME[hex] : HEX_TO_LIGHT_THEME[hex];
    if (mapped) return mapped;
    const family = currentTheme.replace(/^DARK_/, '');
    return dark ? `DARK_${family}` : family;
}

let lastApplied: UserSettings | null = null;
let systemListenerBound = false;

function applyTheme(settings: UserSettings) {
    const app = useAppSettingsStore();
    const dark = resolveDarkMode(settings.themeActive, systemPrefersDark());
    app.SET_THEME(resolveVuetifyTheme(settings, dark, app.actTheme));
}

/** Suit les changements du système tant que le réglage vaut `system`. */
function bindSystemThemeListener() {
    if (systemListenerBound || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    if (typeof query.addEventListener !== 'function') return;
    query.addEventListener('change', () => {
        if (lastApplied?.themeActive === 'system') applyTheme(lastApplied);
    });
    systemListenerBound = true;
}

/** Applique les settings API au runtime (i18n + thème Vuetify clair / sombre / système). */
export function applyUserSettingsToRuntime(settings: UserSettings) {
    const app = useAppSettingsStore();
    app.SET_LOCALE(localeToAppLocale(settings.locale));
    lastApplied = settings;
    applyTheme(settings);
    bindSystemThemeListener();
}

/** Égalité de valeur : les listes (`hiddenModules`, `navOrder`, `dashboardHiddenWidgets`) sont comparées élément par élément. */
function sameValue(a: unknown, b: unknown): boolean {
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((value, index) => value === b[index]);
    return a === b;
}

export function cloneSettings(settings: UserSettings): UserSettings {
    return {
        ...settings,
        hiddenModules: [...(settings.hiddenModules ?? [])],
        navOrder: [...(settings.navOrder ?? [])],
        dashboardHiddenWidgets: [...(settings.dashboardHiddenWidgets ?? [])],
        calendarHiddenLayers: [...(settings.calendarHiddenLayers ?? [])]
    };
}

export function settingsEqual(a: UserSettings, b: UserSettings): boolean {
    const keys = Object.keys(a) as (keyof UserSettings)[];
    return keys.every((key) => sameValue(a[key], b[key]));
}

/**
 * Diff draft vs baseline pour PATCH : seules les clés dont la valeur a changé.
 * Inclut les passages à `null` (ex. `idleLogoutMinutes` désactivé).
 */
export function diffSettings(current: UserSettings, baseline: UserSettings): UserSettingsPatch {
    const patch: UserSettingsPatch = {};
    const keys = Object.keys(current) as (keyof UserSettings)[];
    for (const key of keys) {
        if (!sameValue(current[key], baseline[key])) {
            const value = current[key];
            (patch as Record<string, unknown>)[key] = Array.isArray(value) ? [...value] : value;
        }
    }
    // L'API attend les deux heures calmes ensemble.
    if ('quietHoursStart' in patch || 'quietHoursEnd' in patch) {
        patch.quietHoursStart = current.quietHoursStart;
        patch.quietHoursEnd = current.quietHoursEnd;
    }
    return patch;
}

export function isEmptySettingsPatch(patch: UserSettingsPatch): boolean {
    return Object.keys(patch).length === 0;
}
