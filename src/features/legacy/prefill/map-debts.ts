/**
 * Passifs, prêts entre personnes et dettes partagées → « dettes et créances » ; une hypothèque liée à un bien
 * immobilier va avec le bien, en « immobilier ». Seules les dettes ouvertes sont proposées. Fonctions pures.
 */
import type { Liability } from '@/features/liabilities/types';
import type { PersonalLoan } from '@/features/personal-loans/types';
import type { SharedDebt } from '@/features/shared-debts/types';
import { compact, legacyProposal } from '@/features/legacy/prefill/proposal';
import type { LegacyProposal } from '@/features/legacy/prefill/types';

/**
 * @param liabilities Passifs du compte.
 * @param realEstateAssetIds Identifiants des biens immobiliers (une hypothèque qui en finance un va en « immobilier »).
 */
export function mapLiabilities(liabilities: readonly Liability[], realEstateAssetIds: ReadonlySet<string>): LegacyProposal[] {
    return compact(
        liabilities
            .filter((liability) => liability.status === 'active')
            .map((liability) =>
                legacyProposal(
                    'liability',
                    liability.publicId,
                    liability.assetPublicId && realEstateAssetIds.has(liability.assetPublicId) ? 'property' : 'debts',
                    {
                        name: liability.name,
                        institution: liability.lenderTierName,
                        amount: liability.remainingAmount,
                        currency: liability.currency,
                        details: { endDate: liability.plannedEndDate }
                    }
                )
            )
    );
}

export function mapPersonalLoans(loans: readonly PersonalLoan[]): LegacyProposal[] {
    return compact(
        loans
            .filter((loan) => loan.status === 'active')
            .map((loan) =>
                legacyProposal('personalLoan', loan.publicId, 'debts', {
                    name: loan.label || loan.counterpartName,
                    institution: loan.counterpartName,
                    amount: loan.remainingAmount,
                    currency: loan.currency,
                    details: { direction: loan.direction === 'pret' ? 'lent' : 'borrowed', endDate: loan.plannedEndDate }
                })
            )
    );
}

function counterpartName(debt: SharedDebt): string | null {
    const person = debt.counterpart;
    if (!person) return null;
    const full = [person.firstName, person.name].filter(Boolean).join(' ').trim();
    return full || person.username || null;
}

export function mapSharedDebts(debts: readonly SharedDebt[]): LegacyProposal[] {
    return compact(
        debts
            .filter((debt) => debt.status === 'aRembourser' || debt.status === 'partiellementRemboursee')
            .map((debt) =>
                legacyProposal('sharedDebt', debt.publicId, 'debts', {
                    name: debt.label,
                    institution: counterpartName(debt),
                    amount: debt.remainingAmount,
                    currency: debt.currency,
                    details: { direction: debt.role === 'creditor' ? 'lent' : 'borrowed', dueDate: debt.dueDate }
                })
            )
    );
}
