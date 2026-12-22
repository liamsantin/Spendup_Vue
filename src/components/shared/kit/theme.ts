import { computed, inject, provide, toRef, type Ref } from 'vue';

/**
 * Thème et sens d'écriture lus par les composants maison (sortie de Vuetify, phase 3) : reprise de `provideTheme`,
 * `useTheme` et `useRtl` de Vuetify 3.12.8 (licence MIT), sur les mêmes clés d'injection. Le thème vient du plus proche
 * fournisseur (`<AppRoot :theme>`, prop `theme` d'un composant).
 */

export const THEME_KEY = Symbol.for('vuetify:theme');
export const LOCALE_KEY = Symbol.for('vuetify:locale');

export interface ThemeInstance {
    isDisabled: boolean;
    prefix: string;
    name: Readonly<Ref<string>>;
    themes: Ref<Record<string, unknown>>;
    current: Readonly<Ref<unknown>>;
    themeClasses: Readonly<Ref<string | undefined>>;
    [key: string]: unknown;
}

export const themeProps = { theme: String };

export function useTheme(): ThemeInstance {
    const theme = inject<ThemeInstance | null>(THEME_KEY, null);
    if (!theme) throw new Error('[App] Thème introuvable (Vuetify non installé)');
    return theme;
}

export function provideTheme(props: { theme?: string }): ThemeInstance {
    const theme = useTheme();
    const name = toRef(() => props.theme ?? theme.name.value);
    const current = toRef(() => theme.themes.value[name.value]);
    const themeClasses = toRef(() => (theme.isDisabled ? undefined : `${theme.prefix}theme--${name.value}`));
    const newTheme: ThemeInstance = { ...theme, name, current, themeClasses };
    provide(THEME_KEY, newTheme);
    return newTheme;
}

interface LocaleInstance {
    isRtl: Readonly<Ref<boolean>>;
    rtlClasses: Readonly<Ref<string>>;
}

interface LocaleRoot extends LocaleInstance {
    rtl: Ref<Record<string, boolean>>;
    provide: (props: Record<string, unknown>) => { current: Ref<string> } & Record<string, unknown>;
}

/** `provideLocale` de Vuetify : autre langue (textes, dates, sens d'écriture) pour les composants contenus. */
export function provideLocale(props: { locale?: string; rtl?: boolean; [key: string]: unknown }): LocaleInstance {
    const locale = inject<LocaleRoot | null>(LOCALE_KEY, null);
    if (!locale) throw new Error('[App] Langue introuvable (Vuetify non installé)');
    const i18n = locale.provide(props);
    const isRtl = computed(() => props.rtl ?? locale.rtl.value[i18n.current.value] ?? false);
    const rtlClasses = toRef(() => `v-locale--is-${isRtl.value ? 'rtl' : 'ltr'}`);
    provide(LOCALE_KEY, { ...i18n, isRtl, rtl: locale.rtl, rtlClasses });
    return { isRtl, rtlClasses };
}

export function useRtl(): LocaleInstance {
    const locale = inject<LocaleInstance | null>(LOCALE_KEY, null);
    if (!locale) throw new Error('[App] Langue introuvable (Vuetify non installé)');
    return { isRtl: locale.isRtl, rtlClasses: locale.rtlClasses };
}

interface LocaleTranslator {
    t: (key: string, ...params: unknown[]) => string;
}

/** `useLocale` de Vuetify : traductions (`$vuetify.*`) de la langue fournie. */
export function useLocale(): LocaleTranslator {
    const locale = inject<LocaleTranslator | null>(LOCALE_KEY, null);
    if (!locale) throw new Error('[App] Langue introuvable (Vuetify non installé)');
    return locale;
}
