/**
 * Connexion Infomaniak (OpenID Connect, flux par code avec PKCE). La page d'Infomaniak s'ouvre dans une fenêtre
 * surgissante ; la page de retour (`/auth/infomaniak/callback`) renvoie le code par `BroadcastChannel` (et
 * `postMessage` si la fenêtre parente est encore joignable), puis se ferme. Le code, le vérificateur et le nonce
 * partent à l'API, qui seule détient le secret et échange le code. La page reste en place : le même flux sert à la
 * connexion et à la confirmation d'identité (step-up).
 */
import { isTauri } from '@/utils/helpers/platform-helpers';
import { pkceChallenge, randomUrlSafe } from '@/features/auth/pkce';
import type { InfomaniakCodeProof } from '@/features/auth/types';

export const INFOMANIAK_AUTHORIZE_URL = 'https://login.infomaniak.com/authorize';
export const INFOMANIAK_CALLBACK_PATH = '/auth/infomaniak/callback';
/** Canal partagé entre la fenêtre de retour et la page qui a lancé la connexion (même origine). */
export const INFOMANIAK_CHANNEL = 'infomaniak-oauth';
export const INFOMANIAK_MESSAGE_TYPE = 'infomaniak-oauth-callback';
const TIMEOUT_MS = 5 * 60 * 1000;

export const INFOMANIAK_POPUP_BLOCKED = 'INFOMANIAK_POPUP_BLOCKED';
export const INFOMANIAK_CANCELLED = 'INFOMANIAK_CANCELLED';
export const INFOMANIAK_TIMEOUT = 'INFOMANIAK_TIMEOUT';
export const INFOMANIAK_IN_PROGRESS = 'INFOMANIAK_IN_PROGRESS';
export const INFOMANIAK_DENIED = 'INFOMANIAK_DENIED';

/** Message envoyé par la page de retour. */
export type InfomaniakCallbackMessage = {
    type: typeof INFOMANIAK_MESSAGE_TYPE;
    state: string | null;
    code: string | null;
    error: string | null;
};

export class InfomaniakOAuthError extends Error {
    constructor(readonly code: string) {
        super(code);
        this.name = 'InfomaniakOAuthError';
    }
}

/** Identifiant de l'application OAuth Infomaniak (public). */
export function infomaniakClientId(): string {
    return String(import.meta.env.VITE_INFOMANIAK_CLIENT_ID ?? '').trim();
}

/**
 * Vrai si la connexion Infomaniak peut s'afficher : identifiant configuré, et pas dans l'app de bureau (adresse de
 * retour en boucle locale non prévue chez Infomaniak, à vérifier avant de l'ouvrir).
 */
export function isInfomaniakConfigured(): boolean {
    return infomaniakClientId() !== '' && !isTauri();
}

/** Adresse de retour : la page `/auth/infomaniak/callback` de l'origine courante (à déclarer chez Infomaniak). */
export function infomaniakRedirectUri(): string {
    return `${window.location.origin}${INFOMANIAK_CALLBACK_PATH}`;
}

/**
 * Adresse d'autorisation Infomaniak.
 * @param params Paramètres de la demande.
 */
export function buildInfomaniakAuthorizeUrl(params: {
    clientId: string;
    redirectUri: string;
    state: string;
    nonce: string;
    codeChallenge: string;
}): string {
    const query = new URLSearchParams({
        response_type: 'code',
        client_id: params.clientId,
        redirect_uri: params.redirectUri,
        scope: 'openid email profile',
        state: params.state,
        nonce: params.nonce,
        code_challenge: params.codeChallenge,
        code_challenge_method: 'S256'
    });
    return `${INFOMANIAK_AUTHORIZE_URL}?${query}`;
}

let pending: { cancel: () => void } | null = null;

/** Vrai si une connexion Infomaniak attend son retour. */
export function isInfomaniakOAuthInProgress(): boolean {
    return pending !== null;
}

/** Abandonne la connexion en cours (bouton Annuler, composant démonté). */
export function cancelInfomaniakOAuth(): void {
    pending?.cancel();
}

/**
 * Ouvre la page d'Infomaniak et attend le code. À appeler directement dans le gestionnaire du clic : la fenêtre est
 * ouverte avant tout `await`, sinon le navigateur la bloque.
 * @returns Le code et les paramètres à envoyer à l'API.
 * @throws InfomaniakOAuthError (`INFOMANIAK_POPUP_BLOCKED`, `INFOMANIAK_CANCELLED`, `INFOMANIAK_TIMEOUT`,
 * `INFOMANIAK_IN_PROGRESS`, `INFOMANIAK_DENIED`).
 */
export function requestInfomaniakCode(): Promise<InfomaniakCodeProof> {
    if (pending) return Promise.reject(new InfomaniakOAuthError(INFOMANIAK_IN_PROGRESS));
    const popup = window.open('', 'infomaniak-oauth', 'popup,width=520,height=720');
    if (!popup) return Promise.reject(new InfomaniakOAuthError(INFOMANIAK_POPUP_BLOCKED));

    const state = randomUrlSafe(16);
    const nonce = randomUrlSafe(16);
    const codeVerifier = randomUrlSafe(32);
    const redirectUri = infomaniakRedirectUri();

    return new Promise<InfomaniakCodeProof>((resolve, reject) => {
        const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(INFOMANIAK_CHANNEL);
        let timer: ReturnType<typeof setTimeout> | null = null;

        function finish() {
            if (timer) clearTimeout(timer);
            channel?.close();
            window.removeEventListener('message', onWindowMessage);
            pending = null;
        }

        function fail(code: string) {
            finish();
            try {
                popup?.close();
            } catch {
                /* fenêtre déjà fermée ou détachée */
            }
            reject(new InfomaniakOAuthError(code));
        }

        function onMessage(data: unknown) {
            const message = data as Partial<InfomaniakCallbackMessage> | null;
            if (!message || message.type !== INFOMANIAK_MESSAGE_TYPE || message.state !== state) return;
            if (message.error || !message.code) {
                fail(message.error === 'access_denied' ? INFOMANIAK_CANCELLED : INFOMANIAK_DENIED);
                return;
            }
            finish();
            resolve({ code: message.code, codeVerifier, redirectUri, nonce });
        }

        function onWindowMessage(event: MessageEvent) {
            if (event.origin !== window.location.origin) return;
            onMessage(event.data);
        }

        if (channel) channel.onmessage = (event) => onMessage(event.data);
        window.addEventListener('message', onWindowMessage);
        timer = setTimeout(() => fail(INFOMANIAK_TIMEOUT), TIMEOUT_MS);
        pending = { cancel: () => fail(INFOMANIAK_CANCELLED) };

        pkceChallenge(codeVerifier)
            .then((codeChallenge) => {
                if (!pending) return;
                popup.location.href = buildInfomaniakAuthorizeUrl({
                    clientId: infomaniakClientId(),
                    redirectUri,
                    state,
                    nonce,
                    codeChallenge
                });
            })
            .catch(() => fail(INFOMANIAK_DENIED));
    });
}

/**
 * Page de retour : relaie le résultat à la page qui a lancé la connexion.
 * @param search Chaîne de requête de la page de retour.
 * @returns Le message envoyé.
 */
export function relayInfomaniakCallback(search: string): InfomaniakCallbackMessage {
    const params = new URLSearchParams(search);
    const message: InfomaniakCallbackMessage = {
        type: INFOMANIAK_MESSAGE_TYPE,
        state: params.get('state'),
        code: params.get('code'),
        error: params.get('error')
    };
    if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel(INFOMANIAK_CHANNEL);
        channel.postMessage(message);
        channel.close();
    }
    try {
        window.opener?.postMessage(message, window.location.origin);
    } catch {
        /* parent détaché (Cross-Origin-Opener-Policy) : le canal suffit */
    }
    return message;
}

/**
 * Message d'erreur (clé i18n) pour une erreur du flux ; `null` si l'utilisateur a seulement annulé.
 * @param error Erreur levée par `requestInfomaniakCode`.
 */
export function infomaniakErrorKey(error: unknown): string | null {
    const code = error instanceof InfomaniakOAuthError ? error.code : null;
    switch (code) {
        case INFOMANIAK_CANCELLED:
            return null;
        case INFOMANIAK_POPUP_BLOCKED:
            return 'auth.infomaniak.popupBlocked';
        case INFOMANIAK_TIMEOUT:
            return 'auth.infomaniak.timeout';
        case INFOMANIAK_IN_PROGRESS:
            return 'auth.infomaniak.inProgress';
        default:
            return 'auth.infomaniak.failed';
    }
}
