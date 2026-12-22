import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Ce que le bundle public contient de l'environnement.
 *
 * Vite remplace `import.meta.env.VITE_X` par sa valeur, mais `import.meta.env` pris en entier
 * (alias, accès dynamique, passage en argument) par un objet avec **toutes** les `VITE_*` du `.env` :
 * le secret Google du client de bureau s'est retrouvé ainsi dans les builds du site.
 */
const ROOT = process.cwd();
const SRC = join(ROOT, 'src');

function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === '__tests__' || entry.name === 'test' ? [] : sourceFiles(path);
        return /\.(ts|vue)$/.test(entry.name) && !/\.(test|spec|d)\.ts$/.test(entry.name) ? [path] : [];
    });
}

/** Retire les commentaires, pour ne pas confondre une phrase et une lecture. */
function withoutComments(code: string): string {
    return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

describe('variables d’environnement dans le bundle', () => {
    it('import.meta.env est toujours lu par le nom d’une variable', () => {
        const files = sourceFiles(SRC);
        expect(files.length).toBeGreaterThan(300);
        const found = files
            .filter((path) => /import\.meta\.env(?!\.[A-Z])/.test(withoutComments(readFileSync(path, 'utf8'))))
            .map((path) => relative(SRC, path).split(sep).join('/'));
        expect(found).toEqual([]);
    });

    it('aucune variable VITE_ des fichiers versionnés ne porte un nom de secret', () => {
        const names = ['.env.example', '.env.app', '.env.demo', '.env.landing', '.env.visual'].flatMap((file) =>
            [...readFileSync(join(ROOT, file), 'utf8').matchAll(/^\s*(VITE_\w+)\s*=/gm)].map((match) => match[1])
        );
        expect(names.length).toBeGreaterThan(10);
        expect(names.filter((name) => /SECRET|PASSWORD|PRIVATE|TOKEN/.test(name))).toEqual([]);
    });
});
