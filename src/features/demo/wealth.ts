import type {
    RealEstateCharge,
    RealEstateDocument,
    RealEstateMaintenance,
    RealEstateRental,
    RealEstateUnit
} from '@/features/real-estate/types';
import type { Instrument, InvestmentOperation, Position, PositionsResult } from '@/features/investments/types';
import type { Liability } from '@/features/liabilities/types';
import type { PersonalLoan } from '@/features/personal-loans/types';
import type { SharedDebt } from '@/features/shared-debts/types';
import { AppError } from '@/utils/errors/app-error';
import { createPublicId, currencyOr, demoDb, localYmd, pageOf } from '@/features/demo/db';
import { demoConvertedTotals } from '@/features/demo/exchange-rates';
import { DEMO_USER_PUBLIC_ID } from '@/features/demo/user';
import { recordDemoDebtSignal } from '@/features/demo/exchanges';
import { todayYmd } from '@/features/demo/recurring';
import { duesOf } from '@/features/demo/recurring-links';

function round(value: number): number {
    return Math.round(value * 100) / 100;
}

function stamp() {
    return new Date().toISOString();
}

export function seedWealth(): {
    liabilities: Liability[];
    personalLoans: PersonalLoan[];
    sharedDebts: SharedDebt[];
    instruments: Instrument[];
    operations: InvestmentOperation[];
    realEstateUnits: Record<string, RealEstateUnit[]>;
    realEstateCharges: Record<string, RealEstateCharge[]>;
    realEstateMaintenance: Record<string, RealEstateMaintenance[]>;
    realEstateDocuments: Record<string, RealEstateDocument[]>;
    realEstateRentals: Record<string, RealEstateRental[]>;
} {
    const createdAt = '2026-11-14T09:00:00.000Z';
    const nesn: Instrument = {
        publicId: 'INSNESN',
        symbol: 'NESN',
        name: 'Nestlé',
        type: 'action',
        currency: 'CHF',
        isin: 'CH0038863350',
        lastPrice: 92,
        lastPriceDate: '2026-11-13',
        createdAt,
        updatedAt: null
    };
    const chspi: Instrument = {
        publicId: 'INSCHSP',
        symbol: 'CHSPI',
        name: 'iShares Core SPI',
        type: 'etf',
        currency: 'CHF',
        isin: 'CH0237935652',
        lastPrice: 140,
        lastPriceDate: '2026-11-13',
        createdAt,
        updatedAt: null
    };
    return {
        liabilities: [
            {
                publicId: 'LIAHYPO',
                name: 'Hypothèque Lausanne',
                type: 'hypotheque',
                lenderTierPublicId: 'TIERUBS',
                lenderTierName: 'UBS',
                assetPublicId: 'ASTFLAT',
                initialAmount: 800000,
                remainingAmount: 640000,
                repaidAmount: 160000,
                percentRepaid: 20,
                currency: 'CHF',
                interestRate: 1.45,
                startDate: '2018-04-01',
                plannedEndDate: '2043-04-01',
                status: 'active',
                createdAt,
                updatedAt: null,
                residualValue: null,
                recurringExpensePublicId: null,
                recurringExpenseName: null,
                amortizationPerDue: null
            },
            {
                publicId: 'LIALEAS',
                name: 'Leasing Golf',
                type: 'leasing',
                lenderTierPublicId: 'TIERUBS',
                lenderTierName: 'UBS',
                assetPublicId: 'ASTCAR1',
                initialAmount: 18000,
                remainingAmount: 6400,
                repaidAmount: 11600,
                percentRepaid: 64.44,
                currency: 'CHF',
                interestRate: 2.9,
                startDate: '2023-06-01',
                plannedEndDate: '2028-06-01',
                status: 'active',
                createdAt,
                updatedAt: null,
                residualValue: 4500,
                recurringExpensePublicId: null,
                recurringExpenseName: null,
                amortizationPerDue: null
            }
        ],
        personalLoans: [
            {
                publicId: 'LOANMAR',
                direction: 'pret',
                counterpartTierPublicId: 'TIERMAR',
                counterpartName: 'Marie Dubois',
                label: 'Avance vacances',
                initialAmount: 500,
                remainingAmount: 200,
                repaidAmount: 300,
                percentRepaid: 60,
                currency: 'CHF',
                startDate: '2026-07-01',
                plannedEndDate: '2026-12-31',
                status: 'active',
                isOverdue: false,
                notes: null,
                createdAt,
                updatedAt: null
            }
        ],
        sharedDebts: [
            {
                publicId: 'SHDMARC',
                role: 'creditor',
                counterpart: {
                    publicId: 'FRDMARC',
                    username: 'marc',
                    firstName: 'Marc',
                    name: 'Engel',
                    profilePicture: '/avatar/user-1'
                },
                label: 'Restaurant',
                amount: 45,
                repaidAmount: 0,
                remainingAmount: 45,
                currency: 'CHF',
                status: 'aRembourser',
                dueDate: '2026-11-30',
                settledAt: null,
                transactionPublicId: null,
                createdAt: '2026-11-10T20:30:00.000Z',
                updatedAt: null,
                // roadmap Échanges, phase 1 : Marc dit avoir remboursé une partie, le ticket est joint
                declaredRepayment: { amount: 20, date: '2026-11-13', declaredAt: '2026-11-14T08:00:00.000Z' },
                canRemind: true,
                nextReminderAt: null,
                // justificatif absent du dossier de démo : servi par la dette seulement
                attachment: { filePublicId: 'FILEDEBT', name: 'ticket-restaurant.pdf', mimeType: 'application/pdf', sizeBytes: 1200 }
            }
        ],
        instruments: [nesn, chspi],
        operations: [
            {
                publicId: 'OPNESN1',
                accountPublicId: 'ACCINV1',
                instrument: nesn,
                type: 'achat',
                operationDate: '2025-03-12',
                quantity: 20,
                unitPrice: 80,
                totalAmount: 1600,
                currency: 'CHF',
                transactionPublicId: null,
                notes: null,
                createdAt,
                updatedAt: null
            },
            {
                publicId: 'OPCHSP1',
                accountPublicId: 'ACCINV1',
                instrument: chspi,
                type: 'achat',
                operationDate: '2025-06-02',
                quantity: 15,
                unitPrice: 130,
                totalAmount: 1950,
                currency: 'CHF',
                transactionPublicId: null,
                notes: null,
                createdAt,
                updatedAt: null
            }
        ],
        realEstateUnits: {
            ASTFLAT: [
                {
                    publicId: 'UNIT001',
                    name: 'Appartement',
                    unitType: 'appartement',
                    surfaceM2: 78,
                    rooms: 3.5,
                    floor: 3,
                    isRentable: false,
                    isOccupied: false,
                    notes: null,
                    createdAt,
                    updatedAt: null
                }
            ]
        },
        realEstateCharges: {
            ASTFLAT: [
                {
                    publicId: 'CHG0PPE',
                    name: 'Charges PPE',
                    chargeType: 'ppe',
                    amount: 280,
                    periodicity: 'mensuel',
                    startDate: '2024-01-01',
                    endDate: null,
                    unitPublicId: 'UNIT001',
                    tierPublicId: 'TIERREG',
                    tierName: 'Régie du Lac',
                    transactionPublicId: null,
                    currency: 'CHF',
                    monthlyEquivalent: 280,
                    isCurrent: true,
                    createdAt,
                    updatedAt: null
                }
            ]
        },
        realEstateMaintenance: {
            ASTFLAT: [
                {
                    publicId: 'MNTPEIN',
                    maintenanceDate: '2025-09-14',
                    maintenanceType: 'peinture',
                    description: 'Séjour',
                    cost: 2400,
                    currency: 'CHF',
                    nextMaintenanceDate: null,
                    unitPublicId: 'UNIT001',
                    providerTierPublicId: null,
                    providerTierName: null,
                    transactionPublicId: null,
                    createdAt,
                    updatedAt: null
                }
            ]
        },
        realEstateDocuments: {},
        realEstateRentals: {}
    };
}

/**
 * Passif de la démo. Relié à sa mensualité, son restant se calcule comme dans l'API : le restant enregistré, moins les
 * échéances payées depuis le jour de sa saisie (date de paiement, pas date prévue).
 */
export type DemoLiability = Liability & { storedRemaining?: number; repaymentFromDate?: string };

/** Capital remboursé par les échéances payées : toute l'échéance, ou la seule part d'amortissement saisie. */
function repaidByDues(item: DemoLiability): number {
    const from = item.repaymentFromDate;
    return (duesOf(demoDb(), 'expense')[item.recurringExpensePublicId ?? ''] ?? [])
        .filter((due) => due.status === 'payee' && (!from || (due.paymentDate ?? due.scheduledAt) >= from))
        .reduce((sum, due) => {
            const amount = due.actualAmount ?? 0;
            return sum + Math.min(amount, item.amortizationPerDue ?? amount);
        }, 0);
}

/** Restant saisi : c'est lui qui s'affiche, les échéances déjà payées aujourd'hui n'y touchent pas. */
function setRemaining(item: DemoLiability, remaining: number): void {
    item.repaymentFromDate = todayYmd();
    item.remainingAmount = round(remaining);
    item.storedRemaining = round(remaining + repaidByDues(item));
}

/** La charge liée n'existe plus : le restant affiché reste acquis. */
export function detachExpense(recurringExpensePublicId: string): void {
    for (const item of demoDb().liabilities) {
        if (item.recurringExpensePublicId !== recurringExpensePublicId) continue;
        refreshLiability(item);
        item.recurringExpensePublicId = null;
        setRemaining(item, item.remainingAmount);
    }
}

export function refreshLiability(item: DemoLiability): Liability {
    if (item.recurringExpensePublicId) {
        item.storedRemaining ??= item.remainingAmount;
        item.remainingAmount = round(Math.max(0, item.storedRemaining - repaidByDues(item)));
    }
    const expense = demoDb().recurringExpenses.find((row) => row.publicId === item.recurringExpensePublicId);
    item.recurringExpenseName = expense?.name ?? null;
    item.repaidAmount = round(item.initialAmount - item.remainingAmount);
    item.percentRepaid = item.initialAmount > 0 ? round((item.repaidAmount / item.initialAmount) * 100) : 0;
    if (item.status !== 'annule') item.status = item.remainingAmount <= 0 ? 'rembourse' : 'active';
    item.lenderTierName = tierName(item.lenderTierPublicId);
    return item;
}

export function refreshLoan(item: PersonalLoan): PersonalLoan {
    item.repaidAmount = round(item.initialAmount - item.remainingAmount);
    item.percentRepaid = item.initialAmount > 0 ? round((item.repaidAmount / item.initialAmount) * 100) : 0;
    if (item.status !== 'annule') item.status = item.remainingAmount <= 0 ? 'rembourse' : 'active';
    const today = new Date().toISOString().slice(0, 10);
    item.isOverdue = item.status === 'active' && !!item.plannedEndDate && item.plannedEndDate < today;
    const tier = item.counterpartTierPublicId ? demoDb().tiers.find((row) => row.publicId === item.counterpartTierPublicId) : null;
    item.counterpartName = tier?.name ?? item.counterpartName;
    return item;
}

export function refreshShared(item: SharedDebt): SharedDebt {
    item.remainingAmount = round(Math.max(0, item.amount - item.repaidAmount));
    if (item.status !== 'canceled') {
        if (item.remainingAmount <= 0) item.status = 'remboursee';
        else if (item.repaidAmount > 0) item.status = 'partiellementRemboursee';
        else item.status = 'aRembourser';
    }
    return item;
}

/** Quantités et prix unitaires : huit décimales, comme l'API. */
function round8(value: number): number {
    return Math.round(value * 1e8) / 1e8;
}

/**
 * Rejoue les opérations d'un compte, par date puis dans l'ordre de saisie (la dernière saisie est en tête de liste).
 * Vendre plus que détenu est refusé, à la date où cela arrive.
 */
function replay(operations: readonly InvestmentOperation[]): Map<string, { quantity: number; cost: number }> {
    const totals = new Map<string, { quantity: number; cost: number }>();
    const ops = [...operations].reverse().sort((a, b) => a.operationDate.localeCompare(b.operationDate));
    for (const op of ops) {
        const row = totals.get(op.instrument.publicId) ?? { quantity: 0, cost: 0 };
        const quantity = op.quantity ?? 0;
        if (op.type === 'achat' || op.type === 'depot') {
            row.quantity = round8(row.quantity + quantity);
            row.cost += quantity * (op.unitPrice ?? 0);
        } else if (op.type === 'vente' || op.type === 'retrait') {
            if (quantity > row.quantity) {
                const day = op.operationDate.split('-').reverse().join('.');
                throw new AppError(`Quantité insuffisante au ${day} : la position passerait en négatif.`, 400);
            }
            row.cost -= row.quantity > 0 ? (row.cost / row.quantity) * quantity : 0;
            row.quantity = round8(row.quantity - quantity);
            if (!row.quantity) row.cost = 0;
        }
        totals.set(op.instrument.publicId, row);
    }
    return totals;
}

/** Enregistre les opérations si aucune position d'un compte n'y passe en négatif. */
function saveOperations(accountPublicId: string, operations: InvestmentOperation[]): void {
    replay(operations.filter((op) => op.accountPublicId === accountPublicId));
    demoDb().operations = operations;
}

export function positionsFor(accountPublicId: string): PositionsResult {
    const db = demoDb();
    const totals = replay(db.operations.filter((op) => op.accountPublicId === accountPublicId));
    const items: Position[] = [];
    for (const [id, row] of totals) {
        if (row.quantity <= 0) continue;
        const instrument = db.instruments.find((item) => item.publicId === id);
        if (!instrument) continue;
        const averagePrice = round8(row.cost / row.quantity);
        const price = instrument.lastPrice ?? averagePrice;
        const marketValue = round(row.quantity * price);
        const costBasis = round(row.cost);
        items.push({
            instrument,
            quantity: row.quantity,
            averagePrice,
            costBasis,
            marketValue,
            unrealizedGain: round(marketValue - costBasis),
            unrealizedGainPct: costBasis > 0 ? round(((marketValue - costBasis) / costBasis) * 100) : 0,
            hasQuote: instrument.lastPrice != null,
            updatedAt: instrument.updatedAt
        });
    }
    items.sort((a, b) => a.instrument.symbol.localeCompare(b.instrument.symbol));
    // des francs et des dollars ne s'additionnent pas
    const mixedCurrencies = new Set(items.map((item) => item.instrument.currency)).size > 1;
    const total = (field: 'costBasis' | 'marketValue' | 'unrealizedGain') =>
        mixedCurrencies ? null : round(items.reduce((sum, item) => sum + item[field], 0));
    return {
        items,
        totalCount: items.length,
        totalCostBasis: total('costBasis'),
        totalMarketValue: total('marketValue'),
        totalUnrealizedGain: total('unrealizedGain'),
        mixedCurrencies
    };
}

/** Passifs en cours liés à un bien, dans sa devise, et cours des autres devises comprises. */
export function mortgageOf(asset: { publicId: string; currency: string }) {
    const rows = demoDb().liabilities.filter((item) => item.assetPublicId === asset.publicId && item.status === 'active');
    const { sum, converted } = demoConvertedTotals(rows, asset.currency, localYmd(new Date()));
    return { remaining: sum(rows, (item) => item.remainingAmount), converted };
}

export function newId(): string {
    return createPublicId();
}

export function notFound(message: string): never {
    throw new AppError(message, 404);
}

type WealthResult = { status: number; body: unknown } | null;

function match(path: string, pattern: string): Record<string, string> | null {
    const actual = path.split('/').filter(Boolean);
    const expected = pattern.split('/').filter(Boolean);
    if (actual.length !== expected.length) return null;
    const params: Record<string, string> = {};
    for (let i = 0; i < expected.length; i += 1) {
        if (expected[i].startsWith(':')) params[expected[i].slice(1)] = decodeURIComponent(actual[i]);
        else if (expected[i] !== actual[i]) return null;
    }
    return params;
}

function ok(body: unknown): WealthResult {
    return { status: 200, body };
}

function noContent(): WealthResult {
    return { status: 204, body: undefined };
}

function tierName(id: string | null): string | null {
    if (!id) return null;
    return demoDb().tiers.find((item) => item.publicId === id)?.name ?? null;
}

function counterpartOf(userPublicId: string) {
    const person = demoDb().friendsDirectory.find((item) => item.userPublicId === userPublicId);
    const accepted = person?.status === 'accepted';
    const member = (demoDb().family?.members ?? []).some(
        (row) => row.status === 'active' && row.userPublicId === userPublicId && row.userPublicId !== DEMO_USER_PUBLIC_ID
    );
    if (person?.status === 'blocked' || (!accepted && !member)) {
        throw new AppError("Vous ne pouvez partager une dépense qu'avec un ami ou un membre de votre foyer.", 400);
    }
    return {
        publicId: userPublicId,
        username: person?.username ?? null,
        firstName: person?.firstName ?? null,
        name: person?.name ?? null,
        profilePicture: person?.profilePicture ?? null
    };
}

/** Routes patrimoine : dettes, placements. `null` si le chemin n’est pas concerné. */
export function routeWealth(method: string, path: string, query: URLSearchParams, body: unknown): WealthResult {
    const db = demoDb();
    if (path === '/api/liabilities' && method === 'GET') {
        let items = db.liabilities.map((item) => refreshLiability(item));
        const type = query.get('type');
        const status = query.get('status');
        if (type) items = items.filter((item) => item.type === type);
        if (status) items = items.filter((item) => item.status === status);
        return ok({ items, totalCount: items.length });
    }
    if (path === '/api/liabilities' && method === 'POST') return ok(createLiability(body));
    const remaining = match(path, '/api/liabilities/:id/remaining-amount');
    if (remaining && method === 'POST') return ok(setLiabilityRemaining(remaining.id, body));
    const liabilityId = match(path, '/api/liabilities/:id');
    if (liabilityId && method === 'GET') return ok(findLiability(liabilityId.id));
    if (liabilityId && method === 'PUT') return ok(updateLiability(liabilityId.id, body));
    if (liabilityId && method === 'DELETE') {
        findLiability(liabilityId.id);
        db.liabilities = db.liabilities.filter((item) => item.publicId !== liabilityId.id);
        return noContent();
    }

    if (path === '/api/personal-loans' && method === 'GET') {
        let items = db.personalLoans.map((item) => refreshLoan(item));
        const status = query.get('status');
        const direction = query.get('direction');
        if (status) items = items.filter((item) => item.status === status);
        if (direction) items = items.filter((item) => item.direction === direction);
        // Totaux de tous les prêts en cours, quel que soit le filtre, comme l'API.
        const live = db.personalLoans.filter((item) => item.status === 'active');
        const currency = currencyOr(db.settings.defaultCurrency, 'CHF');
        const { sum, converted } = demoConvertedTotals(live, currency, localYmd(new Date()));
        const total = (side: PersonalLoan['direction']) =>
            sum(
                live.filter((item) => item.direction === side),
                (item) => item.remainingAmount
            );
        return ok({
            items,
            totalCount: items.length,
            totalLent: total('pret'),
            totalBorrowed: total('emprunt'),
            currency,
            otherCurrenciesCount: 0,
            converted
        });
    }
    if (path === '/api/personal-loans' && method === 'POST') return ok(createLoan(body));
    const loanId = match(path, '/api/personal-loans/:id');
    if (loanId && method === 'GET') return ok(findLoan(loanId.id));
    if (loanId && method === 'PUT') return ok(updateLoan(loanId.id, body));
    if (loanId && method === 'DELETE') {
        findLoan(loanId.id);
        db.personalLoans = db.personalLoans.filter((item) => item.publicId !== loanId.id);
        return noContent();
    }

    if (path === '/api/shared-debts' && method === 'GET') return ok(listShared(query));
    if (path === '/api/shared-debts' && method === 'POST') return ok(createShared(body));
    const settle = match(path, '/api/shared-debts/:id/settle');
    if (settle && method === 'POST') return ok(settleShared(settle.id, body));
    const cancel = match(path, '/api/shared-debts/:id/cancel');
    if (cancel && method === 'POST') return ok(cancelShared(cancel.id));
    const remind = match(path, '/api/shared-debts/:id/remind');
    if (remind && method === 'POST') return ok(remindShared(remind.id));
    const declare = match(path, '/api/shared-debts/:id/declare-repayment');
    if (declare && method === 'POST') return ok(declareShared(declare.id, body));
    const confirm = match(path, '/api/shared-debts/:id/declared-repayment/confirm');
    if (confirm && method === 'POST') return ok(confirmShared(confirm.id));
    const contest = match(path, '/api/shared-debts/:id/declared-repayment/contest');
    if (contest && method === 'POST') return ok(contestShared(contest.id));
    const proofContent = match(path, '/api/shared-debts/:id/attachment/content');
    if (proofContent && method === 'GET') return ok(sharedAttachmentContent(proofContent.id));
    const proof = match(path, '/api/shared-debts/:id/attachment');
    if (proof && method === 'PUT') return ok(setSharedAttachment(proof.id, body));
    if (proof && method === 'DELETE') {
        const item = findShared(proof.id);
        item.attachment = null;
        return ok(item);
    }
    const sharedId = match(path, '/api/shared-debts/:id');
    if (sharedId && method === 'GET') return ok(findShared(sharedId.id));
    if (sharedId && method === 'PUT') return ok(updateShared(sharedId.id, body));
    if (sharedId && method === 'DELETE') {
        findShared(sharedId.id);
        db.sharedDebts = db.sharedDebts.filter((item) => item.publicId !== sharedId.id);
        return noContent();
    }

    if (path === '/api/instruments' && method === 'GET') {
        const search = query.get('search')?.trim().toLowerCase();
        const type = query.get('type');
        const items = db.instruments.filter((item) => {
            if (type && item.type !== type) return false;
            if (!search) return true;
            return item.symbol.toLowerCase().includes(search) || item.name.toLowerCase().includes(search);
        });
        return ok(pageOf(items, query, 50));
    }
    if (path === '/api/instruments' && method === 'POST') return ok(createInstrument(body));
    const price = match(path, '/api/instruments/:id/price');
    if (price && method === 'POST') return ok(setInstrumentPrice(price.id, body));
    const instrumentId = match(path, '/api/instruments/:id');
    if (instrumentId && method === 'GET') return ok(findInstrument(instrumentId.id));
    if (instrumentId && method === 'PUT') return ok(updateInstrument(instrumentId.id, body));
    if (instrumentId && method === 'DELETE') {
        findInstrument(instrumentId.id);
        db.instruments = db.instruments.filter((item) => item.publicId !== instrumentId.id);
        return noContent();
    }

    const positions = match(path, '/api/accounts/:id/positions');
    if (positions && method === 'GET') return ok(positionsFor(positions.id));
    const operations = match(path, '/api/accounts/:id/operations');
    if (operations && method === 'GET') return ok(pageOf(listOperations(operations.id, query), query));
    if (operations && method === 'POST') return ok(createOperation(operations.id, body));
    const operation = match(path, '/api/accounts/:id/operations/:operationId');
    if (operation && method === 'GET') return ok(findOperation(operation.id, operation.operationId));
    if (operation && method === 'PUT') return ok(updateOperation(operation.id, operation.operationId, body));
    if (operation && method === 'DELETE') {
        saveOperations(
            operation.id,
            db.operations.filter((item) => item.publicId !== operation.operationId)
        );
        return noContent();
    }

    return null;
}

function findLiability(id: string) {
    const item = demoDb().liabilities.find((row) => row.publicId === id);
    if (!item) notFound('Passif introuvable.');
    return refreshLiability(item);
}

function asRecord(body: unknown): Record<string, unknown> {
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

/** Charge qui rembourse le passif : dans sa devise, et liée à lui seul. */
function linkedExpense(id: unknown, currency: string, liabilityId?: string): string | null {
    if (!id) return null;
    const expense = demoDb().recurringExpenses.find((row) => row.publicId === id);
    if (!expense) notFound('Charge récurrente introuvable.');
    if (expense.currency !== currency) {
        throw new AppError(`Cette charge est payée en ${expense.currency} : elle ne peut pas rembourser un passif en ${currency}.`, 400);
    }
    if (demoDb().liabilities.some((row) => row.recurringExpensePublicId === id && row.publicId !== liabilityId)) {
        throw new AppError('Cette charge récurrente est déjà liée à un autre passif.', 400);
    }
    return expense.publicId;
}

function createLiability(body: unknown) {
    const raw = asRecord(body);
    const initial = Number(raw.initialAmount) || 0;
    const remaining = raw.remainingAmount == null ? initial : Number(raw.remainingAmount);
    const currency = (raw.currency as Liability['currency']) ?? 'CHF';
    const created: DemoLiability = {
        publicId: newId(),
        name: String(raw.name ?? ''),
        type: (raw.type as Liability['type']) ?? 'other',
        lenderTierPublicId: (raw.lenderTierPublicId as string | null) ?? null,
        lenderTierName: null,
        assetPublicId: (raw.assetPublicId as string | null) ?? null,
        initialAmount: initial,
        remainingAmount: remaining,
        repaidAmount: 0,
        percentRepaid: 0,
        currency,
        interestRate: (raw.interestRate as number | null) ?? null,
        startDate: (raw.startDate as string | null) ?? null,
        plannedEndDate: (raw.plannedEndDate as string | null) ?? null,
        status: 'active',
        createdAt: stamp(),
        updatedAt: null,
        residualValue: (raw.residualValue as number | null) ?? null,
        recurringExpensePublicId: linkedExpense(raw.recurringExpensePublicId, currency),
        recurringExpenseName: null,
        amortizationPerDue: (raw.amortizationPerDue as number | null) ?? null,
        isFamily: raw.family === true
    };
    setRemaining(created, remaining);
    demoDb().liabilities.unshift(created);
    return refreshLiability(created);
}

function updateLiability(id: string, body: unknown) {
    const item: DemoLiability = findLiability(id);
    const raw = asRecord(body);
    const expenseId = linkedExpense(raw.recurringExpensePublicId, item.currency, id);
    const remaining = Number(raw.remainingAmount ?? item.remainingAmount);
    // le restant reçu est celui affiché : inchangé, sa saisie et sa date restent en place
    const entered = remaining !== item.remainingAmount || expenseId !== item.recurringExpensePublicId;
    item.name = String(raw.name ?? item.name);
    item.type = (raw.type as Liability['type']) ?? item.type;
    item.initialAmount = Number(raw.initialAmount ?? item.initialAmount);
    item.interestRate = (raw.interestRate as number | null) ?? null;
    item.startDate = (raw.startDate as string | null) ?? null;
    item.plannedEndDate = (raw.plannedEndDate as string | null) ?? null;
    item.lenderTierPublicId = (raw.lenderTierPublicId as string | null) ?? null;
    item.assetPublicId = (raw.assetPublicId as string | null) ?? null;
    item.residualValue = (raw.residualValue as number | null) ?? null;
    item.recurringExpensePublicId = expenseId;
    item.amortizationPerDue = (raw.amortizationPerDue as number | null) ?? null;
    if (entered) setRemaining(item, remaining);
    item.status = raw.status === 'annule' ? 'annule' : 'active';
    item.updatedAt = stamp();
    return refreshLiability(item);
}

function setLiabilityRemaining(id: string, body: unknown) {
    const item = findLiability(id);
    setRemaining(item, Number(asRecord(body).remainingAmount) || 0);
    item.updatedAt = stamp();
    return refreshLiability(item);
}

function findLoan(id: string) {
    const item = demoDb().personalLoans.find((row) => row.publicId === id);
    if (!item) notFound('Prêt introuvable.');
    return refreshLoan(item);
}

function createLoan(body: unknown) {
    const raw = asRecord(body);
    const initial = Number(raw.initialAmount) || 0;
    const created: PersonalLoan = refreshLoan({
        publicId: newId(),
        direction: (raw.direction as PersonalLoan['direction']) ?? 'pret',
        counterpartTierPublicId: String(raw.counterpartTierPublicId ?? ''),
        counterpartName: tierName(String(raw.counterpartTierPublicId ?? '')),
        label: (raw.label as string | null) ?? null,
        initialAmount: initial,
        remainingAmount: raw.remainingAmount == null ? initial : Number(raw.remainingAmount),
        repaidAmount: 0,
        percentRepaid: 0,
        currency: (raw.currency as PersonalLoan['currency']) ?? 'CHF',
        startDate: (raw.startDate as string | null) ?? null,
        plannedEndDate: (raw.plannedEndDate as string | null) ?? null,
        status: 'active',
        isOverdue: false,
        notes: (raw.notes as string | null) ?? null,
        createdAt: stamp(),
        updatedAt: null
    });
    demoDb().personalLoans.unshift(created);
    return created;
}

function updateLoan(id: string, body: unknown) {
    const item = findLoan(id);
    const raw = asRecord(body);
    item.direction = (raw.direction as PersonalLoan['direction']) ?? item.direction;
    item.counterpartTierPublicId = String(raw.counterpartTierPublicId ?? item.counterpartTierPublicId);
    item.label = (raw.label as string | null) ?? null;
    item.initialAmount = Number(raw.initialAmount ?? item.initialAmount);
    item.remainingAmount = Number(raw.remainingAmount ?? item.remainingAmount);
    item.startDate = (raw.startDate as string | null) ?? null;
    item.plannedEndDate = (raw.plannedEndDate as string | null) ?? null;
    item.currency = (raw.currency as PersonalLoan['currency']) ?? item.currency;
    item.notes = (raw.notes as string | null) || null;
    item.status = raw.status === 'annule' ? 'annule' : 'active';
    item.updatedAt = stamp();
    return refreshLoan(item);
}

function listShared(query: URLSearchParams) {
    const db = demoDb();
    let items = db.sharedDebts.map((item) => refreshShared(item));
    // Totaux de toutes les dettes ouvertes, quel que soit le filtre, comme l'API.
    const open = items.filter((item) => item.status === 'aRembourser' || item.status === 'partiellementRemboursee');
    const currency = currencyOr(db.settings.defaultCurrency, 'CHF');
    const { sum, converted } = demoConvertedTotals(open, currency, localYmd(new Date()));
    const total = (side: SharedDebt['role']) =>
        sum(
            open.filter((item) => item.role === side),
            (item) => item.remainingAmount
        );
    const role = query.get('role');
    const status = query.get('status');
    if (role) items = items.filter((item) => item.role === role);
    if (status) items = items.filter((item) => item.status === status);
    return {
        items,
        totalCount: items.length,
        totalOwedToMe: total('creditor'),
        totalIOwe: total('debtor'),
        currency,
        otherCurrenciesCount: 0,
        converted
    };
}

function findShared(id: string) {
    const item = demoDb().sharedDebts.find((row) => row.publicId === id);
    if (!item) notFound('Dette introuvable.');
    return refreshShared(item);
}

function createShared(body: unknown) {
    const raw = asRecord(body);
    const amount = Number(raw.amount) || 0;
    const created: SharedDebt = refreshShared({
        publicId: newId(),
        role: 'creditor',
        counterpart: counterpartOf(String(raw.debtorUserPublicId ?? '')),
        label: String(raw.label ?? 'Dette'),
        amount,
        repaidAmount: 0,
        remainingAmount: amount,
        currency: (raw.currency as SharedDebt['currency']) ?? 'CHF',
        status: 'aRembourser',
        dueDate: (raw.dueDate as string | null) ?? null,
        settledAt: null,
        transactionPublicId: (raw.transactionPublicId as string | null) ?? null,
        createdAt: stamp(),
        updatedAt: null,
        declaredRepayment: null,
        canRemind: true,
        nextReminderAt: null,
        attachment: null
    });
    demoDb().sharedDebts.unshift(created);
    return created;
}

function updateShared(id: string, body: unknown) {
    const item = findShared(id);
    const raw = asRecord(body);
    item.label = String(raw.label ?? item.label);
    item.amount = Number(raw.amount ?? item.amount);
    item.dueDate = (raw.dueDate as string | null) ?? null;
    item.updatedAt = stamp();
    return refreshShared(item);
}

function settleShared(id: string, body: unknown) {
    const item = findShared(id);
    const amount = Number(asRecord(body).amount ?? item.remainingAmount);
    item.repaidAmount = round(item.repaidAmount + amount);
    item.declaredRepayment = null;
    item.updatedAt = stamp();
    const next = refreshShared(item);
    if (next.status === 'remboursee') next.settledAt = stamp();
    return next;
}

function isOpenShared(item: SharedDebt) {
    return item.status === 'aRembourser' || item.status === 'partiellementRemboursee';
}

/** Rappel simulé : un par 7 jours, comme l’API. */
function remindShared(id: string) {
    const item = findShared(id);
    if (!isOpenShared(item) || !item.canRemind) throw new AppError('Un rappel a déjà été envoyé.', 400);
    const next = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
    item.canRemind = false;
    item.nextReminderAt = next;
    recordDemoDebtSignal('debtReminder', item, item.remainingAmount);
    return item;
}

function declareShared(id: string, body: unknown) {
    const item = findShared(id);
    const raw = asRecord(body);
    const amount = round(Number(raw.amount) || 0);
    if (item.role !== 'debtor') throw new AppError('Seul le débiteur peut déclarer un remboursement.', 400);
    if (item.declaredRepayment) throw new AppError('Un remboursement déclaré attend déjà la réponse de votre contact.', 400);
    if (amount <= 0 || amount > item.remainingAmount) throw new AppError('Le montant déclaré dépasse le restant dû.', 400);
    item.declaredRepayment = { amount, date: String(raw.date ?? stamp().slice(0, 10)), declaredAt: stamp() };
    recordDemoDebtSignal('repaymentDeclared', item, amount);
    return item;
}

function confirmShared(id: string) {
    const item = findShared(id);
    const declared = item.declaredRepayment;
    if (!declared) throw new AppError('Aucun remboursement déclaré n’attend votre confirmation.', 400);
    return settleShared(id, { amount: declared.amount, date: declared.date });
}

function contestShared(id: string) {
    const item = findShared(id);
    if (!item.declaredRepayment) throw new AppError('Aucun remboursement déclaré n’attend votre réponse.', 400);
    recordDemoDebtSignal('repaymentContested', item, item.declaredRepayment.amount);
    item.declaredRepayment = null;
    return item;
}

function setSharedAttachment(id: string, body: unknown) {
    const item = findShared(id);
    const filePublicId = String(asRecord(body).filePublicId ?? '');
    const file = demoDb().files.find((row) => row.publicId === filePublicId);
    if (!file) notFound('Fichier introuvable.');
    item.attachment = { filePublicId, name: file.nameOriginal, mimeType: file.mimeType ?? null, sizeBytes: file.sizeBytes ?? null };
    return item;
}

function sharedAttachmentContent(id: string): Blob {
    const item = findShared(id);
    if (!item.attachment) notFound('Justificatif introuvable.');
    const uploaded = demoDb().fileBlobs[item.attachment.filePublicId];
    return uploaded ?? new Blob(['%PDF-1.4\n% Spendup démo\n%%EOF\n'], { type: 'application/pdf' });
}

function cancelShared(id: string) {
    const item = findShared(id);
    item.status = 'canceled';
    item.settledAt = stamp();
    item.updatedAt = item.settledAt;
    return item;
}

function findInstrument(id: string) {
    const item = demoDb().instruments.find((row) => row.publicId === id);
    if (!item) notFound('Instrument introuvable.');
    return item;
}

function createInstrument(body: unknown) {
    const raw = asRecord(body);
    const created: Instrument = {
        publicId: newId(),
        symbol: String(raw.symbol ?? '').toUpperCase(),
        name: String(raw.name ?? ''),
        type: (raw.type as Instrument['type']) ?? 'other',
        currency: (raw.currency as Instrument['currency']) ?? 'CHF',
        isin: (raw.isin as string | null) ?? null,
        lastPrice: raw.lastPrice == null ? null : Number(raw.lastPrice),
        lastPriceDate: (raw.lastPriceDate as string | null) ?? null,
        createdAt: stamp(),
        updatedAt: null
    };
    demoDb().instruments.unshift(created);
    return created;
}

function updateInstrument(id: string, body: unknown) {
    const item = findInstrument(id);
    const raw = asRecord(body);
    item.name = String(raw.name ?? item.name);
    item.isin = (raw.isin as string | null) ?? null;
    item.updatedAt = stamp();
    return item;
}

function setInstrumentPrice(id: string, body: unknown) {
    const item = findInstrument(id);
    const raw = asRecord(body);
    item.lastPrice = Number(raw.price) || 0;
    item.lastPriceDate = (raw.date as string | null) ?? new Date().toISOString().slice(0, 10);
    item.updatedAt = stamp();
    return item;
}

function listOperations(accountId: string, query: URLSearchParams) {
    const instrument = query.get('instrumentPublicId');
    const type = query.get('type');
    const from = query.get('from');
    const to = query.get('to');
    return demoDb()
        .operations.filter((item) => item.accountPublicId === accountId)
        .filter((item) => !instrument || item.instrument.publicId === instrument)
        .filter((item) => !type || item.type === type)
        .filter((item) => !from || item.operationDate >= from)
        .filter((item) => !to || item.operationDate <= to)
        .sort((a, b) => b.operationDate.localeCompare(a.operationDate))
        .map((item) => ({ ...item, instrument: findInstrument(item.instrument.publicId) }));
}

function findOperation(accountId: string, operationId: string) {
    const item = demoDb().operations.find((row) => row.accountPublicId === accountId && row.publicId === operationId);
    if (!item) notFound('Opération introuvable.');
    item.instrument = findInstrument(item.instrument.publicId);
    return item;
}

/** Champs saisis d'une opération ; sans total saisi, quantité × prix. */
function operationFields(body: unknown) {
    const raw = asRecord(body);
    const instrument = findInstrument(String(raw.instrumentPublicId ?? ''));
    const quantity = raw.quantity == null ? null : Number(raw.quantity);
    const unitPrice = raw.unitPrice == null ? null : Number(raw.unitPrice);
    return {
        instrument,
        type: (raw.type as InvestmentOperation['type']) ?? 'achat',
        operationDate: String(raw.operationDate ?? todayYmd()),
        quantity,
        unitPrice,
        totalAmount: raw.totalAmount == null ? round((quantity ?? 0) * (unitPrice ?? 0)) : Number(raw.totalAmount),
        currency: instrument.currency,
        transactionPublicId: (raw.transactionPublicId as string | null) ?? null,
        notes: (raw.notes as string | null) || null
    };
}

function createOperation(accountId: string, body: unknown) {
    const created: InvestmentOperation = {
        publicId: newId(),
        accountPublicId: accountId,
        ...operationFields(body),
        createdAt: stamp(),
        updatedAt: null
    };
    saveOperations(accountId, [created, ...demoDb().operations]);
    return created;
}

function updateOperation(accountId: string, operationId: string, body: unknown) {
    const current = findOperation(accountId, operationId);
    const updated: InvestmentOperation = { ...current, ...operationFields(body), updatedAt: stamp() };
    saveOperations(
        accountId,
        demoDb().operations.map((row) => (row === current ? updated : row))
    );
    return updated;
}
