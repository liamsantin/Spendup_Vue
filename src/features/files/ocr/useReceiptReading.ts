import { ref, shallowRef } from 'vue';
import { ocrLanguageFor, recognizeText, type OcrReader } from '@/features/files/ocr/ocr-engine';
import { readReceipt, type ReceiptReading } from '@/features/files/ocr/receipt-parse';

/**
 * Lecture d'une photo de ticket pour proposer son montant et sa date. Sur l'appareil seulement (voir `ocr-engine`) ;
 * le résultat n'est qu'une proposition.
 * @param reader Lecture du texte (tesseract.js par défaut, remplacé dans les tests).
 */
export function useReceiptReading(reader: OcrReader = recognizeText) {
    const reading = ref(false);
    const result = shallowRef<ReceiptReading | null>(null);
    /** Lecture faite, mais ni montant ni date trouvés, ou moteur indisponible. */
    const failed = ref(false);
    let requestId = 0;

    /**
     * @param image Photo en clair, avant tout chiffrement.
     * @param locale Langue de l'interface (choix du modèle).
     * @param today Date du jour `AAAA-MM-JJ` de l'utilisateur : une date future n'est pas proposée.
     */
    async function read(image: Blob, locale: string, today: string): Promise<void> {
        const id = ++requestId;
        reading.value = true;
        result.value = null;
        failed.value = false;
        try {
            const found = readReceipt(await reader(image, ocrLanguageFor(locale)), today);
            if (id !== requestId) return;
            if (found.amount === null && found.date === null) failed.value = true;
            else result.value = found;
        } catch {
            if (id === requestId) failed.value = true;
        } finally {
            if (id === requestId) reading.value = false;
        }
    }

    function clear() {
        requestId += 1;
        reading.value = false;
        result.value = null;
        failed.value = false;
    }

    return { reading, result, failed, read, clear };
}
