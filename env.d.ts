/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_API_BASE_URL: string;
    readonly VITE_PRICING_PAGE: string;
    /** `true` / `1` affiche la page Mentions légales ; absent ou `false` la masque. */
    readonly VITE_LEGAL_NOTICE_PAGE: string;
    readonly VITE_GOOGLE_CLIENT_ID: string;
    /** Client OAuth Desktop Google (PKCE / Tauri) — audience acceptée côté API. */
    readonly VITE_GOOGLE_DESKTOP_CLIENT_ID: string;
    /** Client OAuth Infomaniak (public) — même valeur que Authentication:Infomaniak:ClientId côté API. Vide = bouton masqué. */
    readonly VITE_INFOMANIAK_CLIENT_ID: string;
    /** `development` | `production` */
    readonly VITE_APP_ENV: string;
    /** `true` = cookies HttpOnly + CSRF (same-site). Défaut / prod = Bearer (`false`). */
    readonly VITE_AUTH_COOKIE_MODE: string;
    /** `true` = l'API est servie sous le domaine du site : requis en production pour activer le cookie-mode. */
    readonly VITE_AUTH_SAME_SITE_API?: string;
    /** Destinataire du formulaire /contact (mailto:). Vide = formulaire désactivé. */
    readonly VITE_CONTACT_EMAIL?: string;
    /** URL publique du site (sans slash final) : liens légaux ouverts depuis l'application Windows. */
    readonly VITE_PUBLIC_SITE_URL?: string;
    /** Adresse de l'installeur Windows ; absent = le fichier de `public/downloads/`. */
    readonly VITE_WINDOWS_APP_DOWNLOAD_URL?: string;
    /** `landing` | `demo` | `app` : cible du build web. Absent = toutes les routes (dev, Tauri). */
    readonly VITE_TARGET?: string;
    /** URLs publiques des cibles (sans slash final), pour les liens inter-domaines. */
    readonly VITE_LANDING_URL?: string;
    readonly VITE_DEMO_URL?: string;
    readonly VITE_APP_URL?: string;
    /** `true` : build de test du banc visuel (`--mode visual`), jamais déployé. */
    readonly VITE_VISUAL_BENCH?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}

declare namespace google {
    namespace accounts {
        namespace id {
            function initialize(config: {
                client_id: string;
                callback: (response: { credential: string }) => void;
                auto_select?: boolean;
                cancel_on_tap_outside?: boolean;
            }): void;
            function renderButton(
                parent: HTMLElement,
                options: {
                    theme?: string;
                    size?: string;
                    width?: number;
                    text?: string;
                    shape?: string;
                }
            ): void;
            function prompt(): void;
        }
    }
}
