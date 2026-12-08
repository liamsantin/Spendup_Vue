/**
 * PDF texte minimal, fabriqué dans l'onglet pour les documents d'exemple de la démo (lot 4, principe 8) : une police
 * standard (Helvetica, WinAnsi), du texte positionné, aucune image. pdf.js en lit la couche texte comme celle d'un PDF
 * natif ; aucune bibliothèque ni requête n'est nécessaire.
 */
import type { PageTokens, Token } from '@/features/ocr/types';

/** Morceau de texte : abscisse (points depuis la gauche) et texte. */
export type SampleCell = [x: number, text: string];

/** Ligne d'une page : ses morceaux, une taille de police et un gras éventuels. */
export interface SampleLine {
    cells: SampleCell[];
    size?: number;
    bold?: boolean;
}

export interface SamplePage {
    lines: SampleLine[];
}

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const TOP = 790;
const LEFT = 50;
const DEFAULT_SIZE = 10;

/** Ordonnée de chaque ligne : de haut en bas, l'interligne suit la taille du texte. */
function lineYs(page: SamplePage): number[] {
    let y = TOP;
    return page.lines.map((line) => {
        const current = y;
        y -= Math.round((line.size ?? DEFAULT_SIZE) * 1.6);
        return current;
    });
}

/** Caractères WinAnsi : Latin-1 tel quel, quelques signes typographiques, le reste remplacé. */
const WIN_ANSI_EXTRA: Record<string, number> = { '’': 0x92, '‘': 0x91, '–': 0x96, '—': 0x97, '€': 0x80 };

function winAnsiByte(char: string): number {
    const code = char.charCodeAt(0);
    if (WIN_ANSI_EXTRA[char] !== undefined) return WIN_ANSI_EXTRA[char];
    return code < 256 ? code : 0x3f;
}

/** Chaîne PDF littérale, parenthèses et barres obliques inverses échappées. */
function pdfString(text: string): string {
    return `(${text.replace(/[\\()]/g, (char) => `\\${char}`)})`;
}

function contentStream(page: SamplePage): string {
    const ys = lineYs(page);
    const ops: string[] = [];
    page.lines.forEach((line, index) => {
        const font = line.bold ? 'F2' : 'F1';
        const size = line.size ?? DEFAULT_SIZE;
        for (const [x, text] of line.cells) {
            if (!text) continue;
            ops.push(`BT /${font} ${size} Tf 1 0 0 1 ${LEFT + x} ${ys[index]} Tm ${pdfString(text)} Tj ET`);
        }
    });
    return ops.join('\n');
}

function toBytes(text: string): Uint8Array {
    const bytes = new Uint8Array(text.length);
    for (let index = 0; index < text.length; index++) bytes[index] = winAnsiByte(text[index]);
    return bytes;
}

/** Octets d'un PDF d'une ou plusieurs pages (table des renvois exacte : un caractère = un octet). */
export function textPdf(pages: SamplePage[]): Uint8Array {
    const objects: string[] = [];
    /** Numéro (1-based) de l'objet ajouté. */
    const add = (body: string) => objects.push(body);

    const catalog = add('');
    const pagesId = add('');
    const regular = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const pageIds = pages.map((page) => {
        const stream = contentStream(page);
        const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
        return add(
            `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
                `/Resources << /Font << /F1 ${regular} 0 R /F2 ${bold} 0 R >> >> /Contents ${content} 0 R >>`
        );
    });
    objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

    let text = '%PDF-1.4\n';
    const offsets: number[] = [];
    objects.forEach((body, index) => {
        offsets.push(text.length);
        text += `${index + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = text.length;
    text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    text += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
    text += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return toBytes(text);
}

/** Le PDF comme fichier choisi par le visiteur. */
export function textPdfFile(pages: SamplePage[], fileName: string): File {
    return new File([textPdf(pages) as BlobPart], fileName, { type: 'application/pdf' });
}

/**
 * Mêmes pages au format des lecteurs, comme pdf.js les rendrait (largeur estimée) : sert aux tests, qui n'ouvrent pas
 * de PDF.
 */
export function samplePageTokens(pages: SamplePage[]): PageTokens[] {
    return pages.map((page, pageIndex) => {
        const ys = lineYs(page);
        const tokens: Token[] = [];
        page.lines.forEach((line, index) => {
            const size = line.size ?? DEFAULT_SIZE;
            for (const [x, text] of line.cells) {
                if (text) tokens.push({ text, x: LEFT + x, y: ys[index], w: text.length * size * 0.5, h: size });
            }
        });
        return { page: pageIndex + 1, tokens };
    });
}
