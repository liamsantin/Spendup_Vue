import { computed, inject, provide, ref, toRef, type Ref } from 'vue';
import type { AppLocale } from '@/plugins/i18n';
import { themeClassName } from '@/theme/engine/stylesheet';
import { DEFAULT_THEME } from '@/theme/themes';
import { uiText } from '@/utils/locales/ui-messages';

/**
 * Thème, langue et sens d'écriture lus par les composants maison : reprise de `provideTheme`,
 * `provideLocale` et `useRtl` de Vuetify 3.12.8 (licence MIT). Ils viennent du plus proche fournisseur
 * (`<AppRoot :theme>`, prop `theme` d'un composant, `<AppLocaleProvider :locale>`), sinon des réglages de l'application.
 */

const THEME_KEY = Symbol.for('app:theme');
const LOCALE_KEY = Symbol.for('app:locale');

export interface ThemeInstance {
    name: Readonly<Ref<string>>;
    themeClasses: Readonly<Ref<string>>;
}

export const themeProps = { theme: String };

const ROOT_THEME: ThemeInstance = { name: ref(DEFAULT_THEME), themeClasses: ref(themeClassName(DEFAULT_THEME)) };

export function useTheme(): ThemeInstance {
    return inject(THEME_KEY, ROOT_THEME);
}

export function provideTheme(props: { theme?: string }): ThemeInstance {
    const parent = useTheme();
    const name = toRef(() => props.theme ?? parent.name.value);
    const theme: ThemeInstance = { name, themeClasses: toRef(() => themeClassName(name.value)) };
    provide(THEME_KEY, theme);
    return theme;
}

export interface LocaleInstance {
    /** Langue des textes (`fr`, `de-CH`…). */
    current: Readonly<Ref<string>>;
    isRtl: Readonly<Ref<boolean>>;
    rtlClasses: Readonly<Ref<string>>;
    /** Texte d'une clé `$ui.*` dans la langue fournie ; un texte ordinaire est rendu tel quel. */
    t: (key: string, ...params: unknown[]) => string;
}

function localeInstance(current: Readonly<Ref<string>>, isRtl: Readonly<Ref<boolean>>): LocaleInstance {
    return {
        current,
        isRtl,
        rtlClasses: toRef(() => `app-locale--is-${isRtl.value ? 'rtl' : 'ltr'}`),
        t: (key, ...params) => uiText(current.value, key, params)
    };
}

/** Langue hors de tout `AppLocaleProvider`, celle du départ de l'application (`plugins/i18n`, non chargé ici). */
const ROOT_LANGUAGE: AppLocale = 'fr';
/** Les 4 langues de l'application s'écrivent de gauche à droite : la prop `rtl` d'`AppLocaleProvider` est seule à l'inverser. */
const ROOT_LOCALE = localeInstance(ref(ROOT_LANGUAGE), ref(false));

export function useLocale(): LocaleInstance {
    return inject(LOCALE_KEY, ROOT_LOCALE);
}

export function useRtl(): Pick<LocaleInstance, 'isRtl' | 'rtlClasses'> {
    return useLocale();
}

/** Autre langue (textes, dates, sens d'écriture) pour les composants contenus. */
export function provideLocale(props: { locale?: string; rtl?: boolean }): LocaleInstance {
    const parent = useLocale();
    const locale = localeInstance(
        computed(() => props.locale ?? parent.current.value),
        computed(() => props.rtl ?? false)
    );
    provide(LOCALE_KEY, locale);
    return locale;
}
