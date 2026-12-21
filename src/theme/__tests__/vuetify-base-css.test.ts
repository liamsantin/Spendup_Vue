import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import postcss from 'postcss';
import { buildVuetifyBaseCss, OUTPUT, VUETIFY_MAIN_CSS } from '../../../scripts/build-vuetify-base-css.mjs';

/**
 * Base CSS maison (sortie de Vuetify, phases 1.3 et 1.4) : copie filtrée de `vuetify/styles`.
 * Une classe utilitaire ajoutée au code sans régénérer le fichier fait échouer ce test.
 */

const ROOT = path.resolve(__dirname, '../../..');

function rules(css: string): string[] {
    const out: string[] = [];
    postcss.parse(css).walkRules((rule) => {
        const parent =
            rule.parent?.type === 'atrule' ? `@${(rule.parent as postcss.AtRule).name} ${(rule.parent as postcss.AtRule).params} ` : '';
        out.push(`${parent}${rule.selector} { ${rule.nodes.map((node) => node.toString()).join('; ')} }`);
    });
    return out;
}

describe('base CSS maison (copie de vuetify/styles)', () => {
    const file = fs.readFileSync(path.join(ROOT, OUTPUT), 'utf8');

    it('est à jour : régénérer avec `node scripts/build-vuetify-base-css.mjs`', () => {
        expect(file).toBe(buildVuetifyBaseCss(ROOT));
    });

    it('ne contient que des règles de vuetify/styles, dans le même ordre et au caractère près', () => {
        const source = rules(fs.readFileSync(path.join(ROOT, VUETIFY_MAIN_CSS), 'utf8'));
        const copy = rules(file);
        let index = 0;
        for (const rule of copy) {
            index = source.indexOf(rule, index);
            expect(index, rule).toBeGreaterThanOrEqual(0);
            index += 1;
        }
    });

    // `.v-application` vient de VApp.css (composant, repris avec `v-app` en phase 6), pas de vuetify/styles.
    it('garde la base (remise à zéro, html, :root, typographie), les élévations et les classes utilisées', () => {
        const selectors = rules(file).map((rule) => rule.split(' { ')[0].replace(/\s+/g, ' '));
        for (const expected of [
            'html',
            '*, ::before, ::after',
            ':root',
            '.text-h6',
            '.text-body-1',
            '.elevation-2',
            '.d-flex',
            '.text-none'
        ]) {
            expect(
                selectors.some((selector) => selector.endsWith(expected)),
                expected
            ).toBe(true);
        }
    });
});
