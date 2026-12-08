/** pdf.js sur l'appareil : chargé à la demande, aucun envoi réseau. */
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { PageTokens } from './types';

let pdfjsReady: Promise<typeof import('pdfjs-dist')> | null = null;

export function loadPdfjs() {
    pdfjsReady ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([pdfjs, worker]) => {
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        return pdfjs;
    });
    return pdfjsReady;
}

/** Ouvre un PDF avec pdf.js sur l'appareil (aucun envoi réseau). */
export async function openPdfDocument(blob: Blob): Promise<PDFDocumentProxy> {
    const { getDocument } = await loadPdfjs();
    return getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
}

/** Texte positionné de chaque page, via un document pdf.js déjà ouvert (utilisable avec la build Node de pdf.js). */
export async function extractPages(pdf: Pick<PDFDocumentProxy, 'numPages' | 'getPage'>): Promise<PageTokens[]> {
    const pages: PageTokens[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const content = await (await pdf.getPage(pageNumber)).getTextContent();
        const tokens: PageTokens['tokens'] = [];
        for (const item of content.items) {
            if (!('str' in item)) continue;
            tokens.push({ text: item.str, x: item.transform[4], w: item.width, y: item.transform[5], h: item.height || undefined });
        }
        pages.push({ page: pageNumber, tokens });
    }
    return pages;
}

/** Un fichier est un PDF (type annoncé ou signature `%PDF`). */
export async function isPdf(file: Blob): Promise<boolean> {
    if (file.type === 'application/pdf') return true;
    const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    return String.fromCharCode(...head) === '%PDF-';
}

/** Page rendue en image (canevas), à `dpi` points par pouce, bornée à 4200 px de côté. */
export async function renderPdfPage(page: PDFPageProxy, dpi = 300): Promise<{ canvas: HTMLCanvasElement; scale: number; height: number }> {
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(dpi / 72, 4200 / Math.max(base.width, base.height));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D indisponible');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    return { canvas, scale, height: base.height };
}
