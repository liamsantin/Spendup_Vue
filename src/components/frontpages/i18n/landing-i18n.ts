/**
 * Textes du site public (accueil, fonctionnalités, tarifs, à propos, contact, téléchargements, en-tête et pied de
 * page), sous la clé `landing.*`. Ils vivent à part des traductions de l'application : le français arrive avec les
 * pages publiques, les trois autres langues seulement quand un visiteur les choisit. Les pages légales restent en
 * français.
 *
 * Langue d'un visiteur : son choix dans le pied de page (gardé dans le navigateur, une préférence d'affichage), sinon
 * la langue du navigateur, sinon le français. Une personne connectée garde la langue de ses réglages.
 */
import { useI18n } from 'vue-i18n';
import { i18n, loadLocaleMessages, isAppLocale, setI18nLocale, type AppLocale } from '@/plugins/i18n';
import fr from './fr.json';

/** Clé du stockage local : le choix de langue d'un visiteur. */
export const PUBLIC_LOCALE_KEY = 'spendup_public_locale';

/** Les quatre langues du sélecteur, dans l'ordre affiché. */
export const PUBLIC_LOCALES: ReadonlyArray<{ code: AppLocale; label: string; name: string }> = [
    { code: 'de-CH', label: 'DE', name: 'Deutsch' },
    { code: 'fr', label: 'FR', name: 'Français' },
    { code: 'it-CH', label: 'IT', name: 'Italiano' },
    { code: 'en', label: 'EN', name: 'English' }
];

const loaders: Record<Exclude<AppLocale, 'fr'>, () => Promise<{ default: unknown }>> = {
    en: () => import('./en.json'),
    'de-CH': () => import('./de.json'),
    'it-CH': () => import('./it.json')
};

i18n.global.mergeLocaleMessage('fr', { landing: fr } as never);
const merged = new Set<AppLocale>(['fr']);

/**
 * Charge les textes publics d'une langue, après ceux de l'application : `loadLocaleMessages` remplace les messages de
 * la langue, il doit donc passer avant la fusion.
 */
export async function loadLandingMessages(locale: AppLocale): Promise<void> {
    if (merged.has(locale)) return;
    await loadLocaleMessages(locale);
    const module = await loaders[locale as Exclude<AppLocale, 'fr'>]();
    i18n.global.mergeLocaleMessage(locale, { landing: module.default } as never);
    merged.add(locale);
}

/** Choix enregistré par le visiteur, ou `null`. */
export function storedPublicLocale(): AppLocale | null {
    try {
        const value = localStorage.getItem(PUBLIC_LOCALE_KEY);
        return isAppLocale(value) ? value : null;
    } catch {
        return null;
    }
}

/** Première langue du navigateur parmi les quatre (de, fr, it, en), ou `null`. */
export function browserPublicLocale(languages: readonly string[] = navigatorLanguages()): AppLocale | null {
    for (const raw of languages) {
        const base = raw.toLowerCase().split('-')[0];
        if (base === 'de') return 'de-CH';
        if (base === 'it') return 'it-CH';
        if (base === 'fr') return 'fr';
        if (base === 'en') return 'en';
    }
    return null;
}

function navigatorLanguages(): readonly string[] {
    if (typeof navigator === 'undefined') return [];
    return navigator.languages?.length ? navigator.languages : navigator.language ? [navigator.language] : [];
}

/** Langue d'un visiteur à l'arrivée : son choix, sinon celle du navigateur, sinon le français. */
export function initialPublicLocale(): AppLocale {
    return storedPublicLocale() ?? browserPublicLocale() ?? 'fr';
}

/** Change la langue du site (et de l'interface) ; `remember` garde le choix pour les prochaines visites. */
export async function setPublicLocale(locale: AppLocale, remember = true): Promise<void> {
    if (remember) {
        try {
            localStorage.setItem(PUBLIC_LOCALE_KEY, locale);
        } catch {
            // stockage indisponible : le choix vaut pour cette visite
        }
    }
    try {
        await loadLandingMessages(locale);
    } catch {
        return; // réseau indisponible : on garde la langue courante
    }
    await setI18nLocale(locale);
}

let applied = false;

/**
 * Applique une fois la langue du visiteur à l'arrivée sur une page publique. Une personne connectée garde celle de ses
 * réglages (déjà appliquée), mais ses textes publics sont chargés.
 */
export function applyInitialPublicLocale(authenticated: boolean): Promise<void> {
    const current = i18n.global.locale.value as AppLocale;
    if (authenticated || applied) return loadLandingMessages(current).catch(() => undefined);
    applied = true;
    const locale = initialPublicLocale();
    return locale === current ? Promise.resolve() : setPublicLocale(locale, false);
}

/** `t` et la langue courante, pour les composants du site public. */
export function useLandingI18n() {
    const { t, locale } = useI18n();
    return { t, locale };
}

/** Réinitialise l'état du module (tests). */
export function resetLandingI18nForTests() {
    applied = false;
}
