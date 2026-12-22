import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { de, en, fr, it as itMessages } from 'vuetify/locale';
import { appSourceFiles, usedVuetifyFiles } from '@/test/vuetify-usage';
import { VUETIFY_MESSAGES, type VuetifyMessages } from '../vuetify-messages';

/**
 * Textes de Vuetify (sortie de Vuetify, phase 1.6) : mêmes textes que `vuetify/locale`, et aucune clé appelée qui
 * manque (une clé absente s'afficherait telle quelle, `$vuetify.close`).
 */

const ORIGINALS: Record<keyof typeof VUETIFY_MESSAGES, object> = { fr, en, 'de-CH': de, 'it-CH': itMessages };

/** Clés composées par le code (gabarits) : chaque famille et ses valeurs possibles. */
const DYNAMIC_KEYS: Record<string, string[]> = {
    // Icônes des champs (`inputIcon.ts`)
    '$vuetify.input.${LOCALE_KEYS[name]}': ['input.clear', 'input.prependAction', 'input.appendAction'],
    // Case d'un jour (`KitCalendarDays.ts`)
    "$vuetify.datePicker.ariaLabel.${day.isToday ? 'currentDate' : 'selectDate'}": [
        'datePicker.ariaLabel.selectDate',
        'datePicker.ariaLabel.currentDate'
    ],
    // Boutons du mois et de l'année (`KitCalendarControls.ts`, AppDatePicker et banc)
    '$vuetify.datePicker.ariaLabel.${key}': ['datePicker.ariaLabel.selectMonth', 'datePicker.ariaLabel.selectYear']
};

function lookup(messages: object, key: string): unknown {
    return key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages);
}

function leaves(messages: VuetifyMessages, prefix = ''): string[] {
    return Object.entries(messages).flatMap(([key, value]) =>
        typeof value === 'string' ? [prefix + key] : leaves(value, `${prefix}${key}.`)
    );
}

function calledKeys(files: string[]): { keys: Set<string>; unknownTemplates: string[] } {
    const keys = new Set<string>();
    const unknownTemplates: string[] = [];
    for (const file of files) {
        const text = fs.readFileSync(file, 'utf8');
        for (const match of text.matchAll(/["'`]\$vuetify\.([\w.]+)["'`]/g)) keys.add(match[1]);
        for (const match of text.matchAll(/`(\$vuetify\.[\w.]*\$\{[^}]+\})`/g)) {
            const family = DYNAMIC_KEYS[match[1]];
            if (family) family.forEach((key) => keys.add(key));
            else unknownTemplates.push(`${file} : ${match[1]}`);
        }
    }
    return { keys, unknownTemplates };
}

describe('textes de Vuetify repris (4 langues)', () => {
    it('reprend chaque texte de vuetify/locale tel quel', () => {
        for (const [locale, messages] of Object.entries(VUETIFY_MESSAGES)) {
            for (const key of leaves(messages)) {
                expect(lookup(messages, key), `${locale} ${key}`).toBe(lookup(ORIGINALS[locale as keyof typeof ORIGINALS], key));
            }
        }
    });

    it('a les mêmes clés dans les 4 langues', () => {
        const reference = leaves(VUETIFY_MESSAGES.fr).sort();
        for (const messages of Object.values(VUETIFY_MESSAGES)) expect(leaves(messages).sort()).toEqual(reference);
    });

    it("couvre les clés appelées par les composants Vuetify utilisés et par l'application", () => {
        const { keys, unknownTemplates } = calledKeys([...usedVuetifyFiles(), ...appSourceFiles()]);
        expect(unknownTemplates).toEqual([]);
        expect(keys.size).toBeGreaterThan(15);
        const present = new Set(leaves(VUETIFY_MESSAGES.fr));
        expect([...keys].filter((key) => !present.has(key))).toEqual([]);
    });
});
