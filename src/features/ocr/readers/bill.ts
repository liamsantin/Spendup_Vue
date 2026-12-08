/**
 * Lecteur de factures (lot 4, section 5) : QR-facture d'abord (données exactes), sinon le texte de la facture
 * (PDF natif ou OCR). Rend une proposition ; rien n'est enregistré sans que la personne l'applique.
 */
import { readCodes } from '../codes';
import { documentLines, readDocument, type ReadDocumentOptions } from '../document';
import { amountsInLine } from '../parse/amount';
import { addDays, datesIn } from '../parse/date';
import { isValidIban, isValidQrr, isValidScor, normalizeIban } from '../parse/iban';
import { parseSwissQr, type SwissQrBill } from '../parse/swiss-qr';
import { isPdf, openPdfDocument, renderPdfPage } from '../pdf';
import { readTotal } from '../receipt-parse';
import { amountAfterLabel, dateAfterLabel, findLabelLine, normalizeText } from './text-rules';

export interface BillReading {
    /** `qr` : lu dans le QR-code (exact) ; `text` : lu dans le texte de la facture (à vérifier). */
    source: 'qr' | 'text';
    creditorName: string | null;
    iban: string | null;
    amount: number | null;
    currency: 'CHF' | 'EUR' | null;
    reference: string | null;
    referenceType: 'QRR' | 'SCOR' | null;
    message: string | null;
    invoiceNumber: string | null;
    dueDate: string | null;
    /** `S1` : date et délai du QR ; `text` : lue sur la facture ; `null` : à saisir. */
    dueDateSource: 'S1' | 'text' | null;
}

const DUE_LABELS = [
    'payable jusqu',
    'a payer jusqu',
    'echeance',
    'date limite de paiement',
    'zahlbar bis',
    'fallig',
    'falligkeit',
    'zahlungsfrist bis',
    'scadenza',
    'pagabile entro',
    'da pagare entro',
    'due date',
    'payable by',
    'due by'
];
const INVOICE_DATE_LABELS = ['date de facture', 'date :', 'date:', 'rechnungsdatum', 'datum', 'data fattura', 'data:', 'invoice date'];
const NET_DAYS = /(\d{1,3})\s*(?:jours?|tage|giorni|days)\s*(?:net|netto|netti)?/i;
const INVOICE_NUMBER =
    /(?:facture|rechnung|fattura|invoice)\s*(?:n[°o]\.?|nr\.?|no\.?|num(?:ero|éro)?|#)?\s*:?\s*([A-Z0-9][A-Z0-9\-/.]{2,24})/i;
const TOTAL_LABELS = ['total', 'montant', 'a payer', 'betrag', 'summe', 'importo', 'totale', 'amount due'];

/** Échéance lue dans le texte : libellé « payable jusqu'au … », sinon date de facture + « 30 jours net ». */
export function dueDateFromText(lines: string[]): string | null {
    const labelled = dateAfterLabel(lines, DUE_LABELS);
    if (labelled) return labelled;
    const daysLine = lines.find((line) => NET_DAYS.test(line));
    const invoiceDate = dateAfterLabel(lines, INVOICE_DATE_LABELS);
    if (daysLine && invoiceDate) return addDays(invoiceDate, Number(NET_DAYS.exec(daysLine)![1]));
    return null;
}

/** Numéro de facture lu dans le texte. */
export function invoiceNumberFromText(lines: string[]): string | null {
    for (const line of lines) {
        const match = INVOICE_NUMBER.exec(line);
        if (match && /\d/.test(match[1])) return match[1].replace(/[.]$/, '');
    }
    return null;
}

/** Proposition à partir du seul texte d'une facture sans QR (ou d'un QR illisible). */
export function readBillText(lines: string[]): BillReading {
    const ibanMatch = lines.join(' ').match(/\b(CH|LI)\d{2}(?:\s?[0-9A-Z]{4}){4}\s?[0-9A-Z]\b/);
    const iban = ibanMatch && isValidIban(ibanMatch[0]) ? normalizeIban(ibanMatch[0]) : null;
    const reference =
        lines
            .flatMap((line) =>
                [...line.matchAll(/\b(\d{2}(?:\s?\d{5}){5}|RF\d{2}(?:\s?[0-9A-Z]{1,4}){1,6})\b/g)].map((m) => m[1].replace(/\s/g, ''))
            )
            .find((value) => isValidQrr(value) || isValidScor(value)) ?? null;
    const amount = readTotal(lines.join('\n')) ?? amountAfterLabel(lines, TOTAL_LABELS);
    const dueDate = dueDateFromText(lines);
    const firstLine = lines.find((line) => /[a-z]{3}/i.test(line) && !amountsInLine(line).length && !datesIn(line).length);
    const currencyLine = findLabelLine(lines, ['eur']);
    return {
        source: 'text',
        creditorName: firstLine?.trim() ?? null,
        iban,
        amount,
        currency: currencyLine >= 0 && !normalizeText(lines.join(' ')).includes('chf') ? 'EUR' : 'CHF',
        reference,
        referenceType: reference ? (reference.startsWith('RF') ? 'SCOR' : 'QRR') : null,
        message: null,
        invoiceNumber: invoiceNumberFromText(lines),
        dueDate,
        dueDateSource: dueDate ? 'text' : null
    };
}

/** Proposition à partir d'un QR-facture ; l'échéance vient de S1, sinon du texte (s'il est fourni). */
export function readBillQr(bill: SwissQrBill, lines: string[] = []): BillReading {
    const s1 = bill.billInformation;
    const textDue = s1?.dueDate ? null : dueDateFromText(lines);
    return {
        source: 'qr',
        creditorName: bill.creditor.name,
        iban: bill.iban,
        amount: bill.amount,
        currency: bill.currency,
        reference: bill.reference,
        referenceType: bill.referenceType === 'NON' ? null : bill.referenceType,
        message: bill.message,
        invoiceNumber: s1?.invoiceNumber ?? invoiceNumberFromText(lines),
        dueDate: s1?.dueDate ?? textDue,
        dueDateSource: s1?.dueDate ? 'S1' : textDue ? 'text' : null
    };
}

/** Premier QR-facture valide d'un fichier (image, ou pages d'un PDF rendues sur l'appareil). */
async function findSwissQr(file: Blob, signal?: AbortSignal): Promise<SwissQrBill | null> {
    const fromCodes = async (image: Blob | ImageData) => {
        for (const code of await readCodes(image)) {
            const read = parseSwissQr(code.text);
            if (read.ok) return read.bill;
        }
        return null;
    };
    if (!(await isPdf(file))) return fromCodes(file);
    const pdf = await openPdfDocument(file);
    try {
        for (let number = 1; number <= Math.min(pdf.numPages, 3); number++) {
            if (signal?.aborted) return null;
            const { canvas } = await renderPdfPage(await pdf.getPage(number), 200);
            const context = canvas.getContext('2d');
            if (!context) continue;
            const found = await fromCodes(context.getImageData(0, 0, canvas.width, canvas.height));
            if (found) return found;
        }
        return null;
    } finally {
        void pdf.loadingTask.destroy();
    }
}

/** Lit une facture (photo, PDF, capture) sur l'appareil ; `null` si rien d'utile n'est trouvé. */
export async function readBill(file: Blob, options: ReadDocumentOptions): Promise<BillReading | null> {
    const qr = await findSwissQr(file, options.signal);
    if (qr?.billInformation?.dueDate) return readBillQr(qr);
    // Échéance absente du QR, ou pas de QR : le texte de la facture (couche PDF, sinon OCR).
    const lines = documentLines(await readDocument(file, options));
    if (qr) return readBillQr(qr, lines);
    const text = readBillText(lines);
    return text.amount === null && text.dueDate === null && text.iban === null ? null : text;
}
