/**
 * Certificat de salaire lu (lot 4, phase 5) → propositions de la déclaration : salaire net (case 11) et rachats LPP
 * (case 10.2). Les autres cases sont montrées, pas proposées : elles sont déjà comprises dans le net, ou ne sont pas
 * déductibles telles quelles (frais remboursés par l'employeur).
 */
import type { SalaryCertificateReading } from '@/features/ocr/readers/salary-certificate';
import type { TaxLine, TaxPerson, TaxSuggestion } from '@/features/tax/types';

const TARGETS: { box: '11' | '10.2'; code: string }[] = [
    { box: '11', code: 'income.employed' },
    { box: '10.2', code: 'deduction.pillar2BuyIn' }
];

/**
 * Propositions du certificat pour une personne. « Vérifiée » seulement si le contrôle net = brut − cotisations
 * recoupe et que la lecture vient de la couche texte du PDF ; sinon « à vérifier ». Une ligne saisie séparément pour le
 * canton et la Confédération reçoit le même montant des deux côtés.
 */
export function salaryCertificateSuggestions(
    reading: SalaryCertificateReading,
    person: TaxPerson,
    lines: Pick<TaxLine, 'code' | 'label' | 'splitsCompetence'>[],
    originLabel: (box: string) => string
): TaxSuggestion[] {
    const check = reading.netCheck === 'ok' && !reading.fromOcr ? 'verified' : 'toCheck';
    const byCode = new Map(lines.map((line) => [line.code, line]));
    return TARGETS.flatMap(({ box, code }) => {
        const amount = reading.boxes[box];
        const line = byCode.get(code);
        if (!amount || amount <= 0 || !line) return [];
        const base: TaxSuggestion = {
            code,
            label: line.label,
            person,
            competence: 'both',
            amount: Math.round(amount * 100) / 100,
            currency: 'CHF',
            originLabel: originLabel(box),
            check
        };
        return line.splitsCompetence ? (['cantonal', 'federal'] as const).map((competence) => ({ ...base, competence })) : [base];
    });
}
