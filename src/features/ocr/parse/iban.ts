/** IBAN (ISO 13616) et références de paiement suisses : QRR (modulo 10 récursif) et SCOR (ISO 11649). */

const compact = (value: string) => value.replace(/\s+/g, '').toUpperCase();
const lettersToDigits = (text: string) => text.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));

function mod97(numeric: string): number {
    let rest = 0;
    for (const c of numeric) rest = (rest * 10 + Number(c)) % 97;
    return rest;
}

/** IBAN sans espaces, en majuscules. */
export const normalizeIban = compact;

/** IBAN par groupes de 4 (`CH44 3199 9123 0008 8901 2`), pour l'affichage. */
export function formatIban(value: string): string {
    return compact(value).replace(/(.{4})(?=.)/g, '$1 ');
}

/** IBAN valide (structure et clé modulo 97). Suisse et Liechtenstein : 21 caractères. */
export function isValidIban(value: string): boolean {
    const iban = compact(value);
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
    if (/^(CH|LI)/.test(iban) && iban.length !== 21) return false;
    return mod97(lettersToDigits(iban.slice(4) + iban.slice(0, 4))) === 1;
}

/** QR-IBAN : IBAN suisse ou liechtensteinois dont l'identifiant d'institution est entre 30000 et 31999. */
export function isQrIban(value: string): boolean {
    const iban = compact(value);
    if (!isValidIban(iban) || !/^(CH|LI)/.test(iban)) return false;
    const iid = Number(iban.slice(4, 9));
    return iid >= 30000 && iid <= 31999;
}

/** Chiffre de contrôle modulo 10 récursif (référence QRR, ex-BVR). */
export function mod10Recursive(digits: string): number {
    const table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];
    let carry = 0;
    for (const c of digits) carry = table[(carry + Number(c)) % 10];
    return (10 - carry) % 10;
}

/** Référence QRR : 27 chiffres, le dernier est la clé modulo 10 récursif. */
export function isValidQrr(value: string): boolean {
    const ref = compact(value);
    return /^\d{27}$/.test(ref) && mod10Recursive(ref.slice(0, 26)) === Number(ref[26]);
}

/** Référence créancier ISO 11649 (`RF` + 2 chiffres + 1 à 21 caractères). */
export function isValidScor(value: string): boolean {
    const ref = compact(value);
    if (!/^RF\d{2}[A-Z0-9]{1,21}$/.test(ref)) return false;
    return mod97(lettersToDigits(ref.slice(4) + ref.slice(0, 4))) === 1;
}

/** Référence de paiement pour l'affichage : QRR par groupes de 5 depuis la droite (`21 00000 …`), SCOR par groupes de 4. */
export function formatPaymentReference(value: string): string {
    const ref = compact(value);
    if (/^\d{27}$/.test(ref)) return `${ref.slice(0, 2)} ${ref.slice(2).replace(/(.{5})(?=.)/g, '$1 ')}`;
    return ref.replace(/(.{4})(?=.)/g, '$1 ');
}
