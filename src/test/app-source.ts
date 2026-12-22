import fs from 'node:fs';
import path from 'node:path';

/** Lecture du code de l'application, pour les tests qui vérifient ce qu'il cite (icônes, textes, classes, animations). */

export const ROOT = path.resolve(__dirname, '../..');

/** Fichiers de `src/`, hors tests, aux extensions données. */
export function appSourceFiles(extensions = /\.(vue|ts)$/, dir = path.join(ROOT, 'src')): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === '__tests__' ? [] : appSourceFiles(extensions, full);
        return extensions.test(entry.name) && !/\.(test|spec)\.ts$/.test(entry.name) ? [full] : [];
    });
}
