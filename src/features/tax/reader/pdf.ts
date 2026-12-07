import { extractPages, loadPdfjs } from '@/features/ocr/pdf';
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

/** Lit le PDF sur l'appareil (aucun envoi réseau) : rapport de lecture, ou `null` si le format n'est pas reconnu. */
export async function readTaxPdf(file: File, labelFor?: (target: string) => string): Promise<ReadReport | null> {
    const { getDocument } = await loadPdfjs();
    const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    try {
        return readPages(await extractPages(await task.promise), labelFor);
    } finally {
        void task.destroy();
    }
}

/** Lit une décision de taxation ou un décompte en PDF sur l'appareil (aucun envoi réseau) : `null` si rien n'est reconnu. */
export async function readAssessmentPdf(file: Blob): Promise<AssessmentRead | null> {
    const { getDocument } = await loadPdfjs();
    const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    try {
        return readAssessmentPages(await extractPages(await task.promise));
    } finally {
        void task.destroy();
    }
}
