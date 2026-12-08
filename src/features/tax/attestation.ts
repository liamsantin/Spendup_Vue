/**
 * Attestation lue (lot 4, phase 5) → proposition de déduction sur la ligne de la déclaration qui lui correspond.
 * Toujours « à vérifier » : une attestation ne porte pas de total à recouper.
 */
import type { AttestationKind, AttestationReading } from '@/features/ocr/readers/tax-attestation';
import type { TaxLine, TaxPerson, TaxSuggestion } from '@/features/tax/types';

export const ATTESTATION_TARGETS: Record<AttestationKind, string> = {
    donation: 'deduction.donations',
    childcare: 'deduction.childcare',
    healthPremiums: 'deduction.insurance',
    debtInterest: 'deduction.debtInterest'
};

export function attestationSuggestions(
    reading: AttestationReading,
    person: TaxPerson,
    lines: Pick<TaxLine, 'code' | 'label' | 'splitsCompetence'>[],
    originLabel: string
): TaxSuggestion[] {
    const code = ATTESTATION_TARGETS[reading.kind];
    const line = lines.find((candidate) => candidate.code === code);
    if (!line || reading.amount <= 0) return [];
    const base: TaxSuggestion = {
        code,
        label: line.label,
        person,
        competence: 'both',
        amount: Math.round(reading.amount * 100) / 100,
        currency: 'CHF',
        originLabel,
        check: 'toCheck'
    };
    return line.splitsCompetence ? (['cantonal', 'federal'] as const).map((competence) => ({ ...base, competence })) : [base];
}
