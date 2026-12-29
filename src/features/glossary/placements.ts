import type { SavingsType } from '@/features/assets/types';
import type { LiabilityType } from '@/features/liabilities/types';
import type { InsuranceType, RecurringIncomeType } from '@/features/recurring-payments/types';

/** Terme expliqué à côté d'une liste, selon la valeur choisie. */
export const SAVINGS_TYPE_TERMS: Partial<Record<SavingsType, string>> = { pilier3a: 'pillar3a', pilier3b: 'pillar3b' };

export const LIABILITY_TYPE_TERMS: Partial<Record<LiabilityType, string>> = { hypotheque: 'mortgageRanks' };

export const INSURANCE_TYPE_TERMS: Partial<Record<InsuranceType, string>> = {
    healthBasic: 'basicInsurance',
    healthSupplementary: 'supplementaryInsurance',
    life: 'pillar3b'
};

export const INCOME_TYPE_TERMS: Partial<Record<RecurringIncomeType, string>> = { treiziemeSalaire: 'thirteenthSalary' };

/** Terme lié à une valeur, ou `null` : la liste n'a rien à expliquer pour elle. */
export function termFor(terms: Partial<Record<string, string>>, value: string | null | undefined): string | null {
    return (value && terms[value]) || null;
}

/** Montants légaux affichés sur les fiches d'aide (`aids.amounts.*`). */
export const AID_AMOUNT_TERMS: Partial<Record<string, string>> = {
    avsPensionMin: 'avs',
    avsPensionMax: 'avs',
    avsCoupleCap: 'avs',
    familyAllowanceChildMin: 'familyAllowances',
    familyAllowanceTrainingMin: 'familyAllowances',
    lamalOrdinaryFranchise: 'franchise',
    lamalOptionalFranchises: 'franchise',
    lamalQuotePartRate: 'quotePart',
    lamalQuotePartMaxAdult: 'quotePart'
};
