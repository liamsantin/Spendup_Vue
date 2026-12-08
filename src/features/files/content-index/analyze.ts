/**
 * Analyse d'un fichier sur l'appareil (lot 4, phase 7) : texte lu (couche texte d'un PDF, OCR sur demande), type
 * reconnu, date et émetteur proposés. Le texte gardé pour la recherche est réduit (espaces) et ses longs numéros
 * masqués : numéro AVS, carte, compte (section 3 de la roadmap du lot). Module chargé au premier usage.
 */
import { classifyDocument, type DocumentGuess } from '@/features/ocr/classify';
import { documentLines, readDocument } from '@/features/ocr/document';
import { maskLongNumbers } from '@/features/ocr/readers/account-statement';

/** Au-delà, le texte gardé est coupé (un relevé de plusieurs pages tient largement). */
export const INDEX_TEXT_MAX = 100_000;

const AVS_NUMBER = /\b756[.\s]?\d{4}[.\s]?\d{4}[.\s]?\d{2}\b/g;

export interface FileAnalysis {
    guess: DocumentGuess | null;
    /** Texte gardé pour la recherche (masqué, borné). */
    text: string;
    /** Une page (scan, photo) n'a pas été lue faute d'OCR. */
    unread: boolean;
    source: 'text' | 'ocr';
}

/** Texte de recherche : une ligne par ligne du document, numéros sensibles masqués. */
export function indexText(lines: readonly string[]): string {
    return lines
        .map((line) => maskLongNumbers(line.replace(/\s+/g, ' ').trim().replace(AVS_NUMBER, '756.****.****.**')))
        .filter(Boolean)
        .join('\n')
        .slice(0, INDEX_TEXT_MAX);
}

/** Analyse à partir des lignes déjà lues (tests, documents d'exemple). */
export function analyzeLines(lines: readonly string[], unread = false, source: FileAnalysis['source'] = 'text'): FileAnalysis {
    return { guess: classifyDocument(lines), text: indexText(lines), unread, source };
}

export interface AnalyzeOptions {
    locale: string;
    /** `true` : lire aussi les scans et photos (moteur OCR chargé). Faux par défaut : couche texte seulement. */
    ocr?: boolean;
    signal?: AbortSignal;
}

/** Lit et analyse un fichier lisible (PDF ou photo) sur l'appareil. */
export async function analyzeFile(file: Blob, options: AnalyzeOptions): Promise<FileAnalysis> {
    const reading = await readDocument(file, { locale: options.locale, signal: options.signal, ocr: options.ocr === true });
    return analyzeLines(documentLines(reading), reading.unread === true, reading.source);
}
