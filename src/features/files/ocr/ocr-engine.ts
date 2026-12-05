/**
 * OCR des photos de tickets, entièrement sur l'appareil (tesseract.js, WebAssembly).
 *
 * Rien ne quitte l'appareil : l'image est lue en mémoire dans un worker ; le worker, le moteur et les modèles de
 * langue sont servis par Spend.Up (`ocr/…`, plugin `ocrAssets`), et les trois chemins sont toujours donnés : sans eux,
 * tesseract.js irait les chercher sur un CDN. La CSP (`connect-src`, `script-src`) bloquerait de toute façon une autre
 * adresse. Aucun cache : les modèles ne sont pas copiés dans le stockage du navigateur.
 */

export type OcrLanguage = 'fra' | 'deu' | 'ita' | 'eng';

/** Langue du modèle d'après la langue de l'interface (le montant et la date sont lus dans toutes). */
export function ocrLanguageFor(locale: string | null | undefined): OcrLanguage {
    const lang = (locale ?? '').slice(0, 2).toLowerCase();
    if (lang === 'de') return 'deu';
    if (lang === 'it') return 'ita';
    if (lang === 'en') return 'eng';
    return 'fra';
}

export type OcrPaths = { workerPath: string; corePath: string; langPath: string };

/**
 * Adresses du worker, du moteur et des modèles, absolues et sur l'origine de la page.
 * @param base Chemin de base de l'app (`import.meta.env.BASE_URL`).
 * @param pageUrl Adresse de la page.
 */
export function ocrPaths(base: string, pageUrl: string): OcrPaths {
    const root = new URL(`${base.replace(/\/?$/, '/')}ocr/`, pageUrl);
    return {
        workerPath: new URL('worker.min.js', root).href,
        corePath: new URL('core', root).href,
        langPath: new URL('lang', root).href
    };
}

/** Options du worker : chemins locaux, pas de worker `blob:`, modèles décompressés, aucun cache. */
export function ocrWorkerOptions(paths: OcrPaths) {
    return { ...paths, workerBlobURL: false, gzip: false, cacheMethod: 'none' } as const;
}

/** Lecture du texte d'une image. Injectable pour les tests (jsdom n'a ni worker ni WebAssembly). */
export type OcrReader = (image: Blob, language: OcrLanguage) => Promise<string>;

/** Lit le texte d'une photo de ticket avec tesseract.js, chargé à la demande (le moteur ne pèse rien au démarrage). */
export const recognizeText: OcrReader = async (image, language) => {
    const { createWorker, OEM } = await import('tesseract.js');
    const options = ocrWorkerOptions(ocrPaths(import.meta.env.BASE_URL, window.location.href));
    const worker = await createWorker(language, OEM.LSTM_ONLY, options);
    try {
        const { data } = await worker.recognize(image);
        return data.text;
    } finally {
        await worker.terminate();
    }
};
