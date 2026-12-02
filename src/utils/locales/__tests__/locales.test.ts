import { describe, expect, it } from 'vitest';
import { localeToAppLocale } from '@/features/user-settings/mappers';
import { isAppLocale } from '@/plugins/i18n';
import de from '@/utils/locales/de.json';
import en from '@/utils/locales/en.json';
import fr from '@/utils/locales/fr.json';
import itMessages from '@/utils/locales/it.json';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Map<string, string> {
    const out = new Map<string, string>();
    for (const [key, value] of Object.entries(tree)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'string') out.set(path, value);
        else for (const [k, v] of flatten(value, path)) out.set(k, v);
    }
    return out;
}

const placeholders = (text: string) => [...new Set(text.match(/\{[A-Za-z_][A-Za-z0-9_]*\}/g) ?? [])].sort();
const reference = flatten(fr as Tree);

describe('langues de l’interface', () => {
    it.each([
        ['en', en],
        ['de-CH', de],
        ['it-CH', itMessages]
    ])('%s a exactement les clés du français, avec les mêmes variables', (_name, messages) => {
        const translated = flatten(messages as Tree);
        expect([...translated.keys()].sort()).toEqual([...reference.keys()].sort());
        for (const [key, source] of reference) {
            const target = translated.get(key) ?? '';
            expect(placeholders(target), key).toEqual(placeholders(source));
            expect(target.trim().length > 0 || source.trim().length === 0, key).toBe(true);
        }
    });

    it('la langue des réglages choisit la locale de l’interface (allemand et italien suisses)', () => {
        expect(localeToAppLocale('de-CH')).toBe('de-CH');
        expect(localeToAppLocale('de')).toBe('de-CH');
        expect(localeToAppLocale('it-CH')).toBe('it-CH');
        expect(localeToAppLocale('fr-CH')).toBe('fr');
        expect(localeToAppLocale('en-US')).toBe('en');
        expect(localeToAppLocale('es-ES')).toBe('fr');
        expect(isAppLocale('de-CH')).toBe(true);
        expect(isAppLocale('de')).toBe(false);
    });
});
