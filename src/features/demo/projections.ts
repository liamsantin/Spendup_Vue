/**
 * Projections en mode démo (`/api/projections`) : mêmes règles que l'API (`ProjectionRules`, `ProjectionImport`,
 * `ProjectionStartBalance`), même moteur (`engine.ts`, copie de `ProjectionEngine`). Le résultat est recalculé à
 * chaque lecture. Les dates du jeu d'exemple glissent avec le reste de la démo (`slideDemoDb`).
 */
import type { Account } from '@/features/accounts/types';
import { CURRENCIES } from '@/features/accounts/types';
import { createPublicId, demoDb } from '@/features/demo/db';
import { isOpenDue, todayYmd } from '@/features/demo/recurring';
import { addDays, computeProjection, projectionEndDate } from '@/features/projections/engine';
import {
    PROJECTION_AMOUNT_MAX,
    PROJECTION_DESCRIPTION_MAX,
    PROJECTION_HORIZON_MAX,
    PROJECTION_HORIZON_MIN,
    PROJECTION_INTERVAL_MAX,
    PROJECTION_LABEL_MAX,
    PROJECTION_MAX_LINES,
    PROJECTION_MAX_SAVED,
    PROJECTION_NAME_MAX,
    PROJECTION_RECURRENCES,
    PROJECTION_START_BALANCE_SOURCES,
    type CreateProjectionPayload,
    type ImportProjectionLinesPayload,
    type ProjectionDetail,
    type ProjectionImportCandidate,
    type ProjectionImportCandidateList,
    type ProjectionImportKind,
    type ProjectionImportPriceChange,
    type ProjectionImportReason,
    type ProjectionLine,
    type ProjectionLineOrigin,
    type ProjectionList,
    type ProjectionRecurrence,
    type ProjectionStartBalanceAccount,
    type ProjectionStartBalanceAccountList,
    type ProjectionStartBalanceRequest,
    type ProjectionStartBalanceSource,
    type ProjectionSummary,
    type SaveProjectionLinePayload,
    type UpdateProjectionPayload
} from '@/features/projections/types';
import { recurringAmountAt } from '@/features/recurring-payments/price-changes';
import type { RecurringDue, RecurringExpense, RecurringIncome } from '@/features/recurring-payments/types';
import { AppError } from '@/utils/errors/app-error';

/** Projection telle qu'enregistrée : le résultat et la date de fin se recalculent à la lecture. */
export type DemoProjection = {
    publicId: string;
    name: string;
    description: string | null;
    currency: ProjectionDetail['currency'];
    startDate: string;
    horizonMonths: number;
    startBalance: number;
    startBalanceSource: ProjectionStartBalanceSource;
    capturedAt: string | null;
    accounts: ProjectionStartBalanceAccount[];
    lines: ProjectionLine[];
    createdAt: string;
    updatedAt: string | null;
};

type Result = { status: number; body: unknown };
type LineInput = Omit<ProjectionLine, 'publicId' | 'origin' | 'originPublicId' | 'originLabel' | 'sortOrder'>;

/** Récurrence lue pour l'import, avec les lignes qu'elle donnerait (une par tarif en vigueur dans l'horizon, D9). */
type Candidate = {
    kind: ProjectionImportKind;
    publicId: string;
    name: string;
    isInflow: boolean;
    recurrence: ProjectionRecurrence | null;
    endDate: string | null;
    reason: ProjectionImportReason | null;
    isShared: boolean;
    lines: LineInput[];
    priceChanges: ProjectionImportPriceChange[];
};

const COPY_SUFFIX = ' (copie)';
const NOT_FOUND = 'Projection introuvable.';
const LINE_NOT_FOUND = 'Ligne de projection introuvable.';

const ok = (body: unknown): Result => ({ status: 200, body });

function invalid(message: string): never {
    throw new AppError(message, 400);
}

function missing(message: string): never {
    throw new AppError(message, 404);
}

/** Arrondi au centime, 0.5 loin de zéro, comme `decimal.Round(…, AwayFromZero)`. */
function round2(value: number): number {
    const sign = value < 0 ? -1 : 1;
    return (sign * Math.round((Math.abs(value) + Number.EPSILON) * 100)) / 100;
}

function isYmd(value: unknown): value is string {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

function date(value: unknown, message: string): string {
    return isYmd(value) ? value : invalid(message);
}

// ---------------------------------------------------------------------------------------------------------------
// Validation (ProjectionRules)
// ---------------------------------------------------------------------------------------------------------------

function normalizeName(raw: string | null | undefined): string {
    const name = (raw ?? '').trim();
    if (!name) invalid('Le nom de la projection est obligatoire.');
    if (name.length > PROJECTION_NAME_MAX) invalid(`Le nom de la projection dépasse ${PROJECTION_NAME_MAX} caractères.`);
    return name;
}

function normalizeDescription(raw: string | null | undefined): string | null {
    const text = (raw ?? '').trim();
    if (!text) return null;
    if (text.length > PROJECTION_DESCRIPTION_MAX) invalid(`La note de la projection dépasse ${PROJECTION_DESCRIPTION_MAX} caractères.`);
    return text;
}

function normalizeHorizon(months: unknown): number {
    const value = Number(months);
    if (!Number.isInteger(value) || value < PROJECTION_HORIZON_MIN || value > PROJECTION_HORIZON_MAX) {
        invalid(`L'horizon doit être compris entre ${PROJECTION_HORIZON_MIN} et ${PROJECTION_HORIZON_MAX} mois.`);
    }
    return value;
}

function normalizeCurrency(raw: string | null | undefined): ProjectionDetail['currency'] {
    const value = (raw?.trim() ? raw : demoDb().settings.defaultCurrency).trim().toUpperCase();
    return (CURRENCIES as string[]).includes(value)
        ? (value as ProjectionDetail['currency'])
        : invalid('Devise non supportée (CHF, EUR, USD, GBP).');
}

function normalizeManualBalance(amount: number | null | undefined): number {
    if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) {
        invalid('Le montant du solde de départ est obligatoire.');
    }
    const rounded = round2(Number(amount));
    if (Math.abs(rounded) > PROJECTION_AMOUNT_MAX) {
        invalid('Le solde de départ doit être compris entre -1 000 000 000 et 1 000 000 000.');
    }
    return rounded;
}

function parseSource(raw: string | null | undefined): ProjectionStartBalanceSource {
    const value = (raw ?? '').trim();
    if (!value) return 'zero';
    const found = PROJECTION_START_BALANCE_SOURCES.find((s) => s.toLowerCase() === value.toLowerCase());
    return found ?? invalid('Source du solde de départ invalide (zero, manual, accounts).');
}

function normalizeLine(body: Partial<SaveProjectionLinePayload>): LineInput {
    const label = (body.label ?? '').trim();
    if (!label) invalid('Le libellé de la ligne est obligatoire.');
    if (label.length > PROJECTION_LABEL_MAX) invalid(`Le libellé de la ligne dépasse ${PROJECTION_LABEL_MAX} caractères.`);

    const amount = round2(Number(body.amount ?? 0));
    if (!(amount > 0) || amount > PROJECTION_AMOUNT_MAX) {
        invalid('Le montant de la ligne doit être compris entre 0,01 et 1 000 000 000.');
    }

    const rawRecurrence = (body.recurrence ?? '').trim();
    const recurrence: ProjectionRecurrence = rawRecurrence
        ? (PROJECTION_RECURRENCES.find((r) => r.toLowerCase() === rawRecurrence.toLowerCase()) ??
          invalid('Cadence invalide (aucun, hebdomadaire, mensuel, trimestriel, semestriel, annuel, moisPersonnalise).'))
        : 'aucun';

    let intervalMonths: number | null = null;
    if (recurrence === 'moisPersonnalise') {
        const n = Number(body.intervalMonths);
        if (!Number.isInteger(n) || n < 1 || n > PROJECTION_INTERVAL_MAX) {
            invalid(`L'intervalle doit être compris entre 1 et ${PROJECTION_INTERVAL_MAX} mois.`);
        }
        intervalMonths = n;
    }

    const firstDate = date(body.firstDate, 'La première date de la ligne est invalide.');
    let endDate: string | null = null;
    if (recurrence !== 'aucun' && body.endDate) {
        endDate = date(body.endDate, 'La fin de la ligne est invalide.');
        if (endDate < firstDate) invalid('La fin de la ligne doit suivre sa première date.');
    }

    return {
        label,
        amount,
        isInflow: body.isInflow === true,
        firstDate,
        recurrence,
        intervalMonths,
        endDate,
        isEnabled: body.isEnabled !== false
    };
}

function ensureQuota(): void {
    if (demoDb().projections.length >= PROJECTION_MAX_SAVED) {
        invalid(`Vous avez atteint la limite de ${PROJECTION_MAX_SAVED} projections enregistrées. Supprimez-en une pour continuer.`);
    }
}

function ensureLineRoom(projection: DemoProjection, adding: number): void {
    if (projection.lines.length + adding > PROJECTION_MAX_LINES) {
        invalid(`Une projection compte au plus ${PROJECTION_MAX_LINES} lignes.`);
    }
}

function nextSortOrder(projection: DemoProjection): number {
    return projection.lines.reduce((max, line) => Math.max(max, line.sortOrder), -1) + 1;
}

function find(id: string): DemoProjection {
    return demoDb().projections.find((p) => p.publicId === id) ?? missing(NOT_FOUND);
}

function touch(projection: DemoProjection): void {
    projection.updatedAt = new Date().toISOString();
}

// ---------------------------------------------------------------------------------------------------------------
// Contrats (ToDetail, ToSummary)
// ---------------------------------------------------------------------------------------------------------------

function sortedLines(projection: DemoProjection): ProjectionLine[] {
    return [...projection.lines].sort((a, b) => a.sortOrder - b.sortOrder);
}

function compute(projection: DemoProjection) {
    return computeProjection({
        startDate: projection.startDate,
        horizonMonths: projection.horizonMonths,
        startBalance: projection.startBalance,
        lines: sortedLines(projection).map((l) => ({ ...l, id: l.publicId }))
    });
}

function detail(projection: DemoProjection, today = todayYmd()): ProjectionDetail {
    const endDate = projectionEndDate(projection.startDate, projection.horizonMonths);
    return {
        publicId: projection.publicId,
        name: projection.name,
        description: projection.description,
        currency: projection.currency,
        startDate: projection.startDate,
        horizonMonths: projection.horizonMonths,
        endDate,
        isPast: endDate < today,
        startBalance: {
            source: projection.startBalanceSource,
            amount: projection.startBalance,
            capturedAt: projection.capturedAt,
            accounts: projection.accounts.map((a) => ({ ...a }))
        },
        lines: sortedLines(projection).map((l) => ({ ...l })),
        result: compute(projection),
        createdAt: projection.createdAt,
        updatedAt: projection.updatedAt
    };
}

function summary(projection: DemoProjection, today: string): ProjectionSummary {
    const result = compute(projection);
    const endDate = projectionEndDate(projection.startDate, projection.horizonMonths);
    return {
        publicId: projection.publicId,
        name: projection.name,
        description: projection.description,
        currency: projection.currency,
        startDate: projection.startDate,
        horizonMonths: projection.horizonMonths,
        endDate,
        isPast: endDate < today,
        startBalance: projection.startBalance,
        startBalanceSource: projection.startBalanceSource,
        finalBalance: result.finalBalance,
        lowestBalance: result.lowestBalance,
        lowestDate: result.lowestDate,
        firstNegativeDate: result.firstNegativeDate,
        lineCount: projection.lines.length,
        monthEndBalances: result.months.map((m) => m.closingBalance),
        createdAt: projection.createdAt,
        updatedAt: projection.updatedAt
    };
}

// ---------------------------------------------------------------------------------------------------------------
// Solde de départ depuis les comptes (ProjectionStartBalance)
// ---------------------------------------------------------------------------------------------------------------

function proposedAccounts(accounts: Account[], currency: string): Account[] {
    return accounts.filter((a) => a.isActive && !a.isFamily && a.currency === currency).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

const balanceOf = (account: Account): number => round2(account.currentBalance ?? 0);

/** Capture : comptes demandés dans l'ordre de la demande, somme des soldes du jour ; la date devient le départ. */
function capture(currency: string, ids: readonly string[] | null | undefined) {
    const wanted = [...new Set((ids ?? []).filter((id) => id && id.trim()).map((id) => id.trim()))];
    if (!wanted.length) invalid('Choisissez au moins un compte pour le solde de départ.');
    const accounts = wanted.map((id) => {
        const account = demoDb().accounts.find((a) => a.publicId === id);
        if (!account || account.isFamily) missing('Compte introuvable.');
        if (!account.isActive) invalid('Un compte archivé ne peut pas servir au solde de départ.');
        if (account.currency.toUpperCase() !== currency.toUpperCase()) {
            invalid('Les comptes du solde de départ doivent être dans la devise de la projection.');
        }
        return { publicId: account.publicId, name: account.name, balance: balanceOf(account) };
    });
    return {
        amount: round2(accounts.reduce((sum, a) => sum + a.balance, 0)),
        date: todayYmd(),
        capturedAt: new Date().toISOString(),
        accounts
    };
}

function applyCapture(projection: DemoProjection, result: ReturnType<typeof capture>): void {
    projection.startBalance = result.amount;
    projection.startBalanceSource = 'accounts';
    projection.capturedAt = result.capturedAt;
    projection.accounts = result.accounts;
    projection.startDate = result.date;
}

function applyPlainBalance(projection: DemoProjection, source: ProjectionStartBalanceSource, amount: number): void {
    projection.startBalance = source === 'zero' ? 0 : amount;
    projection.startBalanceSource = source;
    projection.capturedAt = null;
    projection.accounts = [];
}

// ---------------------------------------------------------------------------------------------------------------
// Import des récurrences (ProjectionImport, RecurringSchedule.DatesBetween)
// ---------------------------------------------------------------------------------------------------------------

type Cadence = 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual';

const MONTHS: Record<Exclude<Cadence, 'weekly'>, number> = { monthly: 1, quarterly: 3, semiannual: 6, annual: 12 };

function cadenceOf(frequency: string): Cadence {
    if (frequency === 'hebdomadaire') return 'weekly';
    if (frequency === 'trimestriel') return 'quarterly';
    if (frequency === 'semestriel') return 'semiannual';
    if (frequency === 'annuel') return 'annual';
    return 'monthly';
}

function recurrenceOf(cadence: Cadence): ProjectionRecurrence {
    return ({ weekly: 'hebdomadaire', monthly: 'mensuel', quarterly: 'trimestriel', semiannual: 'semestriel', annual: 'annuel' } as const)[
        cadence
    ];
}

function clampDay(year: number, month: number, day: number): string {
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(Math.min(Math.max(day, 1), last)).padStart(2, '0')}`;
}

function nextDate(current: string, cadence: Cadence, seriesDay: number): string {
    if (cadence === 'weekly') return addDays(current, 7);
    const [y, m] = current.split('-').map(Number);
    const index = y * 12 + (m - 1) + MONTHS[cadence];
    return clampDay(Math.floor(index / 12), (index % 12) + 1, seriesDay);
}

/** Échéances de la série entre `from` et `to` inclus, comme `RecurringSchedule.DatesBetween`. */
function datesBetween(start: string, end: string | null, cadence: Cadence, seriesDay: number, from: string, to: string): string[] {
    let cursor: string;
    if (cadence === 'weekly') cursor = start;
    else {
        const [y, m] = start.split('-').map(Number);
        const candidate = clampDay(y, m, seriesDay);
        cursor = candidate >= start ? candidate : nextDate(candidate, cadence, seriesDay);
    }
    const result: string[] = [];
    for (let guard = 0; cursor <= to && (!end || cursor <= end) && guard < 20_000; guard++) {
        if (cursor >= from) result.push(cursor);
        cursor = nextDate(cursor, cadence, seriesDay);
    }
    return result;
}

/**
 * Jour de la série : jour de paiement d'un revenu, sinon celui de la prochaine échéance affichée par la démo, sinon
 * celui du début ; 28 au plus, comme l'API.
 */
function seriesDayOf(startDate: string, nextDueDate: string | null, paymentDay?: number | null): number {
    const day = paymentDay || Number((nextDueDate ?? startDate).slice(8, 10)) || 1;
    return Math.min(Math.max(day, 1), 28);
}

const nextYear = (value: string): string => {
    const [y, m, d] = value.split('-').map(Number);
    return clampDay(y + 1, m, d);
};

const truncate = (name: string): string => name.trim().slice(0, PROJECTION_LABEL_MAX);

function refused(
    kind: ProjectionImportKind,
    item: { publicId: string; name: string },
    isInflow: boolean,
    reason: ProjectionImportReason,
    recurrence: ProjectionRecurrence | null = null
): Candidate {
    return {
        kind,
        publicId: item.publicId,
        name: truncate(item.name),
        isInflow,
        recurrence,
        endDate: null,
        reason,
        isShared: false,
        lines: [],
        priceChanges: []
    };
}

function build(
    kind: ProjectionImportKind,
    item: RecurringExpense | RecurringIncome,
    isInflow: boolean,
    cadence: Cadence,
    dates: string[],
    amountAt: (date: string) => number,
    end: string
): Candidate {
    const recurrence = recurrenceOf(cadence);
    if (!dates.length) return refused(kind, item, isInflow, 'noUpcomingDate', recurrence);
    const name = truncate(item.name);
    const lineEnd = item.endDate && item.endDate <= end ? item.endDate : null;

    const segments: { first: string; amount: number }[] = [{ first: dates[0], amount: amountAt(dates[0]) }];
    const priceChanges: ProjectionImportPriceChange[] = [];
    for (const d of dates.slice(1).filter((d) => d <= end)) {
        const amount = amountAt(d);
        if (amount !== segments[segments.length - 1].amount) {
            segments.push({ first: d, amount });
            priceChanges.push({ effectiveFrom: d, amount });
        }
    }
    const lines = segments.map<LineInput>((segment, index) => ({
        label: name,
        amount: segment.amount,
        isInflow,
        firstDate: segment.first,
        recurrence,
        intervalMonths: null,
        endDate: index + 1 < segments.length ? addDays(segments[index + 1].first, -1) : lineEnd,
        isEnabled: true
    }));
    return {
        kind,
        publicId: item.publicId,
        name,
        isInflow,
        recurrence,
        endDate: lineEnd,
        reason: null,
        isShared: false,
        lines,
        priceChanges
    };
}

/**
 * Récurrences proposées (actives, personnelles, de la devise, non terminées au départ), charges puis revenus. Un virement
 * permanent reste sur les comptes de la personne : il n'y est pas. Une échéance réglée ou ignorée (`dues`) n'est plus à venir.
 */
export function importCandidates(
    expenses: readonly RecurringExpense[],
    incomes: readonly RecurringIncome[],
    currency: string,
    start: string,
    horizonMonths: number,
    dues: Record<string, RecurringDue[]> = {}
): Candidate[] {
    const end = projectionEndDate(start, horizonMonths);
    const upcoming = (id: string, dates: string[]) => {
        const settled = new Set((dues[id] ?? []).filter((due) => !isOpenDue(due)).map((due) => due.scheduledAt));
        const first = dates.findIndex((date) => !settled.has(date));
        return first < 0 ? [] : dates.slice(first);
    };
    const kept = <T extends RecurringExpense | RecurringIncome>(items: readonly T[]) =>
        items
            .filter((r) => r.isActive && !r.isFamily && r.currency === currency && (!r.endDate || r.endDate >= start))
            .sort((a, b) => a.name.localeCompare(b.name, 'fr'));

    const outgoing = expenses.filter((e) => e.expenseType !== 'virement');
    const fromExpenses = kept(outgoing).map((e) => {
        if (e.frequency === 'quotidien') return refused('recurringExpense', e, false, 'dailyCadence');
        const cadence = cadenceOf(e.frequency);
        const dates = datesBetween(e.startDate, e.endDate, cadence, seriesDayOf(e.startDate, e.nextDueDate), start, nextYear(end));
        const amountAt = (d: string) => round2(Math.abs(recurringAmountAt(e.plannedAmount, e.priceChanges, d)));
        return build('recurringExpense', e, false, cadence, upcoming(e.publicId, dates), amountAt, end);
    });
    const fromIncomes = kept(incomes).map((i) => {
        if (i.frequency === 'personnalise') return refused('recurringIncome', i, true, 'customCadence');
        const cadence = cadenceOf(i.frequency);
        const dates = datesBetween(
            i.startDate,
            i.endDate,
            cadence,
            seriesDayOf(i.startDate, i.nextDueDate, i.paymentDay),
            start,
            nextYear(end)
        );
        return build('recurringIncome', i, true, cadence, upcoming(i.publicId, dates), () => round2(Math.abs(i.plannedAmount)), end);
    });
    return [...fromExpenses, ...fromIncomes];
}

function candidateResponse(c: Candidate, alreadyImported: boolean): ProjectionImportCandidate {
    const first = c.lines[0] ?? null;
    return {
        kind: c.kind,
        publicId: c.publicId,
        name: c.name,
        isInflow: c.isInflow,
        amount: first?.amount ?? 0,
        recurrence: c.recurrence,
        intervalMonths: first?.intervalMonths ?? null,
        firstDate: first?.firstDate ?? null,
        endDate: c.endDate,
        importable: c.reason === null,
        reason: c.reason,
        isShared: c.isShared,
        alreadyImported,
        priceChanges: c.priceChanges
    };
}

/** Tout ou rien : liste vide, récurrence non proposée ou non importable refusées. */
function selectCandidates(candidates: Candidate[], body: Partial<ImportProjectionLinesPayload>): Candidate[] {
    const clean = (ids: string[] | null | undefined) => [...new Set((ids ?? []).filter((id) => id && id.trim()).map((id) => id.trim()))];
    const groups: [string[], ProjectionImportKind][] = [
        [clean(body.recurringExpensePublicIds), 'recurringExpense'],
        [clean(body.recurringIncomePublicIds), 'recurringIncome']
    ];
    if (!groups.some(([ids]) => ids.length)) invalid('Choisissez au moins une récurrence à importer.');
    return groups.flatMap(([ids, kind]) =>
        ids.map((id) => {
            const candidate = candidates.find((c) => c.kind === kind && c.publicId === id) ?? missing('Récurrence introuvable.');
            if (candidate.reason) {
                invalid('Cette récurrence ne peut pas être importée (cadence quotidienne ou personnalisée, ou aucune échéance à venir).');
            }
            return candidate;
        })
    );
}

function importedLines(candidates: Candidate[], firstSortOrder: number): ProjectionLine[] {
    let sort = firstSortOrder;
    return candidates.flatMap((c) =>
        c.lines.map<ProjectionLine>((input) => ({
            ...input,
            publicId: createPublicId(),
            origin: c.kind as ProjectionLineOrigin,
            originPublicId: c.publicId,
            originLabel: c.name,
            sortOrder: sort++
        }))
    );
}

// ---------------------------------------------------------------------------------------------------------------
// Jeu d'exemple (section 10 de la roadmap)
// ---------------------------------------------------------------------------------------------------------------

type SeedSource = { accounts: Account[]; recurringExpenses: RecurringExpense[]; recurringIncomes: RecurringIncome[] };

/** Lignes importées des récurrences démo choisies, dans l'ordre donné. */
function seedImport(source: SeedSource, start: string, horizon: number, ids: string[], firstSortOrder = 0): ProjectionLine[] {
    const candidates = importCandidates(source.recurringExpenses, source.recurringIncomes, 'CHF', start, horizon);
    const chosen = ids.map((id) => candidates.find((c) => c.publicId === id)).filter((c): c is Candidate => !!c && !c.reason);
    return importedLines(chosen, firstSortOrder);
}

function manual(
    label: string,
    amount: number,
    isInflow: boolean,
    firstDate: string,
    sortOrder: number,
    extra: Partial<ProjectionLine> = {}
): ProjectionLine {
    return {
        publicId: createPublicId(),
        label,
        amount,
        isInflow,
        firstDate,
        recurrence: 'aucun',
        intervalMonths: null,
        endDate: null,
        isEnabled: true,
        origin: 'manual',
        originPublicId: null,
        originLabel: null,
        sortOrder,
        ...extra
    };
}

/**
 * Deux projections écrites autour du jour de référence de la démo (2026-11-14) : « Si mon contrat s'arrête » (solde
 * repris du compte courant et de l'épargne, salaire arrêté en cours d'horizon, 13e salaire, chômage ensuite) et
 * « Avec un nouveau loyer » (solde saisi, loyer remplacé, garantie et déménagement).
 */
export function seedProjections(source: SeedSource): DemoProjection[] {
    const start = '2026-11-14';
    const accounts = source.accounts
        .filter((a) => a.publicId === 'ACCCOUR' || a.publicId === 'ACCSAVE')
        .map((a) => ({ publicId: a.publicId, name: a.name, balance: balanceOf(a) }));

    const contractLines = seedImport(source, start, 12, ['RINSAL1', 'REXLOYR', 'REXCSS1', 'REXCFF1', 'REXSWC1', 'REXNFL1', 'REXIMP1']);
    const salary = contractLines.find((l) => l.originPublicId === 'RINSAL1');
    if (salary) salary.endDate = '2027-05-31';
    const everyday = (sortOrder: number) =>
        manual('Dépenses courantes (estimation)', 2400, false, '2026-11-30', sortOrder, { recurrence: 'mensuel' });
    contractLines.push(
        everyday(contractLines.length),
        manual('13e salaire', 6200, true, '2026-12-20', contractLines.length + 1),
        manual('Indemnités de chômage (70 %)', 4340, true, '2027-07-05', contractLines.length + 2, { recurrence: 'mensuel' })
    );

    const rentLines = seedImport(source, start, 12, ['RINSAL1', 'REXLOYR', 'REXCSS1', 'REXSWC1']);
    const rent = rentLines.find((l) => l.originPublicId === 'REXLOYR');
    if (rent) rent.endDate = '2027-02-28';
    let sort = rentLines.length;
    rentLines.push(
        everyday(sort++),
        manual('Garantie du nouveau loyer', 6450, false, '2027-02-15', sort++),
        manual('Déménagement', 1800, false, '2027-02-27', sort++),
        manual('Nouveau loyer', 2150, false, '2027-03-01', sort++, { recurrence: 'mensuel' }),
        manual('Restitution de l’ancienne garantie', 5550, true, '2027-05-15', sort++)
    );

    return [
        {
            publicId: 'PRJCTR1',
            name: 'Si mon contrat s’arrête',
            description: 'Fin de contrat au printemps : combien de temps le solde tient-il avec le chômage ?',
            currency: 'CHF',
            startDate: start,
            horizonMonths: 12,
            startBalance: round2(accounts.reduce((sum, a) => sum + a.balance, 0)),
            startBalanceSource: 'accounts',
            capturedAt: `${start}T08:00:00.000Z`,
            accounts,
            lines: contractLines,
            createdAt: '2026-11-10T09:00:00.000Z',
            updatedAt: `${start}T08:00:00.000Z`
        },
        {
            publicId: 'PRJLOY1',
            name: 'Avec un nouveau loyer',
            description: null,
            currency: 'CHF',
            startDate: start,
            horizonMonths: 12,
            startBalance: 12000,
            startBalanceSource: 'manual',
            capturedAt: null,
            accounts: [],
            lines: rentLines,
            createdAt: '2026-11-08T09:00:00.000Z',
            updatedAt: null
        }
    ];
}

// ---------------------------------------------------------------------------------------------------------------
// Routes (section 8 de la roadmap)
// ---------------------------------------------------------------------------------------------------------------

function create(body: Partial<CreateProjectionPayload>): ProjectionDetail {
    const name = normalizeName(body.name);
    const description = normalizeDescription(body.description);
    const horizonMonths = normalizeHorizon(body.horizonMonths);
    const currency = normalizeCurrency(body.currency);
    const balance: Partial<ProjectionStartBalanceRequest> = body.startBalance ?? {};
    const source = parseSource(balance.source);
    const amount = source === 'manual' ? normalizeManualBalance(balance.amount) : 0;
    ensureQuota();
    const startDate = body.startDate ? date(body.startDate, 'La date de départ est invalide.') : todayYmd();

    const projection: DemoProjection = {
        publicId: createPublicId(),
        name,
        description,
        currency,
        startDate,
        horizonMonths,
        startBalance: 0,
        startBalanceSource: 'zero',
        capturedAt: null,
        accounts: [],
        lines: [],
        createdAt: new Date().toISOString(),
        updatedAt: null
    };
    if (source === 'accounts') applyCapture(projection, capture(currency, balance.accountPublicIds));
    else applyPlainBalance(projection, source, amount);
    demoDb().projections.push(projection);
    return detail(projection);
}

function update(projection: DemoProjection, body: Partial<UpdateProjectionPayload>): ProjectionDetail {
    const name = normalizeName(body.name);
    const description = normalizeDescription(body.description);
    const horizonMonths = normalizeHorizon(body.horizonMonths);
    const startDate = date(body.startDate, 'La date de départ est invalide.');

    let source = projection.startBalanceSource;
    let amount = projection.startBalance;
    if (body.startBalance) {
        source = parseSource(body.startBalance.source);
        if (source === 'accounts' && projection.startBalanceSource !== 'accounts') {
            invalid('Le solde des comptes se reprend avec l’action « Reprendre le solde actuel ».');
        }
        if (source === 'manual') amount = normalizeManualBalance(body.startBalance.amount);
    }
    if (source === 'accounts' && startDate !== projection.startDate) invalid('La date de départ suit la capture du solde des comptes.');

    projection.name = name;
    projection.description = description;
    projection.startDate = startDate;
    projection.horizonMonths = horizonMonths;
    if (source !== 'accounts') applyPlainBalance(projection, source, amount);
    touch(projection);
    return detail(projection);
}

function duplicate(source: DemoProjection): ProjectionDetail {
    ensureQuota();
    const max = PROJECTION_NAME_MAX - COPY_SUFFIX.length;
    const baseName = source.name.length > max ? source.name.slice(0, max).trimEnd() : source.name;
    const copy: DemoProjection = {
        ...source,
        publicId: createPublicId(),
        name: baseName + COPY_SUFFIX,
        accounts: source.accounts.map((a) => ({ ...a })),
        lines: source.lines.map((l) => ({ ...l, publicId: createPublicId() })),
        createdAt: new Date().toISOString(),
        updatedAt: null
    };
    demoDb().projections.push(copy);
    return detail(copy);
}

function currentCandidates(currency: string, start: string, horizonMonths: number): Candidate[] {
    const db = demoDb();
    const dues = { ...db.expenseDues, ...db.incomeDues };
    return importCandidates(db.recurringExpenses, db.recurringIncomes, currency, start, horizonMonths, dues);
}

function candidatesFor(projection: DemoProjection): Candidate[] {
    return currentCandidates(projection.currency, projection.startDate, projection.horizonMonths);
}

function routeLines(projection: DemoProjection, method: string, lineId: string | undefined, body: unknown): Result | null {
    if (!lineId && method === 'POST') {
        const input = normalizeLine(body as Partial<SaveProjectionLinePayload>);
        ensureLineRoom(projection, 1);
        projection.lines.push({
            ...input,
            publicId: createPublicId(),
            origin: 'manual',
            originPublicId: null,
            originLabel: null,
            sortOrder: nextSortOrder(projection)
        });
        touch(projection);
        return ok(detail(projection));
    }
    if (lineId === 'import' && method === 'POST') {
        const chosen = selectCandidates(candidatesFor(projection), body as Partial<ImportProjectionLinesPayload>);
        ensureLineRoom(
            projection,
            chosen.reduce((sum, c) => sum + c.lines.length, 0)
        );
        projection.lines.push(...importedLines(chosen, nextSortOrder(projection)));
        touch(projection);
        return ok(detail(projection));
    }
    if (!lineId) return null;
    const line = projection.lines.find((l) => l.publicId === lineId) ?? missing(LINE_NOT_FOUND);
    if (method === 'PUT') {
        Object.assign(line, normalizeLine(body as Partial<SaveProjectionLinePayload>));
        touch(projection);
        return ok(detail(projection));
    }
    if (method === 'DELETE') {
        projection.lines = projection.lines.filter((l) => l !== line);
        touch(projection);
        return { status: 204, body: undefined };
    }
    return null;
}

/** Routes `/api/projections` de la démo ; `null` hors de ce domaine. */
export function routeProjections(method: string, path: string, query: URLSearchParams, body: unknown): Result | null {
    if (path !== '/api/projections' && !path.startsWith('/api/projections/')) return null;
    const db = demoDb();
    const [id, action, sub] = path.split('/').filter(Boolean).slice(2).map(decodeURIComponent);

    if (!id && method === 'GET') {
        const today = todayYmd();
        const items = [...db.projections]
            .sort((a, b) => (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt))
            .map((p) => summary(p, today));
        return ok({ items, totalCount: items.length } satisfies ProjectionList);
    }
    if (!id && method === 'POST') return ok(create(body as Partial<CreateProjectionPayload>));
    if (!id) return null;

    if (id === 'start-balance' && action === 'accounts' && !sub && method === 'GET') {
        const currency = normalizeCurrency(query.get('currency'));
        const items = proposedAccounts(db.accounts, currency).map((a) => ({ publicId: a.publicId, name: a.name, balance: balanceOf(a) }));
        return ok({ currency, items } satisfies ProjectionStartBalanceAccountList);
    }
    if (id === 'import-candidates' && !action && method === 'GET') {
        const projectionId = query.get('projectionPublicId')?.trim();
        let currency: string;
        let start: string;
        let horizon: number;
        let imported = new Set<string>();
        if (projectionId) {
            const projection = find(projectionId);
            ({ currency, startDate: start, horizonMonths: horizon } = projection);
            imported = new Set(projection.lines.map((l) => l.originPublicId).filter((v): v is string => !!v));
        } else {
            currency = normalizeCurrency(query.get('currency'));
            start = query.get('startDate') ? date(query.get('startDate'), 'La date de départ est invalide.') : todayYmd();
            horizon = normalizeHorizon(query.get('horizonMonths') ?? 12);
        }
        const items = currentCandidates(currency, start, horizon).map((c) => candidateResponse(c, imported.has(c.publicId)));
        return ok({ currency, startDate: start, horizonMonths: horizon, items } satisfies ProjectionImportCandidateList);
    }

    const projection = find(id);
    if (!action) {
        if (method === 'GET') return ok(detail(projection));
        if (method === 'PUT') return ok(update(projection, body as Partial<UpdateProjectionPayload>));
        if (method === 'DELETE') {
            db.projections = db.projections.filter((p) => p !== projection);
            return { status: 204, body: undefined };
        }
        return null;
    }
    if (action === 'duplicate' && !sub && method === 'POST') return ok(duplicate(projection));
    if (action === 'start-balance' && sub === 'capture' && method === 'POST') {
        const requested = (body as { accountPublicIds?: string[] | null } | null)?.accountPublicIds;
        const ids = requested?.some((v) => v && v.trim()) ? requested : projection.accounts.map((a) => a.publicId);
        applyCapture(projection, capture(projection.currency, ids));
        touch(projection);
        return ok(detail(projection));
    }
    if (action === 'lines') return routeLines(projection, method, sub, body);
    return null;
}
