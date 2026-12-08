/**
 * Lecture d'un QR code ou d'un code-barres 2D dans une image fixe (photo, PDF rendu, capture), sans caméra :
 * QR-facture, certificat de salaire Swissdec, eCH-0196. Bibliothèque ZXing en WebAssembly (`zxing-wasm`), dont le
 * moteur est servi par Spend.Up (`ocr/codes/…`, plugin `ocrAssets`) : sans `locateFile`, elle irait le chercher sur
 * un CDN (décision D3 du lot 4).
 */

export type CodeFormat = 'QRCode' | 'DataMatrix' | 'PDF417' | 'Aztec';

export interface ReadCode {
    format: string;
    text: string;
}

/** Fichier du moteur, servi sous `ocr/codes/`. */
export const CODES_WASM_FILE = 'zxing_reader.wasm';

/** Adresse du moteur, sur l'origine de la page. */
export function codesWasmUrl(base: string, pageUrl: string): string {
    return new URL(`${base.replace(/\/?$/, '/')}ocr/codes/${CODES_WASM_FILE}`, pageUrl).href;
}

/** `locateFile` du module : le moteur vient toujours de Spend.Up. */
export function codesLocateFile(base: string, pageUrl: string) {
    return (path: string, prefix: string) => (path.endsWith('.wasm') ? codesWasmUrl(base, pageUrl) : prefix + path);
}

let readerReady: Promise<typeof import('zxing-wasm/reader')> | null = null;

function loadReader() {
    readerReady ??= import('zxing-wasm/reader').then(async (zxing) => {
        await zxing.prepareZXingModule({
            overrides: { locateFile: codesLocateFile(import.meta.env.BASE_URL, window.location.href) },
            fireImmediately: true
        });
        return zxing;
    });
    return readerReady;
}

/** Codes lisibles dans l'image, dans les formats demandés (QR par défaut). */
export async function readCodes(image: Blob | ImageData, formats: CodeFormat[] = ['QRCode']): Promise<ReadCode[]> {
    const { readBarcodes } = await loadReader();
    const results = await readBarcodes(image, { formats, tryHarder: true, maxNumberOfSymbols: 4 });
    return results.filter((result) => result.isValid).map((result) => ({ format: result.format, text: result.text }));
}
