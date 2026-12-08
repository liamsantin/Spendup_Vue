/** Préfixe des champs chiffrés par la clé du dossier (distinct du `enc:v1:` du Coffre). Module sans dépendance. */
export const LEGACY_PREFIX = 'enc:d1:';

/** Vrai si la valeur porte le préfixe d'un champ chiffré par la clé du dossier. */
export function isLegacyCipher(value: unknown): value is `${typeof LEGACY_PREFIX}${string}` {
    return typeof value === 'string' && value.startsWith(LEGACY_PREFIX);
}
