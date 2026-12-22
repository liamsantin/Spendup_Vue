import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { appSourceFiles } from '@/test/app-source';
import { MDI_ALIASES } from '../icons';

/** `$nom` entre guillemets qui n'est pas une icône : propriétés d'instance de Vue et des modèles. */
const NOT_ICONS = new Set(['attrs', 'el', 'values']);

describe('icônes des composants', () => {
    it('le jeu contient les icônes citées dans le code, et elles seules (une icône absente resterait vide)', () => {
        const cited = new Set<string>();
        for (const file of appSourceFiles().filter((name) => !name.endsWith('icons.ts'))) {
            for (const [, name] of fs.readFileSync(file, 'utf8').matchAll(/["'`]\$([a-zA-Z]+)["'`]/g)) {
                if (!NOT_ICONS.has(name)) cited.add(name);
            }
        }
        expect([...cited].sort()).toEqual(Object.keys(MDI_ALIASES).sort());
    });

    it('chaque icône est un tracé SVG', () => {
        for (const [name, path] of Object.entries(MDI_ALIASES)) expect(path, name).toMatch(/^svg:M[\d.,A-Za-z -]+Z?$/);
    });
});
