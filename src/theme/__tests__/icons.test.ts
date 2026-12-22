import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aliases as vuetifyAliases } from 'vuetify/iconsets/mdi-svg';
import { appSourceFiles, usedVuetifyFiles } from '@/test/vuetify-usage';
import { MDI_ALIASES, mdiPath, type MdiAlias } from '../icons';

/**
 * Icônes maison (sortie de Vuetify, phase 1.5) : mêmes tracés que Vuetify, et aucun alias appelé qui manque
 * (un alias absent retomberait sur la police `mdi`, non chargée : icône vide).
 */

const ALIAS_NAMES = new Set(Object.keys(vuetifyAliases));

function citedAliases(text: string): string[] {
    return [...text.matchAll(/["'`]\$([a-zA-Z]+)["'`]/g)].map((match) => match[1]).filter((name) => ALIAS_NAMES.has(name));
}

describe('icônes maison (tracés mdi de Vuetify)', () => {
    it('reprend chaque tracé de vuetify/iconsets/mdi-svg tel quel', () => {
        for (const [name, value] of Object.entries(MDI_ALIASES)) {
            expect(value, name).toBe(vuetifyAliases[name]);
        }
    });

    it('couvre les alias appelés par les composants Vuetify utilisés', () => {
        const called = new Set<string>();
        for (const file of usedVuetifyFiles()) {
            const text = fs.readFileSync(file, 'utf8');
            citedAliases(text).forEach((name) => called.add(name));
            // VAlert : icône du type (`$${props.type}`).
            if (text.includes('`$${props.type}`')) ['success', 'info', 'warning', 'error'].forEach((name) => called.add(name));
        }
        // Baisse à chaque phase (7 en phase 4) : les composants maison citent leurs alias eux-mêmes (cas suivant).
        expect(called.size).toBeGreaterThan(0);
        expect([...called].filter((name) => !(name in MDI_ALIASES))).toEqual([]);
    });

    it("couvre les alias cités par l'application", () => {
        const cited = new Set(appSourceFiles().flatMap((file) => citedAliases(fs.readFileSync(file, 'utf8'))));
        expect(cited.size).toBeGreaterThan(10);
        expect([...cited].filter((name) => !(name in MDI_ALIASES))).toEqual([]);
    });

    it('donne le tracé nu pour un <path d> maison', () => {
        const name: MdiAlias = 'dropdown';
        expect(mdiPath(name)).toBe('M7,10L12,15L17,10H7Z');
    });
});
