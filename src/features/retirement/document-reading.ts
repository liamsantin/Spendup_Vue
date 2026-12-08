/**
 * Lecture d'un document de prévoyance (lot 4, phase 4) appliquée au simulateur retraite : certificat LPP, attestation 3a,
 * estimation AVS. Seuls les champs que le document donne sont remplacés ; rien n'est enregistré d'office.
 */
import type { PensionReading } from '@/features/ocr/readers/pension';

/** Certificat de salaire (formulaire 11) lu : le brut (case 8) donne le salaire annuel du simulateur. */
export type SalaryDocument = { kind: 'salary'; annualSalary: number };

/** Document de prévoyance ou certificat de salaire. */
export type RetirementDocument = PensionReading | SalaryDocument;

export type LppMode = 'pension' | 'capital' | 'current';

/** Champs du simulateur touchés par une lecture, tels que saisis (texte). */
export interface RetirementDocumentFields {
    avs: string;
    lppMode: LppMode;
    lppPension: string;
    lppCapital: string;
    lppRate: string;
    pillar3a: string;
    salary: string;
}

function text(value: number): string {
    return value.toFixed(2).replace(/\.00$/, '');
}

/**
 * Certificat LPP : la rente projetée d'abord (ce que la caisse annonce), sinon le capital projeté, sinon l'avoir actuel
 * (projeté par l'application). Le taux de conversion imprimé accompagne le capital.
 */
export function applyPensionReading(fields: RetirementDocumentFields, reading: RetirementDocument): RetirementDocumentFields {
    const next = { ...fields };
    if (reading.kind === 'salary') {
        next.salary = text(reading.annualSalary);
    } else if (reading.kind === 'avs') {
        if (reading.monthlyPension !== null) next.avs = text(reading.monthlyPension);
    } else if (reading.kind === 'pillar3a') {
        if (reading.balance !== null) next.pillar3a = text(reading.balance);
    } else if (reading.projectedPension !== null) {
        next.lppMode = 'pension';
        next.lppPension = text(reading.projectedPension);
    } else if (reading.projectedCapital !== null) {
        next.lppMode = 'capital';
        next.lppCapital = text(reading.projectedCapital);
        if (reading.conversionRate !== null) next.lppRate = text(reading.conversionRate);
    } else if (reading.retirementAssets !== null) {
        next.lppMode = 'current';
        next.lppCapital = text(reading.retirementAssets);
        if (reading.conversionRate !== null) next.lppRate = text(reading.conversionRate);
    }
    return next;
}

/** Montants lus à montrer dans la proposition, par clé de libellé. */
export function pensionProposalValues(reading: RetirementDocument): { key: string; amount: number }[] {
    const values: { key: string; amount: number | null }[] =
        reading.kind === 'salary'
            ? [{ key: 'salary', amount: reading.annualSalary }]
            : reading.kind === 'avs'
              ? [{ key: 'avsMonthly', amount: reading.monthlyPension }]
              : reading.kind === 'pillar3a'
                ? [{ key: 'pillar3aBalance', amount: reading.balance }]
                : [
                      { key: 'lppPension', amount: reading.projectedPension },
                      { key: 'lppCapital', amount: reading.projectedCapital },
                      { key: 'lppAssets', amount: reading.retirementAssets },
                      { key: 'lppBuyIn', amount: reading.maxBuyIn }
                  ];
    return values.filter((v): v is { key: string; amount: number } => v.amount !== null);
}
