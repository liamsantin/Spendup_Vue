import type { BenchRoute } from '../index';
import type {
    CalendarBudgetSplit,
    CalendarBudgetTransaction,
    CalendarEventBudget,
    CalendarEventSavingsGoal
} from '@/features/calendar/types';
import { AppError } from '@/utils/errors/app-error';

/** Banc visuel — réponses simulées des appels verrouillés par la démo (zone « accueil-social »). Données fixes. */

/** Événement de la démo qui porte un budget : « Week-end au Tessin » (du 20 au 22 décembre). */
const TRIP_EVENT_ID = 'DEMOEVTTESS';

/** Les autres événements n'ont pas de budget : l'API répond 404 (le formulaire d'ajout s'affiche). */
function tripOnly<T>(id: string, value: T): T {
    if (id !== TRIP_EVENT_ID) throw new AppError('Aucun budget pour cet événement.', 404);
    return value;
}

/** Dépenses déjà rattachées au voyage : un poste en alerte, un poste dépassé, une dépense hors poste. */
const TRIP_TRANSACTIONS: CalendarBudgetTransaction[] = [
    {
        publicId: 'BENCHTXTRAIN',
        label: 'CFF — Lausanne ⇄ Lugano',
        operationDate: '2026-12-05',
        amount: -96,
        currency: 'CHF',
        transactionType: 'expense',
        linePublicId: 'BENCHLNTRANS'
    },
    {
        publicId: 'BENCHTXHOTEL',
        label: 'Hôtel Lago — acompte',
        operationDate: '2026-12-08',
        amount: -420,
        currency: 'CHF',
        transactionType: 'expense',
        linePublicId: 'BENCHLNLOGE'
    },
    {
        publicId: 'BENCHTXGUIDE',
        label: 'Librairie Payot — guide du Tessin',
        operationDate: '2026-12-10',
        amount: -24.9,
        currency: 'CHF',
        transactionType: 'expense',
        linePublicId: null
    }
];

const TRIP_BUDGET: CalendarEventBudget = {
    eventType: 'vacances',
    plannedBudget: 800,
    currency: 'CHF',
    notes: 'Train, hôtel au bord du lac et repas à trois.',
    spent: 540.9,
    remaining: 259.1,
    percent: 67.6,
    exceeded: false,
    warning: false,
    transactions: TRIP_TRANSACTIONS,
    lines: [
        {
            publicId: 'BENCHLNTRANS',
            label: 'Transport',
            plannedAmount: 120,
            spent: 96,
            remaining: 24,
            percent: 80,
            exceeded: false,
            warning: true,
            count: 1
        },
        {
            publicId: 'BENCHLNLOGE',
            label: 'Logement',
            plannedAmount: 380,
            spent: 420,
            remaining: -40,
            percent: 110.5,
            exceeded: true,
            count: 1
        },
        {
            publicId: 'BENCHLNREPAS',
            label: 'Repas',
            plannedAmount: 200,
            spent: 0,
            remaining: 200,
            percent: 0,
            exceeded: false,
            count: 0
        }
    ],
    unassignedSpent: 24.9,
    linesExceedPlanned: false
};

/** Partage des frais : parts égales, une part fixe ; un remboursement possible, un bloqué (pas ami). */
const TRIP_SPLIT: CalendarBudgetSplit = {
    currency: 'CHF',
    total: 540.9,
    people: [
        {
            userPublicId: 'DEMO001',
            displayName: 'Sacha Démo',
            role: 'organisateur',
            sharesCost: true,
            paid: 540.9,
            share: 175.3,
            balance: 365.6,
            outstanding: 365.6
        },
        {
            userPublicId: 'FRDMARC',
            displayName: 'Marc Engel',
            role: 'participant',
            sharesCost: true,
            paid: 0,
            share: 175.3,
            balance: -175.3,
            outstanding: -175.3
        },
        {
            userPublicId: 'FRDCHLO',
            displayName: 'Chloé Nguyen',
            role: 'participant',
            sharesCost: true,
            paid: 0,
            share: 175.3,
            balance: -175.3,
            outstanding: -175.3
        },
        {
            userPublicId: 'FRDLEAM',
            displayName: 'Léa Morel',
            role: 'beneficiaire',
            sharesCost: true,
            paid: 0,
            share: 15,
            balance: -15,
            outstanding: -15,
            shareFixedAmount: 15
        }
    ],
    transfers: [
        {
            fromUserPublicId: 'FRDMARC',
            fromName: 'Marc Engel',
            toUserPublicId: 'DEMO001',
            toName: 'Sacha Démo',
            amount: 175.3,
            canCreate: true,
            blockedReason: null
        },
        {
            fromUserPublicId: 'FRDCHLO',
            fromName: 'Chloé Nguyen',
            toUserPublicId: 'DEMO001',
            toName: 'Sacha Démo',
            amount: 175.3,
            canCreate: true,
            blockedReason: null
        },
        {
            fromUserPublicId: 'FRDLEAM',
            fromName: 'Léa Morel',
            toUserPublicId: 'DEMO001',
            toName: 'Sacha Démo',
            amount: 15,
            canCreate: false,
            blockedReason: 'notFriend'
        }
    ],
    debts: []
};

/** Pas encore d'objectif d'épargne : proposition = budget prévu, la veille du départ. */
const TRIP_GOAL: CalendarEventSavingsGoal = {
    goal: null,
    currency: 'CHF',
    suggestedTarget: 800,
    suggestedTargetDate: '2026-12-19',
    monthsLeft: 1,
    monthlyNeeded: 800
};

export const routes: BenchRoute[] = [
    { method: 'GET', pattern: '/api/calendar-events/:id/budget', respond: ({ id }) => tripOnly(id, TRIP_BUDGET) },
    { method: 'GET', pattern: '/api/calendar-events/:id/budget/suggestions', respond: () => ({ items: [] }) },
    { method: 'GET', pattern: '/api/calendar-events/:id/budget/split', respond: ({ id }) => tripOnly(id, TRIP_SPLIT) },
    { method: 'GET', pattern: '/api/calendar-events/:id/budget/savings-goal', respond: ({ id }) => tripOnly(id, TRIP_GOAL) }
];
