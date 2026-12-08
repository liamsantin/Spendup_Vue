/**
 * Contenu du QR code d'une QR-facture (Swiss Payment Standards, version 2.x : `SPC` / `0200`) et informations de
 * facture Swico S1 (`//S1/…`). Le QR ne porte pas d'échéance : elle vient des conditions S1 (date + délai net) ou
 * du texte de la facture.
 */
import { addDays, isoDate } from './date';
import { isQrIban, isValidIban, isValidQrr, isValidScor, normalizeIban } from './iban';

export interface SwissQrAddress {
    name: string;
    /** Rue et numéro (adresse structurée) ou première ligne (adresse combinée). */
    line1: string;
    /** Code postal et localité. */
    line2: string;
    country: string;
}

export interface SwissQrBillInformation {
    invoiceNumber: string | null;
    /** Date de la facture `AAAA-MM-JJ`. */
    invoiceDate: string | null;
    /** Délai net de paiement en jours (condition à 0 % d'escompte), ou `null`. */
    paymentDays: number | null;
    /** Échéance calculée : date de la facture + délai net. */
    dueDate: string | null;
}

export interface SwissQrBill {
    iban: string;
    /** `true` : QR-IBAN, la référence est une QRR. */
    qrIban: boolean;
    creditor: SwissQrAddress;
    /** Montant, ou `null` s'il est laissé à la personne qui paie. */
    amount: number | null;
    currency: 'CHF' | 'EUR';
    debtor: SwissQrAddress | null;
    referenceType: 'QRR' | 'SCOR' | 'NON';
    reference: string | null;
    message: string | null;
    /** Informations de facture brutes (`//S1/…`), ou `null`. */
    billInformationRaw: string | null;
    billInformation: SwissQrBillInformation | null;
}

export type SwissQrInvalid = 'not-swiss-qr' | 'version' | 'iban' | 'reference' | 'amount' | 'currency';

export type SwissQrResult = { ok: true; bill: SwissQrBill } | { ok: false; reason: SwissQrInvalid };

function address(lines: string[], start: number): SwissQrAddress | null {
    const [type, name, a, b, postCode, town, country] = lines.slice(start, start + 7).map((v) => (v ?? '').trim());
    if (!name) return null;
    if (type === 'K') return { name, line1: a, line2: b, country };
    return { name, line1: [a, b].filter(Boolean).join(' '), line2: [postCode, town].filter(Boolean).join(' '), country };
}

/** Lit le texte d'un QR suisse ; contrôle la structure, l'IBAN, la référence, le montant et la devise. */
export function parseSwissQr(payload: string): SwissQrResult {
    const lines = payload.replace(/\r\n?/g, '\n').split('\n');
    if (lines[0]?.trim() !== 'SPC') return { ok: false, reason: 'not-swiss-qr' };
    if (!/^02\d\d$/.test(lines[1]?.trim() ?? '') || lines[2]?.trim() !== '1') return { ok: false, reason: 'version' };
    if (lines.length < 31 || lines[30]?.trim() !== 'EPD') return { ok: false, reason: 'not-swiss-qr' };

    const iban = normalizeIban(lines[3] ?? '');
    if (!isValidIban(iban) || !/^(CH|LI)/.test(iban)) return { ok: false, reason: 'iban' };
    const qrIban = isQrIban(iban);

    const creditor = address(lines, 4);
    if (!creditor) return { ok: false, reason: 'not-swiss-qr' };

    const rawAmount = lines[18]?.trim() ?? '';
    const amount = rawAmount === '' ? null : Number(rawAmount);
    if (amount !== null && (!/^\d{1,9}\.\d{2}$/.test(rawAmount) || amount <= 0)) return { ok: false, reason: 'amount' };

    const currency = lines[19]?.trim();
    if (currency !== 'CHF' && currency !== 'EUR') return { ok: false, reason: 'currency' };

    const referenceType = lines[27]?.trim();
    const reference = (lines[28] ?? '').replace(/\s+/g, '') || null;
    if (referenceType === 'QRR') {
        if (!qrIban || !reference || !isValidQrr(reference)) return { ok: false, reason: 'reference' };
    } else if (referenceType === 'SCOR') {
        if (qrIban || !reference || !isValidScor(reference)) return { ok: false, reason: 'reference' };
    } else if (referenceType === 'NON') {
        if (qrIban || reference) return { ok: false, reason: 'reference' };
    } else {
        return { ok: false, reason: 'reference' };
    }

    const billInformationRaw = lines[31]?.trim() || null;
    return {
        ok: true,
        bill: {
            iban,
            qrIban,
            creditor,
            amount,
            currency,
            debtor: address(lines, 20),
            referenceType,
            reference,
            message: lines[29]?.trim() || null,
            billInformationRaw,
            billInformation: billInformationRaw ? parseSwicoS1(billInformationRaw) : null
        }
    };
}

/** Date S1 `AAMMJJ` → `AAAA-MM-JJ`. */
function s1Date(value: string): string | null {
    const match = /^(\d{2})(\d{2})(\d{2})/.exec(value);
    return match ? isoDate(2000 + Number(match[1]), Number(match[2]), Number(match[3])) : null;
}

/**
 * Informations de facture Swico S1 : `/10/` numéro, `/11/` date (ou période), `/40/` conditions
 * (`escompte:jours;…`, la condition à 0 % donne le délai net). Les autres balises sont ignorées. `\/` échappe un `/`.
 */
export function parseSwicoS1(raw: string): SwissQrBillInformation | null {
    if (!raw.startsWith('//S1/')) return null;
    const parts = raw
        .slice(5)
        .split(/(?<!\\)\//)
        .map((part) => part.replace(/\\\//g, '/'));
    const tags = new Map<string, string>();
    for (let i = 0; i + 1 < parts.length; i += 2) tags.set(parts[i], parts[i + 1]);

    const invoiceDate = tags.has('11') ? s1Date(tags.get('11')!) : null;
    let paymentDays: number | null = null;
    for (const condition of (tags.get('40') ?? '').split(';')) {
        const [discount, days] = condition.split(':');
        if (days !== undefined && Number(discount) === 0 && /^\d+$/.test(days)) paymentDays = Number(days);
    }
    return {
        invoiceNumber: tags.get('10') || null,
        invoiceDate,
        paymentDays,
        dueDate: invoiceDate && paymentDays !== null ? addDays(invoiceDate, paymentDays) : null
    };
}
