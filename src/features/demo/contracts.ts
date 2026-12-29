/**
 * Contrats en mode démo (`/api/contracts`) : mêmes règles que l'API, échéances calculées à chaque lecture
 * par `computeTiming` (copie de `ContractSchedule`).
 */
import { createPublicId, demoDb } from '@/features/demo/db';
import { duesFromExpense, duesFromIncome, todayYmd } from '@/features/demo/recurring';
import { buildContractPayload, emptyContractFormFields } from '@/features/contracts/payload';
import { computeTiming, daysBetween, effectiveStatus, termOf } from '@/features/contracts/schedule';
import {
    CONTRACT_NOT_FOUND_MESSAGE,
    type Contract,
    type ContractCancellationPayload,
    type ContractNoticeTerm,
    type ContractNoticeUnit,
    type ContractPayload,
    type ContractSuggestion,
    type ContractType,
    CONTRACT_SUGGESTION_EXPENSE_TYPES
} from '@/features/contracts/types';
import type { RecurringExpense } from '@/features/recurring-payments/types';
import { AppError } from '@/utils/errors/app-error';

/** Contrat tel qu'enregistré : le lien vers les charges est gardé ici (côté API il est porté par la charge). */
export type DemoContract = {
    publicId: string;
    name: string;
    type: ContractType;
    status: 'active' | 'suspendu';
    startDate: string;
    endDate: string | null;
    renewalAuto: boolean;
    renewalMonths: number | null;
    noticeValue: number | null;
    noticeUnit: ContractNoticeUnit;
    noticeTerm: ContractNoticeTerm | null;
    cancellationSentOn: string | null;
    cancellationEffectiveOn: string | null;
    tierPublicId: string | null;
    contractNumber: string | null;
    reminderDaysBefore: number | null;
    notes: string | null;
    isFamily: boolean;
    expensePublicIds: string[];
    incomePublicIds: string[];
    createdAt: string;
    updatedAt: string | null;
};

const base = (overrides: Partial<DemoContract> & Pick<DemoContract, 'publicId' | 'name' | 'type' | 'startDate'>): DemoContract => ({
    status: 'active',
    endDate: null,
    renewalAuto: false,
    renewalMonths: null,
    noticeValue: null,
    noticeUnit: 'days',
    noticeTerm: null,
    cancellationSentOn: null,
    cancellationEffectiveOn: null,
    tierPublicId: null,
    contractNumber: null,
    reminderDaysBefore: null,
    notes: null,
    isFamily: false,
    expensePublicIds: [],
    incomePublicIds: [],
    createdAt: '2026-01-10T09:00:00.000Z',
    updatedAt: null,
    ...overrides
});

/** Jeu de démo (référence 2026-11-14) : bail et LAMal à résilier bientôt, Swisscom reconduit, un abonnement résilié. */
export function seedContracts(): DemoContract[] {
    return [
        base({
            publicId: 'CTRBAIL',
            name: 'Bail de l’appartement',
            type: 'loyer',
            startDate: '2021-04-01',
            noticeValue: 3,
            noticeUnit: 'months',
            noticeTerm: 'endOfMonth',
            tierPublicId: 'TIERREG',
            contractNumber: 'BAIL-2021-118',
            expensePublicIds: ['REXLOYR'],
            notes: 'Résiliation par lettre recommandée, signée par les deux titulaires.'
        }),
        base({
            publicId: 'CTRLAMA',
            name: 'Assurance maladie (LAMal)',
            type: 'assurance',
            startDate: '2024-01-01',
            endDate: '2024-12-31',
            renewalAuto: true,
            renewalMonths: 12,
            noticeValue: 1,
            noticeUnit: 'months',
            tierPublicId: 'TIERCSS',
            contractNumber: '756.1234.5678.97',
            expensePublicIds: ['REXCSS1']
        }),
        base({
            publicId: 'CTRSWC1',
            name: 'Abonnement mobile',
            type: 'abonnement',
            startDate: '2025-05-01',
            endDate: '2027-04-30',
            renewalAuto: true,
            renewalMonths: 12,
            noticeValue: 60,
            tierPublicId: 'TIERSWC',
            contractNumber: 'SC-4471-22',
            expensePublicIds: ['REXSWC1']
        }),
        base({
            publicId: 'CTRFIT1',
            name: 'Salle de sport',
            type: 'abonnement',
            startDate: '2025-01-01',
            noticeValue: 1,
            noticeUnit: 'months',
            noticeTerm: 'endOfMonth',
            cancellationSentOn: '2026-05-20',
            cancellationEffectiveOn: '2026-06-30'
        })
    ];
}

type Result = { status: number; body: unknown };

const ok = (body: unknown): Result => ({ status: 200, body });

function fail(message: string, status = 400): never {
    throw new AppError(message, status);
}

function find(id: string): DemoContract {
    return demoDb().contracts.find((c) => c.publicId === id) ?? fail(CONTRACT_NOT_FOUND_MESSAGE, 404);
}

function respond(c: DemoContract, today = todayYmd()): Contract {
    const db = demoDb();
    const timing = computeTiming(c, today);
    const expenses = db.recurringExpenses
        .filter((e) => c.expensePublicIds.includes(e.publicId))
        .map((e) => ({
            publicId: e.publicId,
            name: e.name,
            amount: e.plannedAmount,
            currency: e.currency,
            frequency: String(e.frequency),
            endDate: e.endDate,
            isActive: e.isActive
        }));
    return {
        publicId: c.publicId,
        name: c.name,
        type: c.type,
        status: timing.status,
        startDate: c.startDate,
        endDate: c.endDate,
        renewalAuto: c.renewalAuto,
        renewalMonths: c.renewalMonths,
        noticeValue: c.noticeValue,
        noticeUnit: c.noticeUnit,
        noticeTerm: c.noticeTerm,
        effectiveNoticeTerm: termOf(c),
        termEnd: timing.termEnd,
        nextPossibleEnd: timing.nextPossibleEnd,
        cancellationDeadline: timing.cancellationDeadline,
        daysToDeadline: timing.cancellationDeadline ? daysBetween(today, timing.cancellationDeadline) : null,
        cancellationSentOn: c.cancellationSentOn,
        cancellationEffectiveOn: c.cancellationEffectiveOn,
        tierPublicId: c.tierPublicId,
        tierName: c.tierPublicId ? (db.tiers.find((t) => t.publicId === c.tierPublicId)?.name ?? null) : null,
        contractNumber: c.contractNumber,
        reminderDaysBefore: c.reminderDaysBefore,
        notes: c.notes,
        isFamily: c.isFamily,
        canManage: true,
        expenses,
        incomes: db.recurringIncomes
            .filter((i) => c.incomePublicIds.includes(i.publicId))
            .map((i) => ({
                publicId: i.publicId,
                name: i.name,
                amount: i.plannedAmount,
                currency: i.currency,
                frequency: String(i.frequency),
                endDate: i.endDate,
                isActive: i.isActive
            })),
        createdAt: c.createdAt,
        updatedAt: c.updatedAt
    };
}

/** Revalide côté démo avec les mêmes règles que le formulaire (l'API refait le contrôle). */
function validated(body: unknown): ContractPayload {
    const raw = (body ?? {}) as ContractPayload;
    const built = buildContractPayload(
        emptyContractFormFields({
            name: raw.name ?? '',
            type: raw.type ?? '',
            startDate: raw.startDate ?? null,
            endDate: raw.endDate ?? null,
            renewalAuto: raw.renewalAuto === true,
            renewalMonths: raw.renewalMonths == null ? '' : String(raw.renewalMonths),
            noticeValue: raw.noticeValue == null ? '' : String(raw.noticeValue),
            noticeUnit: raw.noticeUnit ?? 'days',
            noticeTerm: raw.noticeTerm ?? '',
            tierPublicId: raw.tierPublicId ?? '',
            contractNumber: raw.contractNumber ?? '',
            reminderDaysBefore: raw.reminderDaysBefore == null ? '' : String(raw.reminderDaysBefore),
            notes: raw.notes ?? '',
            expensePublicIds: raw.recurringExpensePublicIds ?? [],
            incomePublicIds: raw.recurringIncomePublicIds ?? [],
            family: raw.family === true
        }),
        { create: true }
    );
    if (!built.ok) fail('Données invalides.');
    return {
        ...built.payload,
        recurringExpensePublicIds: raw.recurringExpensePublicIds ?? null,
        recurringIncomePublicIds: raw.recurringIncomePublicIds ?? null
    };
}

function applyLinks(contract: DemoContract, ids: string[] | null) {
    if (ids === null) return;
    const db = demoDb();
    for (const id of ids) {
        if (!db.recurringExpenses.some((e) => e.publicId === id)) fail('Charge récurrente introuvable.');
        if (db.contracts.some((c) => c.publicId !== contract.publicId && c.expensePublicIds.includes(id))) {
            fail('Cette charge est déjà liée à un autre contrat.');
        }
    }
    contract.expensePublicIds = [...new Set(ids)];
}

function applyIncomeLinks(contract: DemoContract, ids: string[] | null | undefined) {
    if (ids == null) return;
    const db = demoDb();
    for (const id of ids) {
        if (!db.recurringIncomes.some((i) => i.publicId === id)) fail('Revenu récurrent introuvable.');
        if (db.contracts.some((c) => c.publicId !== contract.publicId && c.incomePublicIds.includes(id))) {
            fail('Ce revenu est déjà lié à un autre contrat.');
        }
    }
    contract.incomePublicIds = [...new Set(ids)];
}

function assign(contract: DemoContract, p: ContractPayload) {
    Object.assign(contract, {
        name: p.name,
        type: p.type,
        startDate: p.startDate,
        endDate: p.endDate,
        renewalAuto: p.renewalAuto,
        renewalMonths: p.renewalMonths,
        noticeValue: p.noticeValue,
        noticeUnit: p.noticeUnit,
        noticeTerm: p.noticeTerm,
        tierPublicId: p.tierPublicId,
        contractNumber: p.contractNumber,
        reminderDaysBefore: p.reminderDaysBefore,
        notes: p.notes
    });
}

function cancel(c: DemoContract, body: ContractCancellationPayload | null) {
    const today = todayYmd();
    const timing = computeTiming(c.status === 'suspendu' ? { ...c, status: 'active' } : c, today);
    if (effectiveStatus(c, today) === 'resilie' || effectiveStatus(c, today) === 'expire') fail('Ce contrat n’est plus actif.');
    if (c.cancellationEffectiveOn) fail('Une résiliation est déjà enregistrée pour ce contrat.');
    const sentOn = body?.sentOn ?? today;
    if (sentOn > today) fail('La date d’envoi de la résiliation ne peut pas être dans le futur.');
    const effective = body?.effectiveOn ?? timing.nextPossibleEnd ?? fail('Indiquez la fin effective de la résiliation.');
    if (effective < sentOn || effective < c.startDate) {
        fail('La fin effective ne peut pas précéder l’envoi de la résiliation ni le début du contrat.');
    }
    c.cancellationSentOn = sentOn;
    c.cancellationEffectiveOn = effective;
    if (body?.endRecurring !== false) {
        for (const expense of demoDb().recurringExpenses) {
            if (!c.expensePublicIds.includes(expense.publicId)) continue;
            if (expense.endDate && expense.endDate <= effective) continue;
            expense.endDate = effective < expense.startDate ? expense.startDate : effective;
            demoDb().expenseDues[expense.publicId] = duesFromExpense(expense, demoDb().expenseDues[expense.publicId]);
        }
    }
    if (body?.endIncomes === true) {
        for (const income of demoDb().recurringIncomes) {
            if (!c.incomePublicIds.includes(income.publicId)) continue;
            if (income.endDate && income.endDate <= effective) continue;
            income.endDate = effective < income.startDate ? income.startDate : effective;
            demoDb().incomeDues[income.publicId] = duesFromIncome(income, demoDb().incomeDues[income.publicId]);
        }
    }
}

function addDays(ymd: string, days: number): string {
    const d = new Date(`${ymd}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

/** Même règle que `ContractSuggestionRules` : charge active, sans contrat, d'un type repris. */
function suggestionOf(e: RecurringExpense, today: string): ContractSuggestion | null {
    const db = demoDb();
    const type = String(e.expenseType);
    if (!(CONTRACT_SUGGESTION_EXPENSE_TYPES as readonly string[]).includes(type)) return null;
    if (!e.isActive || (e.endDate && e.endDate < today)) return null;
    if (db.contracts.some((c) => c.expensePublicIds.includes(e.publicId))) return null;
    const renewal = e.insurance?.renewalDate ?? null;
    const endDate = renewal && renewal > e.startDate ? addDays(renewal, -1) : null;
    return {
        recurringExpensePublicId: e.publicId,
        name: e.name,
        type: type as ContractType,
        startDate: e.startDate,
        endDate,
        renewalAuto: endDate !== null,
        contractNumber: e.insurance?.policyNumber?.trim() || null,
        tierPublicId: e.tierPublicId ?? null,
        tierName: e.tierPublicId ? (db.tiers.find((t) => t.publicId === e.tierPublicId)?.name ?? null) : null,
        isFamily: e.isFamily === true,
        amount: e.plannedAmount,
        currency: e.currency,
        frequency: String(e.frequency)
    };
}

function suggestions(today = todayYmd()): ContractSuggestion[] {
    return demoDb()
        .recurringExpenses.map((e) => suggestionOf(e, today))
        .filter((s): s is ContractSuggestion => s !== null)
        .sort((a, b) => a.name.localeCompare(b.name));
}

function createFromExpenses(body: unknown): Contract[] {
    const db = demoDb();
    const raw = (body ?? {}) as { recurringExpensePublicIds?: unknown };
    const ids = [...new Set(Array.isArray(raw.recurringExpensePublicIds) ? raw.recurringExpensePublicIds.map(String) : [])];
    if (!ids.length) fail('Aucune charge choisie.');
    const available = new Map(suggestions().map((s) => [s.recurringExpensePublicId, s]));
    const picked = ids.map((id) => available.get(id) ?? fail('Cette charge n’est plus proposée pour un contrat.'));
    const createdAt = new Date().toISOString();
    const created = picked.map((s) =>
        base({
            publicId: createPublicId(),
            name: s.name,
            type: s.type,
            startDate: s.startDate,
            endDate: s.endDate,
            renewalAuto: s.renewalAuto,
            renewalMonths: s.renewalAuto ? 12 : null,
            contractNumber: s.contractNumber,
            tierPublicId: s.tierPublicId,
            isFamily: s.isFamily && !!db.family,
            expensePublicIds: [s.recurringExpensePublicId],
            createdAt
        })
    );
    db.contracts.push(...created);
    return created.map((c) => respond(c));
}

export function routeContracts(method: string, path: string, body: unknown): Result | null {
    if (!path.startsWith('/api/contracts')) return null;
    const db = demoDb();
    const parts = path.split('/').filter(Boolean).slice(2).map(decodeURIComponent);
    const [id, action] = parts;

    if (!id && method === 'GET') return ok({ items: db.contracts.map((c) => respond(c)) });
    if (!id && method === 'POST') {
        const payload = validated(body);
        const created = base({
            publicId: createPublicId(),
            name: payload.name,
            type: payload.type,
            startDate: payload.startDate,
            isFamily: payload.family === true && !!db.family,
            createdAt: new Date().toISOString()
        });
        assign(created, payload);
        applyLinks(created, payload.recurringExpensePublicIds);
        applyIncomeLinks(created, payload.recurringIncomePublicIds);
        db.contracts.push(created);
        return ok(respond(created));
    }
    if (!id) return null;
    if (id === 'suggestions' && !action && method === 'GET') return ok({ items: suggestions() });
    if (id === 'from-expenses' && !action && method === 'POST') return ok({ items: createFromExpenses(body) });

    const contract = find(id);
    const now = new Date().toISOString();
    if (!action) {
        if (method === 'GET') return ok(respond(contract));
        if (method === 'PUT') {
            const payload = validated(body);
            applyLinks(contract, payload.recurringExpensePublicIds);
            applyIncomeLinks(contract, payload.recurringIncomePublicIds);
            assign(contract, payload);
            contract.updatedAt = now;
            return ok(respond(contract));
        }
        if (method === 'DELETE') {
            db.contracts = db.contracts.filter((c) => c.publicId !== id);
            return { status: 204, body: undefined };
        }
        return null;
    }

    if (action === 'cancellation' && method === 'POST') cancel(contract, body as ContractCancellationPayload | null);
    else if (action === 'cancellation' && method === 'DELETE') {
        if (!contract.cancellationEffectiveOn) fail('Aucune résiliation n’est enregistrée pour ce contrat.');
        if (contract.cancellationEffectiveOn < todayYmd()) fail('La résiliation a déjà pris effet.');
        contract.cancellationSentOn = null;
        contract.cancellationEffectiveOn = null;
    } else if (action === 'suspend' && method === 'POST') {
        if (effectiveStatus(contract, todayYmd()) !== 'active') fail('Seul un contrat actif peut être suspendu.');
        contract.status = 'suspendu';
    } else if (action === 'resume' && method === 'POST') {
        if (contract.status !== 'suspendu') fail('Ce contrat n’est pas suspendu.');
        contract.status = 'active';
    } else if (action === 'personal' && method === 'POST') {
        if (!contract.isFamily) fail('Ce contrat n’est pas un contrat du foyer.');
        contract.isFamily = false;
        contract.expensePublicIds = [];
        contract.incomePublicIds = [];
    } else return null;

    contract.updatedAt = now;
    return ok(respond(contract));
}
