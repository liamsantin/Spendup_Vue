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
const BARE_UTILITY = /^(?:rounded|border|fill-height|sr-only|visually-hidden)$/;
/** Hérités du gabarit d'origine des pages publiques, sans règle depuis toujours. */
const WITHOUT_RULE = ['h-23', 'h-43', 'rounded-16', 'text-14', 'text-15', 'text-16'];
/** Chaînes de même forme qui ne sont pas des classes : propriétés CSS, animation, mot anglais du glossaire. */
const NOT_CLASSES = ['align-content', 'border-color', 'border-style', 'bottom-sheet-transition', 'top-up'];

const SASS: Options<'sync'> = {
    loadPaths: [path.join(ROOT, 'src/scss')],
    logger: Logger.silent,
    importers: [{ findFileUrl: (url) => (url.startsWith('@/') ? pathToFileURL(path.join(ROOT, 'src', url.slice(2))) : null) }]
};
const read = (file: string) => fs.readFileSync(file, 'utf8');

/** Règles CSS d'un fichier : tout, ou les seuls blocs `<style>` d'un composant. */
function readStyles(file: string): string {
    const text = read(file);
    return file.endsWith('.vue') ? [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1]).join('\n') : text;
}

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

    it('chaque couleur vise une variable qui existe : un repli écrit en dur ne suit pas le mode sombre', () => {
        const styles = appSourceFiles(/\.(vue|css|scss|ts)$/).map(read);
        const defined = new Set(styles.flatMap((text) => [...text.matchAll(/(?<![\w-])(--[\w-]+)['"`\]]*\s*:/g)].map((match) => match[1])));
        const used = styles.flatMap((text) =>
            [...text.matchAll(/var\(\s*(--[\w-]+)\s*,\s*(?:#[\da-f]{3,8}|rgba?\()/gi)].map((match) => match[1]!)
        );
        expect(used.length).toBeGreaterThan(10);
        // `--app-…` : posées par le thème à l'exécution.
        expect([...new Set(used)].filter((name) => !name.startsWith('--app-') && !defined.has(name))).toEqual([]);
    });

    it('un alias de jeton suit le thème : posé sur `:root` seul, il garderait sa valeur claire en mode sombre', () => {
        const css = read(path.join(ROOT, 'src/layouts/shell/assets/tokens.css')).replace(/\/\*[\s\S]*?\*\//g, '');
        const fixed = new Map<string, string>();
        const themed = new Set<string>();
        for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
            for (const [, name, value] of body!.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
                if (selector!.includes('app-theme--')) themed.add(name!);
                else fixed.set(name!, value!);
            }
        }
        const stuck = [...fixed].filter(
            ([name, value]) => !themed.has(name) && [...value.matchAll(/var\((--[\w-]+)/g)].some((match) => themed.has(match[1]!))
        );
        expect(themed.size).toBeGreaterThan(20);
        expect(stuck.map(([name]) => name)).toEqual([]);
    });

    it('le blanc se pose sur `--blue-btn` : `--blue` est trop clair, et `--blue-ink` le devient en mode sombre', () => {
        const wrong: string[] = [];
        for (const file of appSourceFiles(/\.(vue|css|scss)$/)) {
            for (const [, selector, body] of readStyles(file).matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
                const blue = /background(?:-color)?:\s*var\(--(blue(?:-ink)?)\)/.exec(body!)?.[1];
                if (blue === 'blue-ink' || (blue && /(?:^|[;\s])color:\s*(?:#fff(?:fff)?|white)\b/i.test(body!))) {
                    wrong.push(`${path.relative(ROOT, file)} ${selector!.trim()}`);
                }
            }
        }
        expect(wrong).toEqual([]);
    });

    it("le texte d'exemple d'un champ n'est pas estompé sous le seuil de lisibilité (axe ne le mesure pas)", () => {
        const opacities = appSourceFiles(/\.(vue|css|scss)$/).flatMap((file) =>
            [...readStyles(file).matchAll(/::placeholder[^{}]*\{([^{}]*)\}/g)].flatMap(
                (match) => /opacity:\s*([^;]+);/.exec(match[1]!)?.[1] ?? []
            )
        );
        expect(opacities).toContain('1');
        // 0 : masqué, quand le libellé du champ occupe sa place.
        expect(opacities.filter((value) => value !== '0' && !(Number(value) >= 0.7))).toEqual([]);
    });

    it('les couleurs de texte lisibles passent devant celles du thème, dont la feuille vient après', () => {
        const themed = new Set([...appThemeStylesheet().matchAll(/^(\.(?:text|bg)-[\w-]+) \{/gm)].map((match) => match[1]));
        const css = compile(path.join(ROOT, 'src/scss/layout/_a11y.scss'), SASS).css.replace(/\/\*[\s\S]*?\*\//g, '');
        const selectors = [...css.matchAll(/([^{}]+)\{/g)].flatMap((match) => match[1]!.split(',').map((one) => one.trim()));
        expect(selectors).toEqual(expect.arrayContaining([':root .text-primary', ':root .text-info']));
        expect(selectors.filter((selector) => themed.has(selector))).toEqual([]);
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
