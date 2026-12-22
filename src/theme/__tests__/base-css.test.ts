import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { compile, compileString, Logger, type Options } from 'sass';
import { beforeAll, describe, expect, it } from 'vitest';
import { appSourceFiles, ROOT } from '@/test/app-source';
import { appThemeStylesheet } from '../appTheme';

/**
 * Une classe utilitaire ou une animation sans règle n'a aucun effet, et rien ne le signale : `src/scss/_base.scss` ne
 * contient que celles dont l'application se sert.
 */

/** Familles d'utilitaires : `d-flex`, `pa-sm-4`, `text-h6`, `font-weight-bold`… */
const UTILITY =
    /^(?:d|flex|justify|align|ga|[mp][atrblsexy]|rounded|elevation|text|font-weight|opacity|position|top|right|bottom|left|cursor|overflow|h|w|border|float|order|offset|bg|hidden)-[a-z0-9-]+$/;
/** Utilitaires sans suffixe : reconnus dans un attribut `class` seulement (`rounded` est aussi une propriété). */
const BARE_UTILITY = /^(?:rounded|border|fill-height)$/;
/** Hérités du gabarit d'origine des pages publiques, sans règle depuis toujours. */
const WITHOUT_RULE = ['h-23', 'h-43', 'rounded-16', 'text-14', 'text-15', 'text-16'];
/** Chaînes de même forme qui ne sont pas des classes : propriétés CSS, animation. */
const NOT_CLASSES = ['align-content', 'border-color', 'border-style', 'bottom-sheet-transition'];

const SASS: Options<'sync'> = {
    loadPaths: [path.join(ROOT, 'src/scss')],
    logger: Logger.silent,
    importers: [{ findFileUrl: (url) => (url.startsWith('@/') ? pathToFileURL(path.join(ROOT, 'src', url.slice(2))) : null) }]
};
const read = (file: string) => fs.readFileSync(file, 'utf8');

/** Code sans styles ni commentaires. Le banc visuel est écarté : ses identifiants de cas ressemblent à des classes. */
const sources = appSourceFiles()
    .filter((file) => !file.includes(`${path.sep}views${path.sep}dev${path.sep}`))
    .map((file) => read(file).replace(/<style[\s\S]*?<\/style>|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, ''));

const classes = new Set<string>();

function addClasses(css: string): void {
    for (const [, name] of css.matchAll(/\.((?:\\.|[\w-])+)(?=[^{}]*\{)/g)) classes.add(name.replace(/\\(.)/g, '$1'));
}

describe('styles de base', () => {
    beforeAll(() => {
        addClasses(compile(path.join(ROOT, 'src/scss/style.scss'), SASS).css);
        addClasses(appThemeStylesheet());
        appSourceFiles(/\.css$/).forEach((file) => addClasses(read(file)));
        for (const file of appSourceFiles(/\.vue$/)) {
            for (const [, style] of read(file).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) addClasses(compileString(style, SASS).css);
        }
    });

    it('chaque classe utilitaire écrite dans le code a sa règle', () => {
        const missing = new Set<string>();
        const check = (text: string, isUtility: (name: string) => boolean) => {
            for (const name of text.split(/\s+/)) if (isUtility(name) && !classes.has(name)) missing.add(name);
        };
        for (const source of sources) {
            for (const [, list] of source.matchAll(/\sclass="([^"]*)"/g))
                check(list, (name) => UTILITY.test(name) || BARE_UTILITY.test(name));
            // Chaînes : liaisons `:class`, propriétés de classe, fonctions de rendu.
            for (const [, , text] of source.matchAll(/(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)) {
                check(text.replaceAll("'", ' '), (name) => UTILITY.test(name));
            }
        }
        expect([...missing].filter((name) => !NOT_CLASSES.includes(name)).sort()).toEqual(WITHOUT_RULE);
    });

    it('chaque animation nommée dans le code a ses classes', () => {
        const names = new Set<string>();
        for (const source of sources) {
            for (const [, name] of source.matchAll(/["'`]([a-z][a-z-]*-transition)["'`]/g)) names.add(name);
            for (const [, name] of source.matchAll(/<Transition(?:Group)?\b[^>]*?\sname="([^"]+)"/g)) names.add(name);
        }
        const phases = ['enter-active', 'enter-from', 'leave-active', 'leave-to', 'move'];
        const missing = [...names].filter((name) => !phases.some((phase) => classes.has(`${name}-${phase}`)));
        expect(names.size).toBeGreaterThan(10);
        expect(missing).toEqual([]);
    });
});
