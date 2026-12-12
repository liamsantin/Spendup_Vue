import { formatCalendarDate } from '@/features/liabilities/format';
import {
    CONTRACT_NOTICE_TERMS,
    CONTRACT_NOTICE_UNITS,
    CONTRACT_SOON_DAYS,
    CONTRACT_STATUSES,
    CONTRACT_TYPES,
    type Contract,
    type ContractLinkedRecurring,
    type ContractNoticeTerm,
    type ContractNoticeUnit,
    type ContractStatus,
    type ContractType
} from './types';

export { formatCalendarDate };

export function isContractType(value: unknown): value is ContractType {
    return typeof value === 'string' && (CONTRACT_TYPES as readonly string[]).includes(value);
}

export function isContractStatus(value: unknown): value is ContractStatus {
    return typeof value === 'string' && (CONTRACT_STATUSES as readonly string[]).includes(value);
}

export function isContractNoticeUnit(value: unknown): value is ContractNoticeUnit {
    return typeof value === 'string' && (CONTRACT_NOTICE_UNITS as readonly string[]).includes(value);
}

export function isContractNoticeTerm(value: unknown): value is ContractNoticeTerm {
    return typeof value === 'string' && (CONTRACT_NOTICE_TERMS as readonly string[]).includes(value);
}

/** Contrat encore en cours (actif ou suspendu). */
export function isContractOpen(contract: Pick<Contract, 'status'>): boolean {
    return contract.status === 'active' || contract.status === 'suspendu';
}

/** Ton de l'urgence : `danger` sous 14 jours, `warn` sous le seuil « bientôt », sinon rien. */
export function deadlineTone(contract: Pick<Contract, 'daysToDeadline'>): 'danger' | 'warn' | null {
    const days = contract.daysToDeadline;
    if (days === null || days < 0) return null;
    if (days <= 14) return 'danger';
    if (days <= CONTRACT_SOON_DAYS) return 'warn';
    return null;
}

export function matchesContractSearch(contract: Pick<Contract, 'name' | 'tierName' | 'contractNumber'>, needle: string): boolean {
    const n = needle.trim().toLocaleLowerCase();
    if (!n) return true;
    return [contract.name, contract.tierName, contract.contractNumber].some((value) => value?.toLocaleLowerCase().includes(n));
}

/** Ordre de l'API : en cours d'abord, dernier jour pour résilier le plus proche, prochaine fin, nom. */
export function compareContracts(a: Contract, b: Contract): number {
    const rank = (c: Contract) => (c.status === 'active' ? 0 : c.status === 'suspendu' ? 1 : 2);
    const max = '9999-12-31';
    return (
        rank(a) - rank(b) ||
        (a.cancellationDeadline ?? max).localeCompare(b.cancellationDeadline ?? max) ||
        (a.nextPossibleEnd ?? max).localeCompare(b.nextPossibleEnd ?? max) ||
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
}

/** Coût mensuel indicatif des charges actives liées, par devise (lecture seule, principe 1). */
const MONTHLY_FACTORS: Record<string, number> = {
    quotidien: 365 / 12,
    hebdomadaire: 52 / 12,
    mensuel: 1,
    trimestriel: 1 / 3,
    semestriel: 1 / 6,
    annuel: 1 / 12
};

type LinkedAmount = Pick<ContractLinkedRecurring, 'amount' | 'currency' | 'frequency' | 'isActive'>;

function activeLinks(list: LinkedAmount[]): LinkedAmount[] {
    return list.filter((r) => r.isActive && MONTHLY_FACTORS[r.frequency] !== undefined);
}

function monthlySum(list: LinkedAmount[], currency: string): number {
    const amount = list.filter((r) => r.currency === currency).reduce((sum, r) => sum + r.amount * MONTHLY_FACTORS[r.frequency], 0);
    return Math.round(amount * 100) / 100;
}

export function monthlyCostOf(contract: Pick<Contract, 'expenses'>): { amount: number; currency: string } | null {
    const active = activeLinks(contract.expenses);
    if (!active.length) return null;
    return { amount: monthlySum(active, active[0].currency), currency: active[0].currency };
}

/** Montant mensuel indicatif d'un contrat : coût, revenu, ou net si charges et revenus sont liés (une seule devise). */
export type ContractMonthly = {
    kind: 'cost' | 'income' | 'netCost' | 'netIncome';
    /** Toujours positif ; `kind` dit le sens. */
    amount: number;
    currency: string;
    cost: number;
    income: number;
};

export function monthlySummaryOf(contract: Pick<Contract, 'expenses' | 'incomes'>): ContractMonthly | null {
    const expenses = activeLinks(contract.expenses);
    const incomes = activeLinks(contract.incomes ?? []);
    const first = expenses[0] ?? incomes[0];
    if (!first) return null;
    const currency = first.currency;
    const cost = monthlySum(expenses, currency);
    const income = monthlySum(incomes, currency);
    const hasCost = expenses.some((r) => r.currency === currency);
    const hasIncome = incomes.some((r) => r.currency === currency);
    if (hasCost && !hasIncome) return { kind: 'cost', amount: cost, currency, cost, income };
    if (hasIncome && !hasCost) return { kind: 'income', amount: income, currency, cost, income };
    const net = Math.round((income - cost) * 100) / 100;
    return { kind: net > 0 ? 'netIncome' : 'netCost', amount: Math.abs(net), currency, cost, income };
}

export function normalizeContract(raw: Contract): Contract {
    return {
        ...raw,
        type: isContractType(raw.type) ? raw.type : 'other',
        status: isContractStatus(raw.status) ? raw.status : 'active',
        noticeUnit: isContractNoticeUnit(raw.noticeUnit) ? raw.noticeUnit : 'days',
        noticeTerm: isContractNoticeTerm(raw.noticeTerm) ? raw.noticeTerm : null,
        effectiveNoticeTerm: isContractNoticeTerm(raw.effectiveNoticeTerm) ? raw.effectiveNoticeTerm : 'term',
        expenses: Array.isArray(raw.expenses) ? raw.expenses : [],
        incomes: Array.isArray(raw.incomes) ? raw.incomes : [],
        isFamily: raw.isFamily === true,
        canManage: raw.canManage !== false
    };
}

/** Type de contrat proposé pour une charge récurrente (création depuis une charge). */
export function contractTypeForExpense(expenseType: string | null | undefined): ContractType {
    if (expenseType === 'assurance' || expenseType === 'abonnement' || expenseType === 'loyer') return expenseType;
    if (expenseType === 'leasing' || expenseType === 'credit' || expenseType === 'service') return expenseType;
    return 'other';
}

/** Type de contrat proposé pour un revenu récurrent (création depuis un revenu) : un loyer encaissé relève d'un bail. */
export function contractTypeForIncome(incomeType: string | null | undefined): ContractType {
    return incomeType === 'loyerEncaisse' ? 'loyer' : 'other';
}
