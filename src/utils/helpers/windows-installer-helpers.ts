/** Installeur servi depuis `public/downloads/` : nom stable (`npm run tauri:publish-msi`), le lien survit à chaque version. */
export const WINDOWS_INSTALLER_PATH = '/downloads/SpendUp-Setup-x64.msi';

/** Poids arrondi du MSI publié, en Mo. Un test le compare au fichier de `public/downloads/`. */
export const WINDOWS_INSTALLER_SIZE_MB = 18;

/** Adresse de l'installeur Windows : `VITE_WINDOWS_APP_DOWNLOAD_URL` si elle est renseignée, sinon le fichier du site. */
export function getWindowsDownloadUrl(): string {
    return import.meta.env.VITE_WINDOWS_APP_DOWNLOAD_URL?.trim() || WINDOWS_INSTALLER_PATH;
}
