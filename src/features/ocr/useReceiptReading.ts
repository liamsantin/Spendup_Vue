import { ocrLanguageFor, recognizeText, type OcrReader } from '@/features/ocr/engine';
import { readReceipt, type ReceiptReading } from '@/features/ocr/receipt-parse';
import { useDocumentReading } from '@/features/ocr/useDocumentReading';

/**
 * Lecture d'une photo de ticket pour proposer son montant et sa date. Sur l'appareil seulement (voir `engine`) ;
 * le résultat n'est qu'une proposition.
 * @param reader Lecture du texte (tesseract.js par défaut, remplacé dans les tests).
 */
export function useReceiptReading(reader: OcrReader = recognizeText) {
    const state = useDocumentReading<{ image: Blob; locale: string; today: string }, ReceiptReading>(async ({ image, locale, today }) => {
        const found = readReceipt(await reader(image, ocrLanguageFor(locale)), today);
        return found.amount === null && found.date === null ? null : found;
    });

    /**
     * @param image Photo en clair, avant tout chiffrement.
     * @param locale Langue de l'interface (choix du modèle).
     * @param today Date du jour `AAAA-MM-JJ` de l'utilisateur : une date future n'est pas proposée.
     */
    function read(image: Blob, locale: string, today: string): Promise<void> {
        return state.read({ image, locale, today });
    }

    return { reading: state.reading, result: state.result, failed: state.failed, read, clear: state.clear };
}
