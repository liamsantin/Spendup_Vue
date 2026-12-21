import { getForeground, getLuma, parseColor } from './colors';

/**
 * Feuille de style des thèmes, produite à l'identique de Vuetify 3.12 (`vuetify/lib/composables/theme.js`, options
 * de l'application : pas de variations, utilitaires actifs, `!important`, sans portée ni couches) ; sortie de Vuetify,
 * phase 1.2. Un test compare le texte produit à celui de Vuetify pour les 12 thèmes.
 *
 * Les noms restent ceux de Vuetify (`--v-theme-*`, `.v-theme--<NOM>`, `.bg-*`, `.text-*`, `.border-*`) jusqu'au
 * renommage de la phase 8.
 */

/** Préfixe des variables et classes, celui de Vuetify jusqu'à la phase 8. */
export const THEME_PREFIX = 'v-';

type ThemeValue = string | number;

/** Thème tel que l'application le déclare (`LightTheme.ts`, `DarkTheme.ts`). */
export interface ThemeInput {
    dark?: boolean;
    colors?: Record<string, ThemeValue | undefined>;
    variables?: object;
    [key: string]: unknown;
}

/**
 * Thème complété : couleurs et variables de base de Vuetify, puis couleurs de texte `on-*` calculées. Type et non
 * interface : il doit rester assignable à `ThemeInput` (les thèmes de base passent par la même résolution).
 */
export type ResolvedTheme = {
    dark: boolean;
    colors: Record<string, string>;
    variables: Record<string, ThemeValue>;
};

/** Thèmes de base de Vuetify (`genDefaults`), complétés par chaque thème de l'application. */
const BASE_THEMES: Record<'light' | 'dark', ResolvedTheme> = {
    light: {
        dark: false,
        colors: {
            background: '#FFFFFF',
            surface: '#FFFFFF',
            'surface-bright': '#FFFFFF',
            'surface-light': '#EEEEEE',
            'surface-variant': '#424242',
            'on-surface-variant': '#EEEEEE',
            primary: '#1867C0',
            'primary-darken-1': '#1F5592',
            secondary: '#48A9A6',
            'secondary-darken-1': '#018786',
            error: '#B00020',
            info: '#2196F3',
            success: '#4CAF50',
            warning: '#FB8C00'
        },
        variables: {
            'border-color': '#000000',
            'border-opacity': 0.12,
            'high-emphasis-opacity': 0.87,
            'medium-emphasis-opacity': 0.6,
            'disabled-opacity': 0.38,
            'idle-opacity': 0.04,
            'hover-opacity': 0.04,
            'focus-opacity': 0.12,
            'selected-opacity': 0.08,
            'activated-opacity': 0.12,
            'pressed-opacity': 0.12,
            'dragged-opacity': 0.08,
            'theme-kbd': '#EEEEEE',
            'theme-on-kbd': '#000000',
            'theme-code': '#F5F5F5',
            'theme-on-code': '#000000'
        }
    },
    dark: {
        dark: true,
        colors: {
            background: '#121212',
            surface: '#212121',
            'surface-bright': '#ccbfd6',
            'surface-light': '#424242',
            'surface-variant': '#c8c8c8',
            'on-surface-variant': '#000000',
            primary: '#2196F3',
            'primary-darken-1': '#277CC1',
            secondary: '#54B6B2',
            'secondary-darken-1': '#48A9A6',
            error: '#CF6679',
            info: '#2196F3',
            success: '#4CAF50',
            warning: '#FB8C00'
        },
        variables: {
            'border-color': '#FFFFFF',
            'border-opacity': 0.12,
            'high-emphasis-opacity': 1,
            'medium-emphasis-opacity': 0.7,
            'disabled-opacity': 0.5,
            'idle-opacity': 0.1,
            'hover-opacity': 0.04,
            'focus-opacity': 0.12,
            'selected-opacity': 0.08,
            'activated-opacity': 0.12,
            'pressed-opacity': 0.16,
            'dragged-opacity': 0.08,
            'theme-kbd': '#424242',
            'theme-on-kbd': '#FFFFFF',
            'theme-code': '#343434',
            'theme-on-code': '#CCCCCC'
        }
    }
};

/** Fusion des valeurs définies : la base d'abord (même ordre des clés que Vuetify), puis le thème. */
function merge<T extends ThemeValue>(base: Record<string, T>, own: object | undefined): Record<string, T> {
    const out: Record<string, T> = { ...base };
    for (const [key, value] of Object.entries(own ?? {})) {
        if (value !== undefined) out[key] = value as T;
    }
    return out;
}

function resolve(name: string, theme: ThemeInput): ResolvedTheme {
    const base = theme.dark || name === 'dark' ? BASE_THEMES.dark : BASE_THEMES.light;
    const colors = merge(base.colors, theme.colors) as Record<string, string>;
    const onColors: Record<string, string> = {};
    for (const key of Object.keys(colors)) {
        if (key.startsWith('on-') || colors[`on-${key}`]) continue;
        onColors[`on-${key}`] = getForeground(parseColor(colors[key]));
    }
    return {
        dark: theme.dark ?? base.dark,
        colors: { ...colors, ...onColors },
        variables: merge(base.variables, theme.variables)
    };
}

/**
 * Thèmes complétés, dans l'ordre de Vuetify : ses thèmes de base `light` et `dark` (toujours présents dans sa feuille),
 * puis ceux de l'application.
 */
export function resolveThemes(themes: Record<string, ThemeInput>): Record<string, ResolvedTheme> {
    // Un thème de l'application nommé `light` ou `dark` remplace celui de base, à sa place (comme chez Vuetify).
    const all: Record<string, ThemeInput> = { light: BASE_THEMES.light, dark: BASE_THEMES.dark, ...themes };
    return Object.fromEntries(Object.entries(all).map(([name, theme]) => [name, resolve(name, theme)]));
}

function cssVariables(theme: ResolvedTheme): string[] {
    const lightOverlay = theme.dark ? 2 : 1;
    const darkOverlay = theme.dark ? 1 : 2;
    const lines: string[] = [];
    for (const [key, value] of Object.entries(theme.colors)) {
        const rgb = parseColor(value);
        lines.push(`--${THEME_PREFIX}theme-${key}: ${rgb.r},${rgb.g},${rgb.b}`);
        if (!key.startsWith('on-')) {
            lines.push(`--${THEME_PREFIX}theme-${key}-overlay-multiplier: ${getLuma(value) > 0.18 ? lightOverlay : darkOverlay}`);
        }
    }
    for (const [key, value] of Object.entries(theme.variables)) {
        const color = typeof value === 'string' && value.startsWith('#') ? parseColor(value) : undefined;
        lines.push(`--${THEME_PREFIX}${key}: ${color ? `${color.r}, ${color.g}, ${color.b}` : value}`);
    }
    return lines;
}

function cssClass(lines: string[], selector: string, content: string[]): void {
    lines.push(`${selector} {\n`, ...content.map((line) => `  ${line};\n`), '}\n');
}

/**
 * Texte de la feuille : variables du thème global sur `:root`, une classe `.v-theme--<NOM>` par thème, puis les
 * classes utilitaires de couleur. `globalTheme` est le thème global de Vuetify (`defaultTheme`), qui ne change pas
 * dans l'application (la bascule passe par la classe du thème sur `v-app`).
 */
export function buildThemeStylesheet(themes: Record<string, ThemeInput>, globalTheme: string): string {
    const resolved = resolveThemes(themes);
    const current = resolved[globalTheme];
    if (!current) throw new Error(`Thème global inconnu : ${globalTheme}`);
    const lines: string[] = [];
    if (current.dark) cssClass(lines, ':root', ['color-scheme: dark']);
    cssClass(lines, ':root', cssVariables(current));
    for (const [name, theme] of Object.entries(resolved)) {
        cssClass(lines, `.${THEME_PREFIX}theme--${name}`, [`color-scheme: ${theme.dark ? 'dark' : 'normal'}`, ...cssVariables(theme)]);
    }
    const bgLines: string[] = [];
    const fgLines: string[] = [];
    const important = ' !important';
    const colors = new Set(Object.values(resolved).flatMap((theme) => Object.keys(theme.colors)));
    for (const key of colors) {
        if (key.startsWith('on-')) {
            cssClass(fgLines, `.${key}`, [`color: rgb(var(--${THEME_PREFIX}theme-${key}))${important}`]);
        } else {
            cssClass(bgLines, `.bg-${key}`, [
                `--${THEME_PREFIX}theme-overlay-multiplier: var(--${THEME_PREFIX}theme-${key}-overlay-multiplier)`,
                `background-color: rgb(var(--${THEME_PREFIX}theme-${key}))${important}`,
                `color: rgb(var(--${THEME_PREFIX}theme-on-${key}))${important}`
            ]);
            cssClass(fgLines, `.text-${key}`, [`color: rgb(var(--${THEME_PREFIX}theme-${key}))${important}`]);
            cssClass(fgLines, `.border-${key}`, [`--${THEME_PREFIX}border-color: var(--${THEME_PREFIX}theme-${key})`]);
        }
    }
    lines.push(...bgLines, ...fgLines);
    return lines.map((line, i) => (i === 0 ? line : `    ${line}`)).join('');
}

/** Classe d'un thème (`v-theme--BLUE_THEME`), celle que Vuetify pose sur `v-app` et les surcouches. */
export function themeClassName(name: string): string {
    return `${THEME_PREFIX}theme--${name}`;
}
