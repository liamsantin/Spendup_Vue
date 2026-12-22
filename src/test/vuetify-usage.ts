import fs from 'node:fs';
import path from 'node:path';

/**
 * Ce que l'application prend à Vuetify (sortie de Vuetify, phases 1.5 et 1.6), lu dans le code : fichiers du code
 * (hors tests) et fichiers des composants Vuetify qu'il utilise (balises `v-*` et imports des enveloppes), dépendances
 * comprises.
 */

export const ROOT = path.resolve(__dirname, '../..');
const VUETIFY_LIB = path.join(ROOT, 'node_modules/vuetify/lib');

/** Fichiers `.vue` et `.ts` de `src/`, hors tests. */
export function appSourceFiles(dir = path.join(ROOT, 'src'), out: string[] = []): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name !== '__tests__') appSourceFiles(full, out);
        } else if (/\.(vue|ts)$/.test(entry.name) && !/\.(test|spec)\.ts$/.test(entry.name)) {
            out.push(full);
        }
    }
    return out;
}

/** Fichiers des composants Vuetify utilisés par le code, et ceux qu'ils importent (composants, composables, utilitaires). */
export function usedVuetifyFiles(): string[] {
    const componentFiles = new Map<string, string>();
    const index = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) index(full);
            else if (entry.name.endsWith('.js')) componentFiles.set(entry.name.slice(0, -3), full);
        }
    };
    index(path.join(VUETIFY_LIB, 'components'));

    const pascal = (tag: string) => tag.replace(/(^|-)([a-z])/g, (_, __, c: string) => c.toUpperCase());
    const queue: string[] = [];
    for (const file of appSourceFiles()) {
        const text = fs.readFileSync(file, 'utf8');
        const tags = [...text.matchAll(/<(v-[a-z-]+)/g)].map((match) => pascal(match[1]));
        const imports = [...text.matchAll(/import \{([^}]+)\} from ['"]vuetify\/components/g)].flatMap((match) =>
            match[1].split(',').map((name) => name.trim())
        );
        for (const name of [...tags, ...imports]) {
            const component = componentFiles.get(name);
            if (component) queue.push(component);
        }
    }

    const seen = new Set<string>();
    while (queue.length) {
        const file = queue.pop()!;
        if (seen.has(file)) continue;
        seen.add(file);
        for (const match of fs.readFileSync(file, 'utf8').matchAll(/from ["'](\.[^"']+\.js)["']/g)) {
            const dependency = path.resolve(path.dirname(file), match[1]);
            if (/[\\/](components|composables|util)[\\/]/.test(dependency)) queue.push(dependency);
        }
    }
    return [...seen];
}
