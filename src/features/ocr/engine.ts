/**
 * OCR entièrement sur l'appareil (tesseract.js, WebAssembly).
 *
 * Rien ne quitte l'appareil : l'image est lue en mémoire dans un worker ; le worker, le moteur et les modèles de
 * langue sont servis par Spend.Up (`ocr/…`, plugin `ocrAssets`), et les trois chemins sont toujours donnés : sans eux,
 * tesseract.js irait les chercher sur un CDN. La CSP (`connect-src`, `script-src`) bloquerait de toute façon une autre
 * adresse. Aucun cache : les modèles ne sont pas copiés dans le stockage du navigateur.
 * Dans l'app de bureau, le moteur du système le remplace quand il lit la langue voulue (`native.ts`, phase 8).
 */
import type Tesseract from 'tesseract.js';
import { openNativeOcrSession } from './native';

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

/** Mot reconnu, avec sa boîte en pixels de l'image lue (origine en haut à gauche) et la confiance du moteur (0-100). */
export interface OcrWord {
    text: string;
    confidence: number;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
}

export interface OcrResult {
    text: string;
    words: OcrWord[];
}

/** Image acceptée par le moteur. */
export type OcrImage = Blob | HTMLCanvasElement | OffscreenCanvas;

/**
 * Session de lecture : un worker pour une langue, gardé le temps de lire plusieurs pages, puis fermé. Toujours appeler
 * `close` (le worker et le modèle occupent la mémoire).
 */
export interface OcrSession {
    read(image: OcrImage): Promise<OcrResult>;
    close(): Promise<void>;
}

export type OcrSessionFactory = (language: OcrLanguage) => Promise<OcrSession>;

/** Mots d'une sortie tesseract.js (`blocks` → paragraphes → lignes → mots). */
export function wordsOf(blocks: Tesseract.Block[] | null | undefined): OcrWord[] {
    const words: OcrWord[] = [];
    for (const block of blocks ?? [])
        for (const paragraph of block.paragraphs)
            for (const line of paragraph.lines)
                for (const word of line.words) {
                    if (!word.text.trim()) continue;
                    words.push({ text: word.text, confidence: word.confidence, ...word.bbox });
                }
    return words;
}

/** Ouvre une session tesseract.js, chargée à la demande (le moteur ne pèse rien au démarrage). */
export const openTesseractSession: OcrSessionFactory = async (language) => {
    const { createWorker, OEM } = await import('tesseract.js');
    const options = ocrWorkerOptions(ocrPaths(import.meta.env.BASE_URL, window.location.href));
    const worker = await createWorker(language, OEM.LSTM_ONLY, options);
    return {
        async read(image) {
            const { data } = await worker.recognize(image as Tesseract.ImageLike, {}, { text: true, blocks: true });
            return { text: data.text, words: wordsOf(data.blocks) };
        },
        async close() {
            await worker.terminate();
        }
    };
};

/**
 * Session qui passe sur `fallback` si `primary` échoue : la page en cours est relue, les suivantes aussi. Une seule
 * bascule ; une erreur du second moteur remonte.
 */
export function withFallback(primary: OcrSession, language: OcrLanguage, fallback: OcrSessionFactory): OcrSession {
    let current = primary;
    let switched = false;
    return {
        async read(image) {
            try {
                return await current.read(image);
            } catch (error) {
                if (switched) throw error;
                switched = true;
                await primary.close().catch(() => undefined);
                current = await fallback(language);
                return current.read(image);
            }
        },
        close: () => current.close()
    };
}

/**
 * Ouvre une session de lecture : le moteur du système dans l'app de bureau quand il lit cette langue (phase 8),
 * sinon tesseract.js. Un échec du moteur du système bascule sur tesseract.js.
 */
export const openOcrSession: OcrSessionFactory = async (language) => {
    const native = await openNativeOcrSession(language).catch(() => null);
    return native ? withFallback(native, language, openTesseractSession) : openTesseractSession(language);
};

/** Lecture du texte d'une image. Injectable pour les tests (jsdom n'a ni worker ni WebAssembly). */
export type OcrReader = (image: Blob, language: OcrLanguage) => Promise<string>;

/** Lit le texte d'une photo (une page) : une session ouverte puis fermée. */
export const recognizeText: OcrReader = async (image, language) => {
    const session = await openOcrSession(language);
    try {
        return (await session.read(image)).text;
    } finally {
        await session.close();
    }
};
