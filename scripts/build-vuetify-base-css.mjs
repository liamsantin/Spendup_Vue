#!/usr/bin/env node
/**
 * Base CSS et classes utilitaires maison (sortie de Vuetify, phases 1.3 et 1.4).
 *
 * Recopie de `vuetify/styles` (`node_modules/vuetify/lib/styles/main.css`), dans le même ordre et au caractère près,
 * des seules règles qui s'appliquent à l'application :
 * - règles globales : remise à zéro, `html`, `body`, `:root`, sélecteurs d'éléments ou d'attributs, classes `v-*`
 *   (`.v-application`, `.v-locale--*`), animations (`@keyframes`) ;
 * - classes utilitaires citées dans le code (`src/`, `index.html`), toutes les classes `rounded*` et `elevation-*`
 *   (posées par Vuetify depuis les props `rounded` et `elevation`, et le défaut `rounded: 'md'` des cartes), et les
 *   couleurs de la palette citées dans le code (`color="white"` donne `bg-white` / `text-white`), et les classes que
 *   Vuetify compose depuis les props de placement et de bordure (`justify="center"` donne `justify-center`).
 *
 * Le fichier produit (`src/scss/vuetify-base.css`) est importé juste après `vuetify/styles` (`plugins/vuetify.ts`) :
 * même place dans la cascade, mêmes déclarations. Il reste seul au retrait de Vuetify (phase 7).
 *
 * Usage : `node scripts/build-vuetify-base-css.mjs` (réécrit le fichier). Un test vérifie qu'il est à jour.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const VUETIFY_MAIN_CSS = 'node_modules/vuetify/lib/styles/main.css';
export const OUTPUT = 'src/scss/vuetify-base.css';

const HEADER = `/*
 * Fichier généré par scripts/build-vuetify-base-css.mjs : ne pas modifier à la main.
 * Recopie filtrée de vuetify/styles (Vuetify %VERSION%, lib/styles/main.css), même ordre, même texte :
 * règles globales et classes utilitaires utilisées par l'application (sortie de Vuetify, phases 1.3 et 1.4).
 */
`;

/** Classes posées par Vuetify depuis des props : toujours gardées. */
const ALWAYS = /^(rounded(-|$)|elevation-)/;

/**
 * Props dont Vuetify fait une classe `<prop>[-<point de rupture>]-<valeur>` (VRow, VCol, `border` des surfaces) :
 * `justify="center"` donne `justify-center`, `align-md="start"` donne `align-md-start`.
 */
const PROP_CLASSES = /\s(justify|align|align-content|align-self|order|offset|border)(-(?:sm|md|lg|xl|xxl))?="([^"]+)"/g;

function className(raw) {
    return raw.replace(/\\(.)/g, '$1');
}

function selectorClasses(selector) {
    return [...selector.matchAll(/\.((?:\\.|[\w-])+)/g)].map((m) => className(m[1]));
}

/** Jetons du code de l'application (hors tests) : tout mot qui peut être un nom de classe. */
export function sourceTokens(root = ROOT) {
    const tokens = new Set();
    const read = (file) => {
        const text = fs.readFileSync(file, 'utf8');
        for (const match of text.matchAll(/[A-Za-z0-9_-]+/g)) tokens.add(match[0]);
        if (file.endsWith('.vue')) {
            for (const [, prop, breakpoint = '', values] of text.matchAll(PROP_CLASSES)) {
                for (const value of values.split(/\s+/).filter(Boolean)) tokens.add(`${prop}${breakpoint}-${value}`);
            }
        }
    };
    const walk = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (entry.name !== '__tests__') walk(full);
            } else if (
                /\.(vue|ts|js|mjs|scss|css|html|json)$/.test(entry.name) &&
                !/\.(test|spec)\.ts$/.test(entry.name) &&
                !full.endsWith(path.normalize(OUTPUT))
            ) {
                read(full);
            }
        }
    };
    walk(path.join(root, 'src'));
    const index = path.join(root, 'index.html');
    if (fs.existsSync(index)) read(index);
    return tokens;
}

/** Texte du fichier à produire. */
export function buildVuetifyBaseCss(root = ROOT, tokens = sourceTokens(root)) {
    const source = fs.readFileSync(path.join(root, VUETIFY_MAIN_CSS), 'utf8');
    const version = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/vuetify/package.json'), 'utf8')).version;
    const css = postcss.parse(source);

    const known = new Set();
    css.walkRules((rule) => selectorClasses(rule.selector).forEach((c) => known.add(c)));
    // Couleurs de la palette citées dans le code (props `color`, `bg-color`…), sous leurs trois formes.
    const referenced = new Set([...known].filter((c) => tokens.has(c) || ALWAYS.test(c)));
    for (const token of tokens) {
        for (const prefix of ['bg-', 'text-', 'border-']) {
            if (known.has(prefix + token) && known.has('bg-' + token)) referenced.add(prefix + token);
        }
    }

    const keep = (rule) => {
        if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return true;
        return rule.selectors.some((selector) => selectorClasses(selector).every((c) => c.startsWith('v-') || referenced.has(c)));
    };
    css.walkRules((rule) => {
        if (!keep(rule)) rule.remove();
    });
    // Blocs @media / @supports devenus vides.
    let removed = true;
    while (removed) {
        removed = false;
        css.walkAtRules((atRule) => {
            if (atRule.nodes && atRule.nodes.length === 0) {
                atRule.remove();
                removed = true;
            }
        });
    }
    return (
        HEADER.replace('%VERSION%', version) +
        css
            .toString()
            .replace(/\n{3,}/g, '\n\n')
            .trim() +
        '\n'
    );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const text = buildVuetifyBaseCss();
    fs.writeFileSync(path.join(ROOT, OUTPUT), text);
    console.log(`${OUTPUT} : ${text.length} caractères, ${(text.match(/\{/g) ?? []).length} blocs`);
}
