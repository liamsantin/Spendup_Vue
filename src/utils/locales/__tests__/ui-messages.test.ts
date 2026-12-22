import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { appSourceFiles } from '@/test/app-source';
import { UI_MESSAGES, uiText, type UiMessages } from '../ui-messages';

/** Clés composées par le code : début commun, et fins possibles. */
const COMPOSED: Record<string, string[]> = {
    // Icônes des champs (`inputIcon.ts`)
    'input.': ['clear', 'prependAction', 'appendAction'],
    // Calendrier : case d'un jour, boutons du mois et de l'année
    'datePicker.ariaLabel.': ['selectDate', 'currentDate', 'selectMonth', 'selectYear']
};

function leaves(messages: UiMessages, prefix = ''): string[] {
    return Object.entries(messages).flatMap(([key, value]) =>
        typeof value === 'string' ? [prefix + key] : leaves(value, `${prefix}${key}.`)
    );
}

describe('textes des composants', () => {
    it('mêmes clés dans les 4 langues', () => {
        for (const messages of Object.values(UI_MESSAGES)) expect(leaves(messages)).toEqual(leaves(UI_MESSAGES.fr));
    });

    it('chaque clé appelée par le code a un texte, et chaque texte est appelé', () => {
        const called = new Set<string>();
        for (const file of appSourceFiles().filter((name) => !name.endsWith('ui-messages.ts'))) {
            for (const [, key, end] of fs.readFileSync(file, 'utf8').matchAll(/["'`]\$ui\.([\w.]+)(["'`]|\$\{)/g)) {
                if (end !== '${') called.add(key);
                else (COMPOSED[key] ?? [`${file} : famille ${key}`]).forEach((last) => called.add(key + last));
            }
        }
        expect([...called].sort()).toEqual(leaves(UI_MESSAGES.fr).sort());
    });

    it('insère les valeurs, et rend tel quel un texte ordinaire ou une clé inconnue', () => {
        expect(uiText('fr', '$ui.input.clear', ['Montant'])).toBe('Vider Montant');
        expect(uiText('de-CH', '$ui.datePicker.ariaLabel.currentDate', ['15. Dezember'])).toBe('Heute, 15. Dezember');
        expect(uiText('fr', 'Aucun résultat')).toBe('Aucun résultat');
        expect(uiText('fr', '$ui.inconnu')).toBe('$ui.inconnu');
        expect(uiText('nl', '$ui.close')).toBe('Close');
    });
});
