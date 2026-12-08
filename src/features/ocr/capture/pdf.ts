/**
 * PDF de plusieurs pages photographiées (lot 4, phase 8) : chaque page est une image JPEG posée telle quelle
 * (`DCTDecode`), sans réencodage ni dépendance. Le PDF est un scan : les lecteurs le lisent par OCR, page par page.
 */

export interface JpegPage {
    jpeg: Uint8Array;
    width: number;
    height: number;
}

/** Résolution supposée des pages, pour la taille d'impression (une page A4 de 2480 px fait 210 mm). */
const PAGE_DPI = 300;

const encoder = new TextEncoder();

/** Un PDF dont chaque page porte une image JPEG en pleine page. */
export function jpegPagesPdf(pages: readonly JpegPage[]): Uint8Array<ArrayBuffer> {
    if (!pages.length) throw new Error('Aucune page');
    const chunks: Uint8Array[] = [];
    const offsets: number[] = [];
    let length = 0;
    const push = (part: string | Uint8Array) => {
        const bytes = typeof part === 'string' ? encoder.encode(part) : part;
        chunks.push(bytes);
        length += bytes.length;
    };
    const object = (id: number, body: string | (string | Uint8Array)[]) => {
        offsets[id] = length;
        push(`${id} 0 obj\n`);
        for (const part of Array.isArray(body) ? body : [body]) push(part);
        push('\nendobj\n');
    };

    // 1 : catalogue, 2 : arbre des pages, puis par page : page, image, contenu.
    const pageIds = pages.map((_, i) => 3 + i * 3);
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`);
    pages.forEach((page, i) => {
        const [pageId, imageId, contentId] = [pageIds[i], pageIds[i] + 1, pageIds[i] + 2];
        const w = round2((page.width * 72) / PAGE_DPI);
        const h = round2((page.height * 72) / PAGE_DPI);
        const content = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
        object(
            pageId,
            `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`
        );
        object(imageId, [
            `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
            page.jpeg,
            '\nendstream'
        ]);
        object(contentId, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    });

    const count = 3 + pages.length * 3;
    const xref = length;
    push(`xref\n0 ${count}\n0000000000 65535 f \n`);
    for (let id = 1; id < count; id++) push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
    push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

    const out = new Uint8Array(length);
    let at = 0;
    for (const chunk of chunks) {
        out.set(chunk, at);
        at += chunk.length;
    }
    return out;
}

function round2(value: number): number {
    return Math.round(value * 100) / 100;
}

/** Fichier rendu au lecteur : la photo seule pour une page, un PDF au-delà. */
export function capturedDocument(pages: readonly JpegPage[], baseName: string): File {
    if (pages.length === 1) return new File([pages[0].jpeg as Uint8Array<ArrayBuffer>], `${baseName}.jpg`, { type: 'image/jpeg' });
    return new File([jpegPagesPdf(pages)], `${baseName}.pdf`, { type: 'application/pdf' });
}
