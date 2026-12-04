import fr from './fr.json';

/**
 * Le français est le repli de toutes les langues : il reste dans le bundle initial.
 * Les trois autres langues (environ 1 Mo) sont chargées à la demande (`loadLocaleMessages`).
 */
export type MessageSchema = typeof fr;

export const baseMessages = { fr };

export const localeLoaders = {
    en: () => import('./en.json'),
    'de-CH': () => import('./de.json'),
    'it-CH': () => import('./it.json')
} as const;

export default baseMessages;
