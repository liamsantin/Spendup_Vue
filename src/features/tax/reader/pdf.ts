import { readDocument, type DocumentReading } from '@/features/ocr/document';
import { readAssessmentPages, type AssessmentRead } from './assessment';
import { readForm } from './engine';
import { findProfile } from './profiles';
import type { PageTokens, ReadReport } from './types';

export { extractPages, openPdfDocument } from '@/features/ocr/pdf';

/** Lit un document déjà extrait : `null` si aucun profil ne le reconnaît. */
export function readPages(pages: PageTokens[], labelFor?: (target: string) => string): ReadReport | null {
    const text = pages.flatMap((page) => page.tokens.map((token) => token.text)).join(' ');
    const profile = findProfile(text);
    return profile ? readForm(pages, profile, labelFor) : null;
}

/** Options d'une lecture : langue (modèle OCR d'une page scannée) et lecture déjà faite (tests). */
export interface TaxReadOptions {
    locale?: string;
    read?: (file: Blob, locale: string) => Promise<DocumentReading>;
}

function documentOf(file: Blob, options: TaxReadOptions): Promise<DocumentReading> {
    const locale = options.locale ?? 'fr';
    return options.read ? options.read(file, locale) : readDocument(file, { locale });
}

/**
 * Lit la déclaration sur l'appareil (aucun envoi réseau) : couche texte du PDF, sinon OCR des pages scannées (lot 4,
 * phase 5). Les montants lus avec une confiance faible restent « à vérifier ». `null` si le format n'est pas reconnu.
 */
export async function readTaxPdf(
    file: Blob,
    labelFor?: (target: string) => string,
    options: TaxReadOptions = {}
): Promise<ReadReport | null> {
    return readPages((await documentOf(file, options)).pages, labelFor);
}

/** Lit une décision de taxation ou un décompte (PDF natif ou scanné) sur l'appareil : `null` si rien n'est reconnu. */
export async function readAssessmentPdf(file: Blob, options: TaxReadOptions = {}): Promise<AssessmentRead | null> {
    return readAssessmentPages((await documentOf(file, options)).pages);
}
