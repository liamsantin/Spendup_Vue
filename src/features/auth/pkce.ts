/**
 * Aléas et défi PKCE (RFC 7636, S256) partagés par les connexions Google (bureau) et Infomaniak.
 */

/** Encodage base64url sans remplissage. */
export function base64UrlEncode(bytes: Uint8Array): string {
    let binary = '';
    bytes.forEach((b) => {
        binary += String.fromCharCode(b);
    });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Valeur aléatoire sûre pour une URL (state, nonce, vérificateur).
 * @param byteLength Nombre d'octets aléatoires.
 */
export function randomUrlSafe(byteLength: number): string {
    return base64UrlEncode(crypto.getRandomValues(new Uint8Array(byteLength)));
}

/**
 * Défi PKCE S256 d'un vérificateur.
 * @param verifier Vérificateur PKCE.
 */
export async function pkceChallenge(verifier: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return base64UrlEncode(new Uint8Array(digest));
}
