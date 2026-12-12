/**
 * Contrats (roadmap Contrats, phase 6) → une proposition par contrat en cours (actif ou suspendu), rangée comme sa
 * charge l'aurait été : assurance en « assurances », bail en « immobilier », leasing et crédit en « dettes », les autres
 * en « contrats ». Un contrat résilié ou échu reste connu (lien, écarts) sans être proposé. Les charges liées à un
 * contrat ne sont plus proposées une seconde fois (`coveredExpenseIds`). Fonctions pures.
 */
import type { Contract, ContractType } from '@/features/contracts/types';
import { compact, legacyProposal } from '@/features/legacy/prefill/proposal';
import type { LegacyProposal } from '@/features/legacy/prefill/types';
import type { LegacySection } from '@/features/legacy/types';

const SECTION_OF: Record<ContractType, LegacySection> = {
    assurance: 'insurance',
    loyer: 'property',
    leasing: 'debts',
    credit: 'debts',
    abonnement: 'contracts',
    service: 'contracts',
    other: 'contracts'
};

function isCurrent(contract: Contract): boolean {
    return contract.status === 'active' || contract.status === 'suspendu';
}

/** Montant indicatif : celui de la charge liée quand il n'y en a qu'une. */
function amountOf(contract: Contract): { amount: number | null; currency: string | null } {
    const expenses = contract.expenses ?? [];
    return expenses.length === 1 ? { amount: expenses[0].amount, currency: expenses[0].currency } : { amount: null, currency: null };
}

/** Propositions des contrats. */
export function mapContracts(contracts: readonly Contract[]): LegacyProposal[] {
    return compact(
        contracts.map((contract) =>
            legacyProposal(
                'contract',
                contract.publicId,
                SECTION_OF[contract.type] ?? 'contracts',
                {
                    name: contract.name,
                    institution: contract.tierName,
                    reference: contract.contractNumber,
                    ...amountOf(contract),
                    details: {
                        cancellationDeadline: contract.cancellationDeadline,
                        nextPossibleEnd: contract.nextPossibleEnd
                    }
                },
                isCurrent(contract)
            )
        )
    );
}

/** Charges liées à un contrat : déjà couvertes par la proposition du contrat. */
export function coveredExpenseIds(contracts: readonly Contract[]): Set<string> {
    return new Set(contracts.flatMap((contract) => (contract.expenses ?? []).map((expense) => expense.publicId)));
}
