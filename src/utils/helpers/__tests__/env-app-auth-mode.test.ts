import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Lit un fichier `.env` versionné (clé=valeur, commentaires ignorés), sans les variables du processus de test. */
function readEnvFile(name: string): Record<string, string> {
    const entries = readFileSync(resolve(process.cwd(), name), 'utf8')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line !== '' && !line.startsWith('#') && line.includes('='))
        .map((line) => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim()] as const);
    return Object.fromEntries(entries);
}

/**
 * Garde du build web (constat C-P2) : l'API de production ne renvoie plus les jetons dans le JSON au site.
 * `npm run build:app` doit donc produire un site en cookie-mode sans variable d'environnement en plus.
 */
describe('.env.app', () => {
    it('fige le cookie-mode et l’attestation « même site » pour le build web', () => {
        const env = readEnvFile('.env.app');
        expect(env.VITE_TARGET).toBe('app');
        expect(env.VITE_AUTH_COOKIE_MODE).toBe('true');
        expect(env.VITE_AUTH_SAME_SITE_API).toBe('true');
    });
});
