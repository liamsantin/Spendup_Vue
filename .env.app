# Build web « app » : npm run build:app → dist/app
VITE_TARGET=app
VITE_LANDING_URL=https://spendup.ch
VITE_DEMO_URL=https://demo.spendup.ch
VITE_APP_URL=https://app.spendup.ch
VITE_APP_ENV=production
# Authentification par cookies HttpOnly + CSRF (ADR 0003, bascule « même site » du 2026-11-21) :
# l'API de production ne renvoie plus les jetons dans le JSON au site. Sans ces deux drapeaux,
# le build reste en Bearer et la connexion échoue. L'app de bureau reste en Bearer (Tauri).
VITE_AUTH_COOKIE_MODE=true
VITE_AUTH_SAME_SITE_API=true
