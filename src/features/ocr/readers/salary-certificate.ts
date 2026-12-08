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
    /** Montant de chaque case trouvée ; une case présente sans montant vaut 0. */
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

function cents(value: number): number {
    return Math.round(value * 100);
}

/** Contrôle net = brut − cotisations ; `missing` si la case 8 ou 11 manque. */
export function salaryNetCheck(boxes: SalaryCertificateReading['boxes']): SalaryNetCheck {
    const gross = boxes['8'];
    const net = boxes['11'];
    if (gross === undefined || net === undefined) return 'missing';
    const computed = cents(gross) - cents(boxes['9'] ?? 0) - cents(boxes['10.1'] ?? 0) - cents(boxes['10.2'] ?? 0);
    return computed === cents(net) ? 'ok' : 'mismatch';
}

/** Lecture des lignes d'un certificat ; `null` si ce n'en est pas un ou si ni la case 8 ni la case 11 ne sont lues. */
export function readSalaryCertificateText(lines: string[], fromOcr = false): SalaryCertificateReading | null {
    const text = normalizeText(lines.join(' '));
    if (!WORDS.some((word) => text.includes(word))) return null;

    const boxes: SalaryCertificateReading['boxes'] = {};
    lines.forEach((line, index) => {
        const match = BOX_AT_START.exec(line);
        const box = match ? BY_DIGITS.get(match[1].replace(/\./g, '')) : undefined;
        if (!match || !box || box in boxes) return;
        let amounts = amountsInLine(line.slice(match[0].length), MAX);
        // Scan : le montant tombe parfois sur la ligne suivante, seul.
        const next = lines[index + 1];
        if (!amounts.length && next && ONLY_AMOUNT.test(next)) amounts = amountsInLine(next, MAX);
        boxes[box] = amounts.length ? amounts[amounts.length - 1] : 0;
    });
    if (boxes['8'] === undefined && boxes['11'] === undefined) return null;

    const employerLine = lines.find((line) => EMPLOYER.some((word) => normalizeText(line).startsWith(word)));
    const employer =
        employerLine
            ?.replace(/^[^:]*:\s*/, '')
            .split(',')[0]
            ?.trim() || null;
    const yearMatch = /(?:annee|jahr|anno|year)\s*(20\d{2})/.exec(text) ?? /au\s+31\.12\.(20\d{2})|bis\s+31\.12\.(20\d{2})/.exec(text);
    const year = yearMatch ? Number(yearMatch[1] ?? yearMatch[2]) : null;

    return { employer, year, boxes, netCheck: salaryNetCheck(boxes), fromOcr };
}

/** Lit un certificat de salaire sur l'appareil. */
export async function readSalaryCertificate(file: Blob, options: ReadDocumentOptions): Promise<SalaryCertificateReading | null> {
    const reading = await readDocument(file, options);
    return readSalaryCertificateText(documentLines(reading), reading.source === 'ocr');
}
