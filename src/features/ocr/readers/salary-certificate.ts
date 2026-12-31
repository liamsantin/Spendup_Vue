/**
 * Lecteur du certificat de salaire (formulaire 11, lot 4, section 6) par numéro de case : le formulaire est le même
 * dans toute la Suisse. Texte du PDF, sinon OCR. Le code Swissdec n'est pas lu tant que sa spécification n'est pas
 * obtenue (D9). Le numéro AVS et l'identité de l'employé ne sont jamais repris.
 */
import { documentLines, readDocument, type ReadDocumentOptions } from '../document';
import { amountsInLine } from '../parse/amount';
import { normalizeText } from './text-rules';

/** Cases lues (chiffres du formulaire 11). */
export const SALARY_BOXES = [
    '1',
    '2.1',
    '2.2',
    '2.3',
    '3',
    '4',
    '5',
    '6',
    '7',
    '8',
    '9',
    '10.1',
    '10.2',
    '11',
    '12',
    '13.1.1',
    '13.1.2',
    '13.2.1',
    '13.2.2',
    '13.2.3',
    '13.3',
    '14'
] as const;
export type SalaryBox = (typeof SALARY_BOXES)[number];

export type SalaryNetCheck = 'ok' | 'mismatch' | 'missing';

export interface SalaryCertificateReading {
    employer: string | null;
    year: number | null;
    /** Montant de chaque case trouvée ; une case vide vaut 0, une case au montant illisible est absente. */
    boxes: Partial<Record<SalaryBox, number>>;
    /** Contrôle : case 11 = case 8 − 9 − 10.1 − 10.2 (au centime). */
    netCheck: SalaryNetCheck;
    /** Lu par OCR (à relire) plutôt que dans la couche texte du PDF. */
    fromOcr: boolean;
}

/** Case par chiffres seuls : l'OCR lit parfois « 13.1.1 » comme « 13.11 ». */
const BY_DIGITS = new Map<string, SalaryBox>(SALARY_BOXES.map((box) => [box.replace(/\./g, ''), box]));
const ONLY_AMOUNT = /^[\s\d'’"‘°.,-]+$/;
const BOX_AT_START = /^\s*(\d{1,2}(?:\.\d{1,2}){0,2})\.?(?=\s|$)/;
const WORDS = [
    'certificat de salaire',
    'lohnausweis',
    'certificato di salario',
    'salary certificate',
    'formulaire 11',
    'formular 11',
    'modulo 11'
];
const EMPLOYER = ['employeur', 'arbeitgeber', 'datore di lavoro', 'employer'];
/** Plafond d'un montant de case (un salaire annuel dépasse 100 000). */
const MAX = 100_000_000;
/** Francs entiers en fin de ligne (« 88'400 », « 88 400 », « 640 ») : le formulaire 11 s'écrit souvent sans centimes. */
const WHOLE_AT_END = /(?<![\d.,'’"‘°–-])(\d{1,3}(?:['’"‘° ]\d{3})+|\d{1,8})$/;
/** Ligne faite d'un seul montant, avec ou sans centimes. */
const SINGLE_AMOUNT = /^(?:\d{1,3}(?:['’"‘° ]\d{3})+|\d{3,8})(?:[.,]\d{2}|\.-)?$/;
/** Case laissée à zéro (« 0 », « 0.00 », « 0.- »). */
const ZERO_AT_END = /(?:^|\s)0(?:[.,]00?|\.-)?$/;
/** Nombre du libellé et non montant : « chiffres 2 à 7 », « Ziffer 2–7 ». */
const LABEL_BEFORE_NUMBER = /(?:chiffres?|ziffern?|cifr[ae]|cases?|\d\s*(?:a|bis|-|–))\s*$/;
/** Dernier mot chiffré qui appartient au libellé : « 7) », « 10.1 ». */
const LABEL_TOKEN = /^(?:\(?\d{1,2}[):]|1[03]\.\d(?:\.\d)?)$/;
/** Taux (« 5.30 % ») et dates (« 31.12.2026 ») du libellé : pas des montants. */
const RATE_OR_DATE = /\d+(?:[.,]\d+)?\s*%|\b\d{1,2}\.\d{1,2}\.(?:\d{4}|\d{2})\b/g;

function cents(value: number): number {
    return Math.round(value * 100);
}

/** Contrôle net = brut − cotisations ; `missing` si la case 8 ou 11 manque ou vaut 0 (0 = 0 ne prouve rien). */
export function salaryNetCheck(boxes: SalaryCertificateReading['boxes']): SalaryNetCheck {
    const gross = boxes['8'];
    const net = boxes['11'];
    if (!gross || !net) return 'missing';
    const computed = cents(gross) - cents(boxes['9'] ?? 0) - cents(boxes['10.1'] ?? 0) - cents(boxes['10.2'] ?? 0);
    return computed === cents(net) ? 'ok' : 'mismatch';
}

/**
 * Montant d'une case, à droite de son libellé : `0` si la case est vide, `null` si un nombre est là sans être lisible.
 * Sur un scan, des chiffres sans séparateur (« 640000 ») sont peut-être un montant qui a perdu son point : pas repris.
 */
function boxAmount(rest: string, year: number | null, fromOcr: boolean): number | null {
    const text = rest.replace(RATE_OR_DATE, ' ').trimEnd();
    const amounts = amountsInLine(text, MAX);
    if (amounts.length) return amounts[amounts.length - 1];

    const last = /\S+$/.exec(text)?.[0] ?? '';
    if (!/\d/.test(last) || ZERO_AT_END.test(text) || LABEL_TOKEN.test(last)) return 0;
    const whole = WHOLE_AT_END.exec(text);
    if (!whole) return null;

    const digits = whole[1].replace(/\D/g, '');
    const grouped = digits.length < whole[1].length;
    const value = Number(digits);
    const before = normalizeText(text.slice(0, whole.index));
    if (LABEL_BEFORE_NUMBER.test(before)) return grouped ? null : 0;
    if (!grouped) {
        if (/^20\d{2}$/.test(digits) && (year === null || Math.abs(value - year) <= 1)) return 0;
        // « 88 400 00 » : la fin d'un montant coupé, pas un montant.
        if (digits.length < 3 && /\d\s*$/.test(before)) return null;
        if (fromOcr && digits.length > 3) return null;
    }
    return value < MAX ? value : null;
}

/** Lecture des lignes d'un certificat ; `null` si ce n'en est pas un ou si ni la case 8 ni la case 11 ne sont lues. */
export function readSalaryCertificateText(lines: string[], fromOcr = false): SalaryCertificateReading | null {
    const text = normalizeText(lines.join(' '));
    if (!WORDS.some((word) => text.includes(word))) return null;

    const yearMatch = /(?:annee|jahr|anno|year)\s*(20\d{2})/.exec(text) ?? /au\s+31\.12\.(20\d{2})|bis\s+31\.12\.(20\d{2})/.exec(text);
    const year = yearMatch ? Number(yearMatch[1] ?? yearMatch[2]) : null;

    const boxes: SalaryCertificateReading['boxes'] = {};
    const seen = new Set<SalaryBox>();
    let amountLine = -1;
    lines.forEach((line, index) => {
        if (index === amountLine) return;
        const match = BOX_AT_START.exec(line);
        const box = match ? BY_DIGITS.get(match[1].replace(/\./g, '')) : undefined;
        if (!match || !box || seen.has(box)) return;
        seen.add(box);
        let amount = boxAmount(line.slice(match[0].length), year, fromOcr);
        // Scan : le montant tombe parfois sur la ligne suivante, seul.
        const next = ZERO_AT_END.test(line.trimEnd()) ? undefined : lines[index + 1]?.trim();
        if (!amount && next && SINGLE_AMOUNT.test(next)) {
            amount = boxAmount(next, year, fromOcr);
            amountLine = index + 1;
        } else if (!amount && next && ONLY_AMOUNT.test(next)) {
            amount = amountsInLine(next, MAX).at(-1) ?? amount;
        }
        if (amount !== null) boxes[box] = amount;
    });
    if (boxes['8'] === undefined && boxes['11'] === undefined) return null;

    const employerLine = lines.find((line) => EMPLOYER.some((word) => normalizeText(line).startsWith(word)));
    const employer =
        employerLine
            ?.replace(/^[^:]*:\s*/, '')
            .split(',')[0]
            ?.trim() || null;

    return { employer, year, boxes, netCheck: salaryNetCheck(boxes), fromOcr };
}

/** Lit un certificat de salaire sur l'appareil. */
export async function readSalaryCertificate(file: Blob, options: ReadDocumentOptions): Promise<SalaryCertificateReading | null> {
    const reading = await readDocument(file, options);
    return readSalaryCertificateText(documentLines(reading), reading.source === 'ocr');
}
