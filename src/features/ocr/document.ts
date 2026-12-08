/**
 * Ouvre un document sur l'appareil et le rend en pages de texte positionné (`PageTokens`), quel que soit le fichier :
 * PDF avec couche texte → texte exact de pdf.js ; PDF scanné ou image → page rendue, préparée, puis lue par OCR.
 * Les lecteurs (impôts, factures, certificats…) reçoivent toujours le même format. Rien n'est envoyé ni conservé.
 */
import { ocrLanguageFor, openOcrSession, type OcrSession, type OcrSessionFactory, type OcrWord } from './engine';
import { extractPages, isPdf, openPdfDocument, renderPdfPage } from './pdf';
import { prepareImage, prepareSource } from './prepare';
import type { PageTokens, Token } from './types';

/** Résolution de rendu d'une page de PDF scanné (pdf.js compte en points : 72 par pouce). */
const SCAN_DPI = 300;
/** Une page « a une couche texte » au-delà de ce nombre de caractères visibles. */
const TEXT_LAYER_MIN_CHARS = 20;

export interface DocumentReading {
    pages: PageTokens[];
    /** `text` : couche texte du PDF (exacte) ; `ocr` : au moins une page lue par OCR (à vérifier). */
    source: 'text' | 'ocr';
    /** Avec `ocr: false` : au moins une page (scan, photo) aurait demandé l'OCR et reste vide. */
    unread?: boolean;
}

export interface ReadDocumentOptions {
    /** Langue de l'interface (choix du modèle OCR). */
    locale: string;
    /** Session OCR (tesseract.js par défaut, remplacée dans les tests). */
    openSession?: OcrSessionFactory;
    signal?: AbortSignal;
    /** `false` : couche texte seulement, sans charger le moteur OCR (analyse au dépôt). Vrai par défaut. */
    ocr?: boolean;
}

/**
 * Mots OCR → morceaux de texte au format PDF : pixels du canevas / `scale` = unités de la page, y vers le haut.
 * @param pageHeight Hauteur de la page dans ces unités (points pour un PDF, pixels d'origine pour une image).
 */
export function wordsToTokens(words: OcrWord[], scale: number, pageHeight: number): Token[] {
    return words.map((word) => ({
        text: word.text,
        x: word.x0 / scale,
        w: (word.x1 - word.x0) / scale,
        y: pageHeight - word.y1 / scale,
        h: (word.y1 - word.y0) / scale,
        confidence: word.confidence
    }));
}

/** La page porte du texte exploitable (sinon c'est un scan). */
export function hasTextLayer(page: PageTokens): boolean {
    return page.tokens.reduce((count, token) => count + token.text.replace(/\s/g, '').length, 0) >= TEXT_LAYER_MIN_CHARS;
}

function throwIfAborted(signal?: AbortSignal) {
    if (signal?.aborted) throw new DOMException('Lecture annulée', 'AbortError');
}

/** Lit un document (PDF ou image) sur l'appareil. */
export async function readDocument(file: Blob, options: ReadDocumentOptions): Promise<DocumentReading> {
    const openSession = options.openSession ?? openOcrSession;
    let session: OcrSession | null = null;
    const ocr = async () => (session ??= await openSession(ocrLanguageFor(options.locale)));
    try {
        if (!(await isPdf(file))) {
            if (options.ocr === false) return { pages: [{ page: 1, tokens: [] }], source: 'text', unread: true };
            const prepared = await prepareImage(file);
            throwIfAborted(options.signal);
            const { words } = await (await ocr()).read(prepared.canvas);
            return { pages: [{ page: 1, tokens: wordsToTokens(words, prepared.scale, prepared.height) }], source: 'ocr' };
        }

        const pdf = await openPdfDocument(file);
        try {
            const pages = await extractPages(pdf);
            let source: DocumentReading['source'] = 'text';
            let unread = false;
            for (const page of pages) {
                if (hasTextLayer(page)) continue;
                if (options.ocr === false) {
                    unread = true;
                    continue;
                }
                throwIfAborted(options.signal);
                const { canvas: rendered, scale, height } = await renderPdfPage(await pdf.getPage(page.page), SCAN_DPI);
                const prepared = prepareSource(rendered, rendered.width, rendered.height, 1);
                const { words } = await (await ocr()).read(prepared.canvas);
                page.tokens = wordsToTokens(words, scale, height);
                source = 'ocr';
            }
            return unread ? { pages, source, unread } : { pages, source };
        } finally {
            void pdf.loadingTask.destroy();
        }
    } finally {
        if (session) await (session as OcrSession).close();
    }
}

/** Ligne d'une page avec ses morceaux positionnés (de gauche à droite), pour les lecteurs qui lisent des colonnes. */
export interface PageRow {
    y: number;
    h: number;
    tokens: Token[];
}

/** Lignes d'une page, de haut en bas, morceaux triés de gauche à droite (tolérance : moitié de la hauteur). */
export function pageRows(page: PageTokens): PageRow[] {
    const rows: PageRow[] = [];
    for (const token of [...page.tokens].filter((t) => t.text.trim()).sort((a, b) => b.y - a.y)) {
        const h = token.h ?? 10;
        const row = rows.find((r) => Math.abs(r.y - token.y) <= Math.max(r.h, h) / 2);
        if (row) row.tokens.push(token);
        else rows.push({ y: token.y, h, tokens: [token] });
    }
    for (const row of rows) row.tokens.sort((a, b) => a.x - b.x);
    return rows;
}

/** Lignes de texte d'une page, de haut en bas, mots triés de gauche à droite. */
export function pageLines(page: PageTokens): string[] {
    return pageRows(page).map((row) => row.tokens.map((t) => t.text.trim()).join(' '));
}

/** Lignes de tout le document, page après page. */
export function documentLines(reading: DocumentReading): string[] {
    return reading.pages.flatMap(pageLines);
}
