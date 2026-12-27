import { demoDb } from '@/features/demo/db';
import type { CountriesResult } from '@/features/countries/types';

/** Pays proposés en démo : la Suisse et ses voisins, nommés dans la langue des réglages et triés par nom comme l'API. */
const COUNTRIES: readonly (readonly [code: string, codeAlpha3: string])[] = [
    ['CH', 'CHE'],
    ['DE', 'DEU'],
    ['AT', 'AUT'],
    ['FR', 'FRA'],
    ['IT', 'ITA'],
    ['LI', 'LIE']
];

export function demoCountries(): CountriesResult {
    const { locale } = demoDb().settings;
    const names = new Intl.DisplayNames([locale], { type: 'region' });
    const items = COUNTRIES.map(([code, codeAlpha3], index) => ({ id: index + 1, code, codeAlpha3, name: names.of(code) ?? code }));
    return { items: items.sort((a, b) => a.name.localeCompare(b.name, locale)) };
}
