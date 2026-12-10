import { onUnmounted, ref, shallowRef } from 'vue';
import { loadReadableFile } from '@/features/files/content';
import { getErrorMessage } from '@/utils/errors/app-error';

/**
 * Charge un PDF ou une photo via `GET /content` (Bearer), le déchiffre si le Coffre l’a chiffré, et expose une blob URL.
 * Révoque l’URL au unmount — ne pas persister.
 */
export function useFileContentUrl() {
    const objectUrl = ref<string | null>(null);
    /** Contenu déchiffré (type MIME du contenu), pour un lecteur qui lit les octets plutôt que l’URL (la CSP bloque fetch sur blob:). */
    const blob = shallowRef<Blob | null>(null);
    const loading = ref(false);
    const error = ref<string | null>(null);
    let requestId = 0;

    function revoke() {
        if (objectUrl.value) {
            URL.revokeObjectURL(objectUrl.value);
            objectUrl.value = null;
        }
        blob.value = null;
    }

    /** `loader` : autre source que `/api/files` (ex. justificatif lu par la dette). */
    async function load(publicId: string, loader?: () => Promise<Blob>) {
        const id = ++requestId;
        error.value = null;
        loading.value = true;
        revoke();
        try {
            const readable = loader ? await loader() : await loadReadableFile(publicId);
            if (id !== requestId) return;
            blob.value = readable;
            objectUrl.value = URL.createObjectURL(readable);
        } catch (e: unknown) {
            if (id !== requestId) return;
            error.value = getErrorMessage(e);
        } finally {
            if (id === requestId) loading.value = false;
        }
    }

    function reset() {
        requestId += 1;
        loading.value = false;
        error.value = null;
        revoke();
    }

    onUnmounted(() => {
        requestId += 1;
        revoke();
    });

    return { objectUrl, blob, loading, error, load, reset, revoke };
}

/** Délai avant de révoquer l’URL d’un téléchargement (le moteur doit avoir commencé à lire le blob). */
export const DOWNLOAD_URL_REVOKE_DELAY_MS = 60_000;

export async function downloadFileBlob(publicId: string, nameOriginal: string) {
    const blob = await loadReadableFile(publicId);
    const url = URL.createObjectURL(blob);
    try {
        const link = document.createElement('a');
        link.href = url;
        link.download = nameOriginal || 'document.pdf';
        link.rel = 'noopener';
        document.body.appendChild(link);
        link.click();
        link.remove();
    } finally {
        // Révocation différée : Safari / WKWebView démarrent le téléchargement après `click()`,
        // une révocation immédiate peut donner un fichier vide.
        setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_REVOKE_DELAY_MS);
    }
}
