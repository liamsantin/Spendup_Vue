import type { SetTransactionTaxNaturePayload } from '@/features/transactions/tax-nature';
import { AppError } from '@/utils/errors/app-error';
import type { CreateAliasPayload, UpdateAliasPayload } from '@/features/aliases/types';
import type { CreateAccountPayload, UpdateAccountPayload } from '@/features/accounts/types';
import type {
    Asset,
    CreateAssetPayload,
    SaveAssetValuationPayload,
    SaveVehicleMaintenancePayload,
    SaveVehicleMileagePayload,
    UpdateAssetPayload
} from '@/features/assets/types';
import type { CreatePaymentMethodPayload, UpdatePaymentMethodPayload } from '@/features/payment-methods/types';
import type { CreateTierPayload, TierBankPayload, UpdateTierPayload } from '@/features/tiers/types';
import type { Budget, BudgetRollover, CreateBudgetPayload, UpdateBudgetPayload } from '@/features/budgets/types';
import type { CategorizationRule, CategorizationRuleSens } from '@/features/categorization-rules/types';
import type { CreateCategoryPayload, UpdateCategoryPayload } from '@/features/categories/types';
import type { CreateSavingsGoalPayload, UpdateSavingsGoalPayload } from '@/features/savings-goals/types';
import type { CreateTagPayload, UpdateTagPayload } from '@/features/tags/types';
import type { CreateTransactionPayload, Transaction, UpdateTransactionPayload } from '@/features/transactions/types';
import { isTransactionSort, sortTransactions } from '@/features/transactions/format';
import { invalidPlanningFields } from '@/features/user-settings/planning';
import type { UserSettings } from '@/features/user-settings/types';
import { DEMO_USER_PUBLIC_ID } from '@/features/demo/user';
import { detachExpense, refreshLiability, routeWealth } from '@/features/demo/wealth';
import { realEstateSummary, rentedAssetOf, routeRealEstate } from '@/features/demo/real-estate';
import { routeContracts } from '@/features/demo/contracts';
import { routeProjections } from '@/features/demo/projections';
import { routeNotifications } from '@/features/demo/notifications';
import { routeExchanges } from '@/features/demo/exchanges';
import { routeTax } from '@/features/demo/tax';
import { routeCalendar } from '@/features/demo/calendar';
import { demoManagesFamily, routeFamily } from '@/features/demo/family';
import { categoryInPlan, tierInPlan } from '@/features/demo/plan';
import { inScope } from '@/features/family/scope';
import { routeLegacy } from '@/features/demo/legacy';
import { routeDataImports } from '@/features/demo/data-imports';
import { routeImports } from '@/features/demo/imports/routes';
import { routeBalanceSnapshots } from '@/features/demo/balance-snapshots';
import { releaseLockedPeriods, touchesOf, type DemoMovement } from '@/features/demo/reconciliation';
import { routeReimbursements } from '@/features/demo/reimbursements';
import { buildInternalTransfer, detectInternalTransfers, linkInternalTransfer, unlinkInternalTransfer } from '@/features/demo/flows';
import type { UpdateFileRequest } from '@/features/files/types';
import {
    demoFileContent,
    demoFileUsage,
    findDemoFile,
    readUploadedFile,
    removeDemoFile,
    updateDemoFile,
    uploadDemoFile
} from '@/features/demo/files';
import { matchesFriendSearch, toBlockedItem, toFriendItem, toRequestItem, toSearchItem, type DemoFriend } from '@/features/demo/friends';
import {
    duesFromExpense,
    duesFromIncome,
    expenseFromPayload,
    incomeFromPayload,
    isOpenDue,
    refreshExpenseUpcoming,
    refreshIncomeUpcoming
} from '@/features/demo/recurring';
import { duesOf, linkRecurrence, reopenDueOf, settleDueWith, type DemoDue } from '@/features/demo/recurring-links';
import type {
    ConfirmDueBody,
    CreateRecurringExpensePayload,
    CreateRecurringIncomePayload,
    RecurringDue,
    RecurringKind
} from '@/features/recurring-payments/types';
import {
    DEMO_BANKS,
    applyMovement,
    budgetMatchers,
    buildMovements,
    createPublicId,
    currencyOr,
    demoDb,
    emptyPage,
    localYmd,
    netWorthOverview,
    netWorthSnapshots,
    pageOf,
    periodBounds,
    refreshBudgets,
    refreshGoals
} from '@/features/demo/db';
import { demoExchangeRates, resolveDemoExchange } from '@/features/demo/exchange-rates';
import { returnAccount, returnBudget, returnGoal } from '@/features/demo/family-return';
import { demoMonthInsights, demoYearForecast } from '@/features/demo/insights';
import {
    demoCompoundCreate,
    demoCompoundGet,
    demoCompoundList,
    demoCompoundGoal,
    demoCompoundRemove,
    demoCompoundSimulate,
    demoCompoundUpdate
} from '@/features/demo/compound-interest';
import {
    demoRetirementGet,
    demoRetirementPillar3aBalance,
    demoRetirementRemove,
    demoRetirementSave,
    demoRetirementSimulate
} from '@/features/demo/retirement';
import { demoLamalCompare, demoLamalContext, demoLamalDeleteSaved, demoLamalSave } from '@/features/demo/lamal';
import { demoCountries } from '@/features/demo/countries';
import { demoLegalParameters } from '@/features/demo/legal-parameters';
import { demoSearch, transactionSearchTarget } from '@/features/demo/search';
import { matchesSearchWords, searchWords } from '@/utils/helpers/search-words';
import { undoDemoAction, withDemoUndo } from '@/features/demo/undo';
import { demoRepaymentSimulation } from '@/features/demo/repayment';
import { demoSavingsProjection } from '@/features/demo/savings-projection';
import type { LamalComparisonRequest } from '@/features/insurance/lamal';
import type { RepaymentRequest } from '@/features/liabilities/repayment';

type DemoResult = { status: number; body: unknown };

function notFound(message = 'Introuvable.'): never {
    throw new AppError(message, 404);
}

function locked(): never {
    throw new AppError('Disponible avec un compte.', 403);
}

function pathOf(url: string): { path: string; query: URLSearchParams } {
    const raw = url.startsWith('http://') || url.startsWith('https://') ? new URL(url).pathname + new URL(url).search : url;
    const [path, qs = ''] = raw.split('?');
    const normalized = path.replace(/\/+$/, '') || '/';
    return { path: normalized, query: new URLSearchParams(qs) };
}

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

function stamp() {
    return new Date().toISOString();
}

/**
 * Résout un appel domaine comme l’API, sans réseau.
 * @returns Le corps déjà dépaqueté (même contrat que `fetchWrapper`).
 */
/** `undoId` : identifiant d'annulation que le front envoie à l'API dans l'en-tête `X-Undo-Id`. */
export function handleDemoRequest(method: string, url: string, body?: unknown, undoId?: string): unknown {
    const run = () => dispatch(method.toUpperCase(), pathOf(url), body);
    const result = undoId ? withDemoUndo(undoId, run) : run();
    if (result.status === 204) return undefined;
    return copyOf(result.body);
}

/**
 * Une réponse est une copie, comme le JSON d'une API. Rendre l'objet gardé en mémoire, puis modifié sur place, cacherait
 * ses changements aux écrans : pour Vue, une même référence n'a pas changé.
 */
function copyOf(body: unknown): unknown {
    if (body instanceof Promise) return body.then(copyOf);
    if (!body || typeof body !== 'object' || body instanceof Blob) return body;
    return JSON.parse(JSON.stringify(body));
}

function dispatch(method: string, target: { path: string; query: URLSearchParams }, body: unknown): DemoResult {
    const { path, query } = target;
    const db = demoDb();
    // le restant d'un passif relié à sa mensualité suit les échéances payées
    for (const liability of db.liabilities) refreshLiability(liability);

    if (path === '/api/settings' && method === 'GET') return ok(db.settings);
    if (path === '/api/settings' && (method === 'PUT' || method === 'PATCH')) {
        const patch = { ...(body as Partial<UserSettings> & { stepUp?: unknown }) };
        delete patch.stepUp;
        // mêmes bornes que l'API pour les seuils de planification et les listes du menu
        const invalid = invalidPlanningFields(patch);
        if (invalid.length) throw new AppError(`Réglage invalide : ${invalid.join(', ')}.`, 400);
        db.settings = { ...db.settings, ...patch };
        return ok(db.settings);
    }

    if (path === '/api/vault' && method === 'GET') {
        return ok({
            exists: false,
            state: null,
            version: null,
            kdf: null,
            iterations: null,
            memoryKiB: null,
            parallelism: null,
            salt: null,
            dekWrappedPassword: null,
            recoverySalt: null,
            dekWrappedRecovery: null,
            hasRecovery: false,
            recoveryCreatedAt: null,
            locked: false,
            plan: 'free',
            allowedScope: 'core',
            pendingCount: 0,
            activatedAt: null
        });
    }
    if (path === '/api/vault/migrate' && method === 'GET') return ok({ items: [], remaining: 0 });

    const notifications = routeNotifications(method, path, query, body);
    if (notifications) return notifications;
    const tax = routeTax(method, path, body, query);
    if (tax) return tax;
    const calendar = routeCalendar(method, path, query, body);
    if (calendar) return calendar;
    const family = routeFamily(method, path, body);
    if (family) return family;
    const legacy = routeLegacy(method, path, body);
    if (legacy) return legacy;
    const dataImports = routeDataImports(method, path, query, body, handleDemoRequest);
    if (dataImports) return dataImports;
    const imports = routeImports(method, path, body, query);
    if (imports) return imports;
    const contracts = routeContracts(method, path, body);
    if (contracts) return contracts;
    const projections = routeProjections(method, path, query, body);
    if (projections) return projections;
    const wealth = routeWealth(method, path, query, body);
    if (wealth) return wealth;
    const realEstate = routeRealEstate(method, path, query, body);
    if (realEstate) return realEstate;
    const exchanges = routeExchanges(method, path, query, body, { createCategory, createBudget, request: handleDemoRequest });
    if (exchanges) return exchanges;
    const filesResult = dispatchFiles(method, path, query, body);
    if (filesResult) return filesResult;
    const friends = dispatchFriends(method, path, query, body);
    if (friends) return friends;
    const recurring = dispatchRecurring(method, path, query, body);
    if (recurring) return recurring;
    if (path === '/api/accounts/shares/incoming' && method === 'GET') return ok({ items: [] });

    if (path === '/api/accounts' && method === 'GET') return ok({ items: db.accounts });
    if (path === '/api/accounts' && method === 'POST') return ok(createAccount(body as CreateAccountPayload));
    const accountId = match(path, '/api/accounts/:id');
    if (accountId && method === 'GET') return ok(findAccount(accountId.id));
    if (accountId && method === 'PUT') return ok(updateAccount(accountId.id, body as UpdateAccountPayload));
    if (accountId && method === 'DELETE') {
        removeAccount(accountId.id);
        return noContent();
    }
    const accountAction = match(path, '/api/accounts/:id/:action');
    if (accountAction && method === 'POST' && accountAction.action === 'primary') return ok(setPrimary(accountAction.id));
    if (accountAction && method === 'POST' && accountAction.action === 'family') {
        return ok(moveAccountToFamily(accountAction.id, body as { recurrences?: { publicId?: string; action?: string }[] } | null));
    }
    if (accountAction && method === 'POST' && accountAction.action === 'personal') return ok(returnAccount(accountAction.id));
    if (accountAction && method === 'POST' && (accountAction.action === 'archive' || accountAction.action === 'restore')) {
        return ok(setActive(accountAction.id, accountAction.action === 'restore'));
    }
    const balanceSnapshots = routeBalanceSnapshots(method, path, query, body);
    if (balanceSnapshots) return balanceSnapshots;
    if (path.includes('/shares') && method === 'GET') return ok({ items: [] });

    if (path === '/api/transactions' && method === 'GET') return ok(listTransactions(query));
    if (path === '/api/transactions' && method === 'POST') return ok(createTransaction(body as CreateTransactionPayload));
    const reimbursements = routeReimbursements(method, path, body);
    if (reimbursements) return reimbursements;
    if (path === '/api/transactions/receipt-suggestion' && method === 'POST')
        return ok(receiptSuggestion(body as Parameters<typeof receiptSuggestion>[0]));
    if (path === '/api/transactions/internal-transfers/detect' && method === 'POST') {
        const linked = detectInternalTransfers(demoDb());
        refreshBudgets(demoDb());
        return ok({ linked });
    }
    const internalTransferId = match(path, '/api/transactions/:id/internal-transfer');
    if (internalTransferId && method === 'GET') return ok(buildInternalTransfer(demoDb(), internalTransferId.id));
    if (internalTransferId && (method === 'POST' || method === 'DELETE')) {
        const result =
            method === 'POST'
                ? linkInternalTransfer(demoDb(), internalTransferId.id, (body as { counterpartPublicId: string }).counterpartPublicId)
                : unlinkInternalTransfer(demoDb(), internalTransferId.id);
        refreshBudgets(demoDb());
        return ok(result);
    }
    // ventilation (lot 3b) : réservée à un vrai compte
    if (match(path, '/api/transactions/:id/split')) locked();
    const txNatureId = match(path, '/api/transactions/:id/tax-nature');
    if (txNatureId && method === 'PUT') return ok(setTransactionTaxNature(txNatureId.id, body as SetTransactionTaxNaturePayload));
    const txId = match(path, '/api/transactions/:id');
    if (txId && method === 'GET') return ok(findTx(txId.id));
    if (txId && method === 'PUT') return ok(updateTransaction(txId.id, body as UpdateTransactionPayload));
    if (txId && method === 'DELETE') {
        removeTransaction(txId.id, query.get('unlockPeriod') === 'true');
        return noContent();
    }
    if (path.startsWith('/api/transactions/') && path.endsWith('/files') && method === 'GET') return ok({ items: [], totalCount: 0 });
    if (path.startsWith('/api/attachments/') && path.endsWith('/files') && method === 'GET') return ok({ items: [], totalCount: 0 });
    if (path.startsWith('/api/attachments/') && path.includes('/files')) throw new AppError('Les fichiers ne sont pas dans la démo.', 403);

    if (path === '/api/exchange-rates' && method === 'GET') {
        const base = query.get('base')?.trim().toUpperCase() || db.settings.defaultCurrency || 'CHF';
        return ok(demoExchangeRates(base, query.get('date'), localYmd(new Date())));
    }
    if (path === '/api/tax-natures/suggest' && method === 'GET') return ok({ taxNature: null });
    if (path === '/api/tax-natures/suggest-for-tier' && method === 'GET')
        return ok(demoTierNatureSuggestion(db, query.get('tierPublicId'), query.get('type')));
    // Pas de règles de catégorisation dans la démo : aucune suggestion.
    if (path === '/api/tax-natures/suggest-from-rules' && method === 'GET')
        return ok({ taxNature: null, rulePublicId: null, ruleName: null });
    if (path === '/api/insights/month' && method === 'GET')
        return ok(
            demoMonthInsights(
                db,
                query.get('month'),
                query.get('currency'),
                query.get('to'),
                db.settings.financialMonthStartDay,
                query.get('scope')
            )
        );
    if (path === '/api/forecasts/year' && method === 'GET') {
        return ok(demoYearForecast(db, query.get('year'), query.get('currency'), query.get('scope')));
    }
    if (path === '/api/insurance/lamal-comparison/context' && method === 'GET')
        return ok(demoLamalContext(db, query.get('year') ? Number(query.get('year')) : null, query.get('child') === 'true'));
    if (path === '/api/insurance/lamal-comparison' && method === 'POST') return ok(demoLamalCompare(body as LamalComparisonRequest));
    if (path === '/api/insurance/lamal-comparison/saved' && method === 'PUT') return ok(demoLamalSave(body as LamalComparisonRequest));
    if (path === '/api/insurance/lamal-comparison/saved' && method === 'DELETE') {
        demoLamalDeleteSaved(query.get('year') ? Number(query.get('year')) : null, query.get('child') === 'true');
        return noContent();
    }
    if (path === '/api/liabilities/repayment-simulation' && method === 'POST') return ok(demoRepaymentSimulation(body as RepaymentRequest));
    if (path === '/api/countries' && method === 'GET') return ok(demoCountries());
    if (path === '/api/search' && method === 'GET') return ok(demoSearch(query));
    const undo = match(path, '/api/undo/:id');
    if (undo && method === 'POST') return ok(undoDemoAction(undo.id));
    if (path === '/api/legal-parameters' && method === 'GET')
        return ok(demoLegalParameters(query.get('year') ? Number(query.get('year')) : null));
    if (path === '/api/compound-interest/simulate' && method === 'POST')
        return ok(demoCompoundSimulate(body as Parameters<typeof demoCompoundSimulate>[0]));
    if (path === '/api/compound-interest/goal' && method === 'POST')
        return ok(demoCompoundGoal(body as Parameters<typeof demoCompoundGoal>[0]));
    if (path === '/api/compound-interest/calculations' && method === 'GET') return ok(demoCompoundList());
    if (path === '/api/compound-interest/calculations' && method === 'POST')
        return ok(demoCompoundCreate(body as Parameters<typeof demoCompoundCreate>[0]));
    const compoundId = match(path, '/api/compound-interest/calculations/:id');
    if (compoundId && method === 'GET') return ok(demoCompoundGet(compoundId.id));
    if (compoundId && method === 'PUT') return ok(demoCompoundUpdate(compoundId.id, body as Parameters<typeof demoCompoundUpdate>[1]));
    if (compoundId && method === 'DELETE') {
        demoCompoundRemove(compoundId.id);
        return noContent();
    }
    if (path === '/api/retirement/simulate' && method === 'POST')
        return ok(demoRetirementSimulate(body as Parameters<typeof demoRetirementSimulate>[0]));
    if (path === '/api/retirement/pillar3a-balance' && method === 'GET') return ok(demoRetirementPillar3aBalance());
    if (path === '/api/retirement/profile' && method === 'GET') return ok(demoRetirementGet());
    if (path === '/api/retirement/profile' && method === 'PUT')
        return ok(demoRetirementSave(body as Parameters<typeof demoRetirementSave>[0]));
    if (path === '/api/retirement/profile' && method === 'DELETE') {
        demoRetirementRemove();
        return noContent();
    }
    if (path === '/api/categories' && method === 'GET') return ok(listCategories(query));
    if (path === '/api/categories' && method === 'POST') return ok(createCategory(body as CreateCategoryPayload));
    const categoryId = match(path, '/api/categories/:id');
    if (categoryId && method === 'GET') return ok(findCategory(categoryId.id));
    if (categoryId && method === 'PUT') return ok(updateCategory(categoryId.id, body as UpdateCategoryPayload));
    if (categoryId && method === 'DELETE') {
        removeCategory(categoryId.id);
        return noContent();
    }

    if (path === '/api/budgets' && method === 'GET') return ok(listBudgets(query));
    if (path === '/api/budgets' && method === 'POST') return ok(createBudget(body as CreateBudgetPayload));
    const budgetReturn = match(path, '/api/budgets/:id/personal');
    if (budgetReturn && method === 'POST') return ok(returnBudget(budgetReturn.id));
    const budgetId = match(path, '/api/budgets/:id');
    if (budgetId && method === 'GET') return ok(findBudget(budgetId.id));
    if (budgetId && method === 'PUT') return ok(updateBudget(budgetId.id, body as UpdateBudgetPayload));
    if (budgetId && method === 'DELETE') {
        db.budgets = db.budgets.filter((item) => item.publicId !== budgetId.id);
        return noContent();
    }

    if (path === '/api/savings-goals' && method === 'GET') return ok(listGoals(query));
    if (path === '/api/savings-goals' && method === 'POST') return ok(createGoal(body as CreateSavingsGoalPayload));
    const goalProjection = match(path, '/api/savings-goals/:id/projection');
    if (goalProjection && method === 'GET') return ok(demoSavingsProjection(findGoal(goalProjection.id), query));
    const goalReturn = match(path, '/api/savings-goals/:id/personal');
    if (goalReturn && method === 'POST') return ok(returnGoal(goalReturn.id));
    const goalId = match(path, '/api/savings-goals/:id');
    if (goalId && method === 'GET') return ok(findGoal(goalId.id));
    if (goalId && method === 'PUT') return ok(updateGoal(goalId.id, body as UpdateSavingsGoalPayload));
    if (goalId && method === 'DELETE') {
        db.goals = db.goals.filter((item) => item.publicId !== goalId.id);
        return noContent();
    }

    if (path === '/api/assets' && method === 'GET') return ok(listAssets(query));
    if (path === '/api/assets' && method === 'POST') return ok(assetResponse(createAsset(body as CreateAssetPayload)));
    const assetResult = dispatchAsset(method, path, query, body);
    if (assetResult) return assetResult;

    if (path === '/api/net-worth' && method === 'GET') {
        if (query.get('scope') === 'foyer' && db.family == null) notFound('Foyer introuvable.');
        return ok(netWorthOverview(query.get('scope')));
    }
    if (path === '/api/net-worth/snapshots' && method === 'GET') return ok({ items: netWorthSnapshots() });
    if (path === '/api/net-worth/snapshots' && method === 'POST') {
        const current = netWorthSnapshots().at(-1) ?? null;
        return ok(current);
    }

    const paymentAliases = match(path, '/api/payment-methods/:id/aliases');
    if (paymentAliases && method === 'GET') return ok(listAliases(paymentAliases.id));
    if (paymentAliases && method === 'POST') return ok(createAlias(paymentAliases.id, body as CreateAliasPayload));
    const paymentAlias = match(path, '/api/payment-methods/:id/aliases/:aliasId');
    if (paymentAlias && method === 'PUT') return ok(updateAlias(paymentAlias.id, paymentAlias.aliasId, body as UpdateAliasPayload));
    if (paymentAlias && method === 'DELETE') {
        removeAlias(paymentAlias.id, paymentAlias.aliasId);
        return noContent();
    }
    if (path === '/api/payment-methods' && method === 'GET') return ok(listPaymentMethods(query));
    if (path === '/api/payment-methods' && method === 'POST') return ok(createPaymentMethod(body as CreatePaymentMethodPayload));
    const paymentId = match(path, '/api/payment-methods/:id');
    if (paymentId && method === 'GET') return ok(findPaymentMethod(paymentId.id));
    if (paymentId && method === 'PUT') return ok(updatePaymentMethod(paymentId.id, body as UpdatePaymentMethodPayload));
    if (paymentId && method === 'DELETE') {
        removePaymentMethod(paymentId.id);
        return noContent();
    }

    if (path === '/api/categorization-rules' && method === 'GET') return ok(listRules());
    if (path === '/api/categorization-rules' && method === 'POST') return ok(createRule(body));
    const ruleId = match(path, '/api/categorization-rules/:id');
    if (ruleId && method === 'PUT') return ok(updateRule(ruleId.id, body));
    if (ruleId && method === 'DELETE') {
        removeRule(ruleId.id);
        return noContent();
    }
    if (path.startsWith('/api/categorization-rules')) locked();

    if (path === '/api/tags' && method === 'GET') return ok({ items: db.tags, totalCount: db.tags.length });
    if (path === '/api/tags' && method === 'POST') return ok(createTag(body as CreateTagPayload));
    const tagId = match(path, '/api/tags/:id');
    if (tagId && method === 'GET') return ok(findTag(tagId.id));
    if (tagId && method === 'PUT') return ok(updateTag(tagId.id, body as UpdateTagPayload));
    if (tagId && method === 'DELETE') {
        removeTag(tagId.id);
        return noContent();
    }

    const tierAliases = match(path, '/api/tiers/:id/aliases');
    if (tierAliases && method === 'GET') return ok(listAliases(tierAliases.id));
    if (tierAliases && method === 'POST') return ok(createAlias(tierAliases.id, body as CreateAliasPayload));
    const tierAlias = match(path, '/api/tiers/:id/aliases/:aliasId');
    if (tierAlias && method === 'PUT') return ok(updateAlias(tierAlias.id, tierAlias.aliasId, body as UpdateAliasPayload));
    if (tierAlias && method === 'DELETE') {
        removeAlias(tierAlias.id, tierAlias.aliasId);
        return noContent();
    }
    if (path === '/api/tiers' && method === 'GET') return ok(listTiers(query));
    if (path === '/api/tiers' && method === 'POST') return ok(createTier(body as CreateTierPayload));
    const tierId = match(path, '/api/tiers/:id');
    if (tierId && method === 'GET') return ok(findTier(tierId.id));
    if (tierId && method === 'PUT') return ok(updateTier(tierId.id, body as UpdateTierPayload));
    if (tierId && method === 'DELETE') {
        removeTier(tierId.id);
        return noContent();
    }

    if (path === '/api/banks/resolve' && method === 'GET') return ok(resolveBank(query.get('iban') ?? ''));
    if (path === '/api/banks' && method === 'GET') return ok(listBanks(query));
    const bankId = match(path, '/api/banks/:id');
    if (bankId && method === 'GET') {
        const bank = DEMO_BANKS.find((item) => item.publicId === bankId.id);
        if (!bank) notFound('Banque introuvable.');
        return ok(bank);
    }

    if (method === 'GET') {
        const parts = path.split('/').filter(Boolean);
        if (parts.length === 2) return ok(emptyPage(query));
        notFound();
    }
    if (method === 'DELETE') return noContent();
    locked();
}

function ok(body: unknown): DemoResult {
    return { status: 200, body };
}

function noContent(): DemoResult {
    return { status: 204, body: undefined };
}

function findAccount(id: string) {
    const item = demoDb().accounts.find((row) => row.publicId === id);
    if (!item) notFound('Compte introuvable.');
    return item;
}

function createAccount(body: CreateAccountPayload) {
    const db = demoDb();
    const initial = Number(body.initialBalance) || 0;
    if (body.isPrimary) db.accounts.forEach((item) => (item.isPrimary = false));
    const created = {
        publicId: body.publicId?.trim() || createPublicId(),
        name: body.name,
        type: body.type,
        currency: currencyOr(body.currency, 'CHF'),
        initialBalance: initial,
        currentBalance: initial,
        iban: body.iban ?? null,
        accountNumber: body.accountNumber ?? null,
        color: body.color ?? null,
        institutionTierPublicId: body.institutionTierPublicId ?? null,
        institutionName: null,
        bank: null,
        isPrimary: !!body.isPrimary || db.accounts.length === 0,
        isActive: true,
        createdAt: stamp(),
        updatedAt: null,
        isOwned: true,
        myRole: 'owner' as const,
        hiddenFields: [],
        // démo : Sacha est propriétaire du foyer, donc titulaire de ses comptes communs
        isFamily: body.family === true && db.family != null,
        familyCanManage: body.family === true && db.family != null
    };
    db.accounts.push(created);
    return created;
}

/** Démo : met un compte en commun. Chaque récurrence qui le retient est convertie ou détachée. */
function moveAccountToFamily(id: string, body: { recurrences?: { publicId?: string; action?: string }[] } | null) {
    const db = demoDb();
    const account = findAccount(id);
    if (!db.family) throw new AppError('Vous n’êtes membre d’aucun foyer.', 400);
    if (account.isFamily) throw new AppError('Ce compte est déjà un compte du foyer.', 400);
    if (account.isPrimary) throw new AppError('Impossible de mettre en commun le compte principal.', 400);
    const holding = [
        ...db.recurringExpenses.filter((item) => item.accountPublicId === id || item.targetAccountPublicId === id),
        ...db.recurringIncomes.filter((item) => item.accountPublicId === id)
    ];
    const choices = new Map((body?.recurrences ?? []).map((choice) => [choice.publicId ?? '', (choice.action ?? '').toLowerCase()]));
    const missing = holding.filter((item) => choices.get(item.publicId) !== 'convertir' && choices.get(item.publicId) !== 'detacher');
    if (missing.length) {
        throw new AppError(
            'Ce compte est retenu par des récurrences. Pour chacune, choisissez de la convertir au foyer ou de la détacher : ' +
                missing.map((item) => item.name).join(', ') +
                '.',
            400
        );
    }
    for (const item of holding) {
        if (choices.get(item.publicId) === 'convertir') item.isFamily = true;
        else if (item.accountPublicId === id) item.accountPublicId = '';
    }
    account.isFamily = true;
    account.familyCanManage = true;
    account.updatedAt = stamp();
    return account;
}

function updateAccount(id: string, body: UpdateAccountPayload) {
    const account = findAccount(id);
    account.name = body.name;
    account.accountNumber = body.accountNumber;
    account.color = body.color;
    if (body.type) account.type = body.type;
    if (body.currency) account.currency = currencyOr(body.currency, account.currency);
    if (body.iban !== undefined) account.iban = body.iban;
    if (body.initialBalance != null && account.initialBalance != null && account.currentBalance != null) {
        const delta = body.initialBalance - account.initialBalance;
        account.initialBalance = body.initialBalance;
        account.currentBalance = Math.round((account.currentBalance + delta) * 100) / 100;
    }
    account.updatedAt = stamp();
    return account;
}

function removeAccount(id: string) {
    const db = demoDb();
    if (db.transactions.some((tx) => tx.movements.some((move) => move.accountPublicId === id))) {
        throw new AppError('Ce compte a des transactions.', 400);
    }
    db.accounts = db.accounts.filter((item) => item.publicId !== id);
    db.balanceSnapshots = db.balanceSnapshots.filter((item) => item.accountPublicId !== id);
}

function setPrimary(id: string) {
    const db = demoDb();
    const account = findAccount(id);
    db.accounts.forEach((item) => (item.isPrimary = item.publicId === account.publicId));
    return account;
}

function setActive(id: string, active: boolean) {
    const account = findAccount(id);
    if (!active && account.isPrimary) throw new AppError('Le compte principal ne peut pas être archivé.', 400);
    account.isActive = active;
    account.updatedAt = stamp();
    return account;
}

function listTransactions(query: URLSearchParams) {
    let items = demoDb()
        .transactions.slice()
        .sort((a, b) => b.operationDate.localeCompare(a.operationDate) || b.publicId.localeCompare(a.publicId));
    const account = query.get('accountPublicId');
    const category = query.get('categoryPublicId');
    const tag = query.get('tagPublicId');
    const tier = query.get('tierPublicId');
    const recurringExpense = query.get('recurringExpensePublicId');
    const recurringIncome = query.get('recurringIncomePublicId');
    const asset = query.get('assetPublicId');
    const type = query.get('type');
    const from = query.get('from');
    const to = query.get('to');
    const search = searchWords(query.get('search') ?? '');
    if (account) items = items.filter((tx) => tx.movements.some((move) => move.accountPublicId === account));
    if (category) items = items.filter((tx) => tx.categoryPublicId === category);
    if (tag) items = items.filter((tx) => tx.tagPublicIds.includes(tag));
    if (tier) items = items.filter((tx) => tx.tierPublicId === tier);
    if (recurringExpense) items = items.filter((tx) => tx.recurringExpensePublicId === recurringExpense);
    if (recurringIncome) items = items.filter((tx) => tx.recurringIncomePublicId === recurringIncome);
    if (asset) items = items.filter((tx) => tx.assetPublicId === asset);
    if (type) items = items.filter((tx) => tx.type === type);
    if (from) items = items.filter((tx) => tx.operationDate >= from);
    if (to) items = items.filter((tx) => tx.operationDate <= to);
    if (search.length) items = items.filter((tx) => matchesSearchWords(transactionSearchTarget(tx), search));
    // filtres appliqués par l'API avant la pagination (C-F4)
    const minAmount = query.get('minAmount');
    const maxAmount = query.get('maxAmount');
    if (minAmount != null || maxAmount != null) {
        const min = minAmount != null ? Math.abs(Number(minAmount)) : null;
        const max = maxAmount != null ? Math.abs(Number(maxAmount)) : null;
        items = items.filter(
            (tx) => tx.amount != null && (min == null || Math.abs(tx.amount) >= min) && (max == null || Math.abs(tx.amount) <= max)
        );
    }
    const paymentMethod = query.get('paymentMethodPublicId');
    if (paymentMethod) items = items.filter((tx) => tx.paymentMethodPublicId === paymentMethod);
    const goal = query.get('savingsGoalPublicId');
    if (goal) items = items.filter((tx) => tx.savingsGoalPublicId === goal);
    const budgetId = query.get('budgetPublicId');
    if (budgetId) {
        const db = demoDb();
        const budget = db.budgets.find((row) => row.publicId === budgetId) ?? notFound('Budget introuvable.');
        const { inScope, inCategory } = budgetMatchers(db, budget);
        const out = query.get('budgetScope') === 'out';
        // « out » : dépenses de la période qu'on peut ajouter à un budget personnel catégorisé
        const canAdd = !!budget.categoryPublicId;
        items = items.filter(
            (tx) =>
                tx.type === 'depense' && inScope(tx) && (out ? canAdd && !inCategory(tx.categoryPublicId) : inCategory(tx.categoryPublicId))
        );
    }
    const sort = query.get('sort');
    if (isTransactionSort(sort)) items = sortTransactions(items, sort);
    return pageOf(items, query);
}

function createTransaction(body: CreateTransactionPayload) {
    const db = demoDb();
    const source = findAccount(body.accountPublicId);
    const target = body.type === 'transfert' && body.counterpartyAccountPublicId ? findAccount(body.counterpartyAccountPublicId) : null;
    const exchange = resolveDemoExchange(source, target, body.amount, body);
    const tx: Transaction = {
        publicId: createPublicId(),
        type: body.type,
        status: 'validee',
        source: 'manuelle',
        recurringExpensePublicId: null,
        recurringIncomePublicId: null,
        duePublicId: null,
        duePlannedAmount: null,
        label: body.label,
        amount: body.amount,
        currency: source.currency,
        exchange,
        operationDate: body.operationDate,
        valueDate: body.valueDate ?? body.operationDate,
        paymentMethodPublicId: body.paymentMethodPublicId ?? null,
        categoryPublicId: categoryInPlan(body.categoryPublicId, source.isFamily === true)?.publicId ?? null,
        tierPublicId: tierInPlan(body.tierPublicId, source.isFamily === true)?.publicId ?? null,
        createdByUserPublicId: DEMO_USER_PUBLIC_ID,
        createdByDisplayName: 'Sacha Démo',
        createdByPhotoUrl: null,
        createdAt: stamp(),
        updatedAt: null,
        movements: buildMovements(
            body.type,
            body.accountPublicId,
            body.amount,
            body.counterpartyAccountPublicId,
            exchange?.counterpartyAmount
        ),
        files: [],
        savingsGoalPublicId: body.savingsGoalPublicId ?? null,
        tagPublicIds: body.tagPublicIds ?? [],
        assetPublicId: body.assetPublicId ?? null
    };
    releaseLockedPeriods(db, touchesOf(tx, tx.operationDate), [], body.unlockPeriod);
    db.transactions.unshift(tx);
    applyMovement(tx, 1);
    linkRecurrence(db, tx, body);
    refreshBudgets(db);
    refreshGoals(db);
    return tx;
}

function findTx(id: string) {
    const item = demoDb().transactions.find((row) => row.publicId === id);
    if (!item) notFound('Transaction introuvable.');
    return item;
}

function setTransactionTaxNature(id: string, body: SetTransactionTaxNaturePayload) {
    const tx = findTx(id);
    const nature = body.taxNature?.trim() || null;
    if (nature) {
        tx.taxNature = nature;
        tx.taxNatureStatus = 'confirmee';
        tx.taxBeneficiary = nature === 'childcare' ? body.beneficiary?.trim() || null : null;
    } else if (body.dismissed) {
        tx.taxNature = null;
        tx.taxNatureStatus = 'ecartee';
        tx.taxBeneficiary = null;
    } else {
        tx.taxNature = null;
        tx.taxNatureStatus = null;
        tx.taxBeneficiary = null;
    }
    return { publicId: tx.publicId, taxNature: tx.taxNature, taxNatureStatus: tx.taxNatureStatus, beneficiary: tx.taxBeneficiary ?? null };
}

function updateTransaction(id: string, body: UpdateTransactionPayload) {
    const db = demoDb();
    const tx = findTx(id);
    const accountId = tx.movements[0]?.accountPublicId ?? '';
    const counterparty = tx.type === 'transfert' ? tx.movements[1]?.accountPublicId : null;
    const source = findAccount(accountId);
    const category = categoryInPlan(body.categoryPublicId, source.isFamily === true);
    const tier = tierInPlan(body.tierPublicId, source.isFamily === true);
    const exchange = resolveDemoExchange(source, counterparty ? findAccount(counterparty) : null, body.amount, body);
    const movements =
        tx.type === 'transfert' && !counterparty
            ? // part d'un virement dont l'autre compte est resté au foyer
              [{ accountPublicId: accountId, amount: body.amount, sens: tx.movements[0].sens }]
            : buildMovements(tx.type, accountId, body.amount, counterparty, exchange?.counterpartyAmount);
    const moved = tx.operationDate !== body.operationDate || movements.some((move, i) => move.amount !== tx.movements[i]?.amount);
    if (moved) {
        const touches = [...touchesOf(tx, tx.operationDate), ...touchesOf({ movements }, body.operationDate)];
        releaseLockedPeriods(db, touches, [], body.unlockPeriod);
    }
    applyMovement(tx, -1);
    tx.label = body.label;
    tx.amount = body.amount;
    tx.exchange = exchange;
    tx.operationDate = body.operationDate;
    tx.valueDate = body.valueDate;
    tx.paymentMethodPublicId = body.paymentMethodPublicId;
    tx.categoryPublicId = category?.publicId ?? null;
    tx.tierPublicId = tier?.publicId ?? null;
    linkRecurrence(db, tx, body);
    tx.savingsGoalPublicId = body.savingsGoalPublicId;
    tx.assetPublicId = body.assetPublicId;
    tx.tagPublicIds = body.tagPublicIds ?? [];
    // date ou montant changé : l'opération n'est plus celle vue sur le relevé, son pointage tombe
    if (moved) {
        tx.movements = movements.map((move, i) => ({
            ...move,
            bankReference: (tx.movements[i] as DemoMovement | undefined)?.bankReference
        }));
    }
    tx.updatedAt = stamp();
    applyMovement(tx, 1);
    refreshBudgets(db);
    refreshGoals(db);
    return tx;
}

function removeTransaction(id: string, unlockPeriod: boolean) {
    const db = demoDb();
    const tx = findTx(id);
    releaseLockedPeriods(db, touchesOf(tx, tx.operationDate), [], unlockPeriod);
    applyMovement(tx, -1);
    reopenDueOf(db, tx);
    db.transactions = db.transactions.filter((item) => item.publicId !== id);
    refreshBudgets(db);
    refreshGoals(db);
}

function dispatchFiles(method: string, path: string, query: URLSearchParams, body: unknown): DemoResult | null {
    if (path === '/api/files/usage' && method === 'GET') return ok(demoFileUsage());
    if (path === '/api/files/changes' && method === 'GET') {
        return ok({
            items: demoDb().files.filter((file) => file.isFamily !== true),
            deletedPublicIds: [],
            serverTime: new Date().toISOString()
        });
    }
    if (path === '/api/files' && method === 'GET') {
        const foyer = query.get('scope') === 'foyer';
        const items = demoDb().files.filter((file) => (foyer ? file.isFamily === true : file.isFamily !== true));
        return ok(pageOf(items, query));
    }
    if (path === '/api/files' && method === 'POST') {
        const form = typeof FormData !== 'undefined' && body instanceof FormData ? body : null;
        const preferred = form ? form.get('publicId') : null;
        const family = form?.get('family') === 'true';
        return ok(uploadDemoFile(readUploadedFile(body), typeof preferred === 'string' ? preferred : null, family));
    }
    // la démo n'a pas de Coffre : rien à ouvrir pour le foyer
    if (path === '/api/files/to-open' && method === 'GET') return ok({ publicIds: [] });
    const content = match(path, '/api/files/:id/content');
    if (content && method === 'GET') return ok(demoFileContent(content.id));
    if (content && method === 'DELETE') {
        const file = findDemoFile(content.id);
        delete demoDb().fileBlobs[content.id];
        file.contentLocation = 'local_only';
        file.updatedAt = new Date().toISOString();
        return ok(file);
    }
    const fileId = match(path, '/api/files/:id');
    if (fileId && method === 'GET') return ok(findDemoFile(fileId.id));
    if (fileId && method === 'PATCH') return ok(updateDemoFile(fileId.id, (body ?? {}) as UpdateFileRequest));
    if (fileId && method === 'DELETE') {
        removeDemoFile(fileId.id);
        return noContent();
    }
    if (!path.startsWith('/api/files')) return null;
    if (method === 'GET') return ok(emptyPage(query));
    locked();
}

function people(): DemoFriend[] {
    return demoDb().friendsDirectory;
}

function findPersonByFriendship(id: string): DemoFriend {
    const person = people().find((item) => item.friendshipPublicId === id);
    if (!person) notFound('Relation introuvable.');
    return person;
}

function findPersonByUser(id: string): DemoFriend {
    const person = people().find((item) => item.userPublicId === id);
    if (!person) notFound('Utilisateur introuvable.');
    return person;
}

function dispatchFriends(method: string, path: string, query: URLSearchParams, body: unknown): DemoResult | null {
    if (path === '/api/friends/requests/incoming' && method === 'GET') {
        return ok(
            pageOf(
                people()
                    .filter((item) => item.status === 'pending' && item.direction === 'incoming')
                    .map(toRequestItem),
                query
            )
        );
    }
    if (path === '/api/friends/requests/outgoing' && method === 'GET') {
        return ok(
            pageOf(
                people()
                    .filter((item) => item.status === 'pending' && item.direction === 'outgoing')
                    .map(toRequestItem),
                query
            )
        );
    }
    if (path === '/api/friends/blocked' && method === 'GET') {
        return ok(
            pageOf(
                people()
                    .filter((item) => item.status === 'blocked')
                    .map(toBlockedItem),
                query
            )
        );
    }
    if (path === '/api/friends/search' && method === 'GET') {
        const q = query.get('q') ?? '';
        const items = people()
            .filter((item) => matchesFriendSearch(item, q))
            .map(toSearchItem);
        return ok(pageOf(items, query));
    }
    if (path === '/api/friends/requests' && method === 'POST') return ok(sendFriendRequest(body));
    const requestAction = match(path, '/api/friends/requests/:id/:action');
    if (requestAction && method === 'POST') return ok(actOnRequest(requestAction.id, requestAction.action));
    const block = match(path, '/api/friends/:id/block');
    if (block && method === 'POST') {
        blockPerson(block.id);
        return noContent();
    }
    if (block && method === 'DELETE') {
        unblockPerson(block.id);
        return noContent();
    }
    if (path === '/api/friends' && method === 'GET') {
        return ok(
            pageOf(
                people()
                    .filter((item) => item.status === 'accepted')
                    .map(toFriendItem),
                query
            )
        );
    }
    const friendId = match(path, '/api/friends/:id');
    if (friendId && method === 'PATCH') return ok(renameFriend(friendId.id, body));
    if (friendId && method === 'DELETE') {
        removeFriend(friendId.id);
        return noContent();
    }
    if (!path.startsWith('/api/friends')) return null;
    if (method === 'GET') return ok(emptyPage(query));
    locked();
}

function sendFriendRequest(body: unknown) {
    const recipientPublicId = body && typeof body === 'object' && 'recipientPublicId' in body ? String(body.recipientPublicId) : '';
    const message = body && typeof body === 'object' && 'message' in body && typeof body.message === 'string' ? body.message : null;
    const person = findPersonByUser(recipientPublicId);
    if (person.status === 'accepted' || person.status === 'blocked') {
        throw new AppError('Demande impossible.', 400);
    }
    person.status = 'pending';
    person.direction = 'outgoing';
    person.friendshipPublicId = person.friendshipPublicId ?? createPublicId();
    person.message = message;
    person.requestedAt = new Date().toISOString();
    person.respondedAt = null;
    return toRequestItem(person);
}

function actOnRequest(friendshipPublicId: string, action: string) {
    const person = findPersonByFriendship(friendshipPublicId);
    if (action === 'accept') {
        person.status = 'accepted';
        person.direction = null;
        person.friendsSince = new Date().toISOString();
        person.respondedAt = person.friendsSince;
        return undefined;
    }
    if (action === 'refuse' || action === 'cancel') {
        person.status = null;
        person.direction = null;
        person.message = null;
        person.friendshipPublicId = null;
        person.respondedAt = new Date().toISOString();
        return undefined;
    }
    locked();
}

function renameFriend(friendshipPublicId: string, body: unknown) {
    const person = findPersonByFriendship(friendshipPublicId);
    const nickname = body && typeof body === 'object' && 'nickname' in body ? body.nickname : null;
    person.nickname = typeof nickname === 'string' && nickname.trim() ? nickname.trim() : null;
    return toFriendItem(person);
}

function removeFriend(friendshipPublicId: string) {
    const person = findPersonByFriendship(friendshipPublicId);
    person.status = null;
    person.direction = null;
    person.nickname = null;
    person.friendsSince = null;
    person.friendshipPublicId = null;
}

function blockPerson(userPublicId: string) {
    const person = findPersonByUser(userPublicId);
    person.status = 'blocked';
    person.direction = null;
    person.blockedAt = new Date().toISOString();
    person.friendshipPublicId = person.friendshipPublicId ?? createPublicId();
}

function unblockPerson(userPublicId: string) {
    const person = findPersonByUser(userPublicId);
    if (person.status !== 'blocked') notFound('Utilisateur introuvable.');
    person.status = null;
    person.blockedAt = null;
    person.friendshipPublicId = null;
}

function dispatchRecurring(method: string, path: string, query: URLSearchParams, body: unknown): DemoResult | null {
    if (path === '/api/recurring-suggestions' && method === 'GET') return ok({ items: [], totalCount: 0 });
    if (path === '/api/recurring-suggestions/scan' && method === 'POST') return ok({ items: [], totalCount: 0 });
    if (path.startsWith('/api/recurring-') && path.includes('/files')) {
        if (method === 'GET') return ok({ items: [], totalCount: 0 });
        if (method === 'DELETE') return noContent();
        throw new AppError('Les fichiers ne sont pas dans la démo.', 403);
    }

    const expenseDueAction = match(path, '/api/recurring-expenses/:id/dues/:dueId/:action');
    if (expenseDueAction && method === 'POST')
        return ok(settleDue('expense', expenseDueAction.id, expenseDueAction.dueId, expenseDueAction.action, body));
    const expenseDues = match(path, '/api/recurring-expenses/:id/dues');
    if (expenseDues && method === 'GET') return ok(listDues('expense', expenseDues.id, query));
    if (path === '/api/recurring-expenses' && method === 'GET') return ok(listExpenses(query));
    if (path === '/api/recurring-expenses' && method === 'POST') return ok(createExpense(body as CreateRecurringExpensePayload));
    const expenseId = match(path, '/api/recurring-expenses/:id');
    if (expenseId && method === 'GET') return ok(findExpense(expenseId.id));
    if (expenseId && method === 'PUT') return ok(updateExpense(expenseId.id, body as CreateRecurringExpensePayload));
    if (expenseId && method === 'DELETE') {
        removeExpense(expenseId.id);
        return noContent();
    }

    const incomeDueAction = match(path, '/api/recurring-incomes/:id/dues/:dueId/:action');
    if (incomeDueAction && method === 'POST')
        return ok(settleDue('income', incomeDueAction.id, incomeDueAction.dueId, incomeDueAction.action, body));
    const incomeDues = match(path, '/api/recurring-incomes/:id/dues');
    if (incomeDues && method === 'GET') return ok(listDues('income', incomeDues.id, query));
    if (path === '/api/recurring-incomes' && method === 'GET') return ok(listIncomes(query));
    if (path === '/api/recurring-incomes' && method === 'POST') return ok(createIncome(body as CreateRecurringIncomePayload));
    const incomeId = match(path, '/api/recurring-incomes/:id');
    if (incomeId && method === 'GET') return ok(findIncome(incomeId.id));
    if (incomeId && method === 'PUT') return ok(updateIncome(incomeId.id, body as CreateRecurringIncomePayload));
    if (incomeId && method === 'DELETE') {
        removeIncome(incomeId.id);
        return noContent();
    }

    if (!path.startsWith('/api/recurring-')) return null;
    if (method === 'GET') return ok(emptyPage(query));
    if (method === 'DELETE') return noContent();
    locked();
}

function duesInRange(dues: RecurringDue[], query: URLSearchParams) {
    const from = query.get('from');
    const to = query.get('to');
    const status = query.get('status');
    return dues.filter((due) => {
        if (from && due.scheduledAt < from) return false;
        if (to && due.scheduledAt > to) return false;
        if (status && due.status !== status) return false;
        return true;
    });
}

function listExpenses(query: URLSearchParams) {
    const db = demoDb();
    const active = query.get('isActive');
    const account = query.get('accountPublicId');
    const items = db.recurringExpenses.filter((item) => {
        if (active === 'true' && !item.isActive) return false;
        if (active === 'false' && item.isActive) return false;
        if (account && item.accountPublicId !== account) return false;
        const dues = db.expenseDues[item.publicId] ?? [];
        if ((query.get('from') || query.get('to')) && !duesInRange(dues, query).length) return false;
        return true;
    });
    // prochaine échéance et suivi (lot 3e) à jour, comme la réponse de l'API
    for (const item of items) refreshExpenseUpcoming(item, db.expenseDues[item.publicId] ?? []);
    return pageOf(items, query);
}

function findExpense(id: string) {
    const item = demoDb().recurringExpenses.find((row) => row.publicId === id);
    if (!item) notFound('Charge récurrente introuvable.');
    refreshExpenseUpcoming(item, demoDb().expenseDues[id] ?? []);
    return item;
}

function assertRecurrenceAccount(family: boolean, accountPublicId: string) {
    const account = demoDb().accounts.find((row) => row.publicId === accountPublicId);
    if (!account) return;
    if (family && !demoDb().family) throw new AppError('Vous n’êtes membre d’aucun foyer.', 400);
    if (family && account.isFamily !== true) throw new AppError('Une récurrence du foyer exige un compte du foyer.', 400);
    if (!family && account.isFamily === true) throw new AppError('Une récurrence personnelle ne peut pas viser un compte du foyer.', 400);
}

/** Une récurrence est dans la devise de son compte. */
function accountCurrency(accountPublicId: string): string {
    return demoDb().accounts.find((row) => row.publicId === accountPublicId)?.currency ?? 'CHF';
}

function createExpense(body: CreateRecurringExpensePayload) {
    const db = demoDb();
    assertRecurrenceAccount(body.family === true && db.family != null, body.accountPublicId);
    const family = body.family === true && db.family != null;
    const created = expenseFromPayload(createPublicId(), { ...body, family }, accountCurrency(body.accountPublicId));
    const dues = duesFromExpense(created);
    // Facture lue : la référence de paiement va sur la première échéance (comme l'API).
    const first = body.paymentReference ? dues.find((due) => due.scheduledAt === created.startDate) : undefined;
    if (first) first.paymentReference = body.paymentReference;
    db.expenseDues[created.publicId] = dues;
    refreshExpenseUpcoming(created, dues);
    db.recurringExpenses.unshift(created);
    return created;
}

function updateExpense(id: string, body: CreateRecurringExpensePayload) {
    const current = findExpense(id);
    assertRecurrenceAccount(current.isFamily === true, body.accountPublicId);
    const known = demoDb().expenseDues[id] ?? [];
    const next = expenseFromPayload(id, { ...body, family: current.isFamily === true }, accountCurrency(body.accountPublicId));
    const moved =
        current.accountPublicId !== next.accountPublicId ||
        (current.targetAccountPublicId ?? null) !== (next.targetAccountPublicId ?? null) ||
        (current.expenseType === 'virement') !== (next.expenseType === 'virement');
    if (moved && known.some((due) => due.transactionPublicId)) {
        throw new AppError(
            "Les comptes d'une charge récurrente, et le fait qu'elle soit un virement, ne peuvent plus être modifiés après une échéance payée.",
            400
        );
    }
    if (current.currency !== next.currency && demoDb().liabilities.some((row) => row.recurringExpensePublicId === id)) {
        throw new AppError(`Cette charge rembourse un passif en ${current.currency} : choisissez un compte dans cette devise.`, 400);
    }
    next.createdAt = current.createdAt;
    next.updatedAt = stamp();
    // Un PUT sans fiche conserve la fiche existante (comme l'API) tant que la charge reste une assurance.
    if (body.expenseType === 'assurance' && !body.insurance) next.insurance = current.insurance ?? null;
    const dues = duesFromExpense(next, known);
    demoDb().expenseDues[id] = dues;
    refreshExpenseUpcoming(next, dues);
    const index = demoDb().recurringExpenses.findIndex((item) => item.publicId === id);
    demoDb().recurringExpenses[index] = next;
    return next;
}

function removeExpense(id: string) {
    findExpense(id);
    const db = demoDb();
    detachExpense(id);
    db.recurringExpenses = db.recurringExpenses.filter((item) => item.publicId !== id);
    delete db.expenseDues[id];
}

function listIncomes(query: URLSearchParams) {
    const db = demoDb();
    const active = query.get('isActive');
    const account = query.get('accountPublicId');
    const items = db.recurringIncomes.filter((item) => {
        if (active === 'true' && !item.isActive) return false;
        if (active === 'false' && item.isActive) return false;
        if (account && item.accountPublicId !== account) return false;
        const dues = db.incomeDues[item.publicId] ?? [];
        if ((query.get('from') || query.get('to')) && !duesInRange(dues, query).length) return false;
        return true;
    });
    for (const item of items) refreshIncomeUpcoming(item, db.incomeDues[item.publicId] ?? []);
    return pageOf(items, query);
}

function findIncome(id: string) {
    const item = demoDb().recurringIncomes.find((row) => row.publicId === id);
    if (!item) notFound('Revenu récurrent introuvable.');
    refreshIncomeUpcoming(item, demoDb().incomeDues[id] ?? []);
    return item;
}

function createIncome(body: CreateRecurringIncomePayload) {
    const db = demoDb();
    const family = body.family === true && db.family != null;
    assertRecurrenceAccount(family, body.accountPublicId);
    const created = incomeFromPayload(createPublicId(), { ...body, family }, accountCurrency(body.accountPublicId));
    const dues = duesFromIncome(created);
    db.incomeDues[created.publicId] = dues;
    refreshIncomeUpcoming(created, dues);
    db.recurringIncomes.unshift(created);
    return created;
}

function updateIncome(id: string, body: CreateRecurringIncomePayload) {
    const current = findIncome(id);
    assertRecurrenceAccount(current.isFamily === true, body.accountPublicId);
    const known = demoDb().incomeDues[id] ?? [];
    if (current.accountPublicId !== body.accountPublicId && known.some((due) => due.transactionPublicId)) {
        throw new AppError("Le compte d'un revenu récurrent ne peut plus être modifié après une échéance encaissée.", 400);
    }
    const next = incomeFromPayload(id, { ...body, family: current.isFamily === true }, accountCurrency(body.accountPublicId));
    next.createdAt = current.createdAt;
    next.updatedAt = stamp();
    const dues = duesFromIncome(next, known);
    demoDb().incomeDues[id] = dues;
    refreshIncomeUpcoming(next, dues);
    const index = demoDb().recurringIncomes.findIndex((item) => item.publicId === id);
    demoDb().recurringIncomes[index] = next;
    return next;
}

function removeIncome(id: string) {
    findIncome(id);
    const db = demoDb();
    db.recurringIncomes = db.recurringIncomes.filter((item) => item.publicId !== id);
    delete db.incomeDues[id];
}

function listDues(kind: RecurringKind, id: string, query: URLSearchParams) {
    if (kind === 'expense') findExpense(id);
    else findIncome(id);
    const dues = duesInRange(duesOf(demoDb(), kind)[id] ?? [], query);
    // les plus récentes d'abord : la page d'une longue série ne s'arrête pas aux plus anciennes
    if (query.get('order') === 'desc') dues.reverse();
    return pageOf(dues, query);
}

function settleDue(kind: RecurringKind, id: string, dueId: string, action: string, body: unknown) {
    const due = duesOf(demoDb(), kind)[id]?.find((item) => item.publicId === dueId);
    if (!due) notFound('Échéance introuvable.');
    if (action === 'skip') {
        if (!isOpenDue(due)) throw new AppError('Cette échéance ne peut plus être ignorée.', 400);
        due.status = kind === 'expense' ? 'canceled' : 'annule';
    } else if (action === 'confirm') {
        if (!isOpenDue(due)) throw new AppError('Cette échéance ne peut plus être confirmée.', 400);
        confirmDue(kind, id, due, (body ?? {}) as ConfirmDueBody);
    } else {
        locked();
    }
    if (kind === 'expense') findExpense(id);
    else findIncome(id);
    return due;
}

/** Confirmer crée l'opération, sur le compte de la récurrence (ou entre les deux comptes d'un virement permanent). */
function confirmDue(kind: RecurringKind, id: string, due: DemoDue, body: ConfirmDueBody) {
    const expense = kind === 'expense' ? findExpense(id) : null;
    const template = expense ?? findIncome(id);
    const target = expense?.expenseType === 'virement' ? expense.targetAccountPublicId : null;
    const tx = createTransaction({
        type: kind === 'income' ? 'revenu' : target ? 'transfert' : 'depense',
        label: template.name,
        amount: body.amount ?? due.plannedAmount,
        operationDate: body.paymentDate ?? localYmd(new Date()),
        accountPublicId: template.accountPublicId,
        counterpartyAccountPublicId: target ?? undefined,
        paymentMethodPublicId: body.paymentMethodPublicId ?? template.paymentMethodPublicId ?? undefined,
        categoryPublicId: template.categoryPublicId ?? undefined,
        tierPublicId: template.tierPublicId ?? undefined,
        tagPublicIds: expense?.tagPublicIds,
        assetPublicId: expense ? undefined : rentedAssetOf(id),
        unlockPeriod: body.unlockPeriod
    });
    settleDueWith(kind, id, due, tx);
    due.notes = body.notes?.trim() || due.notes;
}

function listTiers(query: URLSearchParams) {
    const db = demoDb();
    const isBank = query.get('isBank');
    const nature = query.get('nature');
    const role = query.get('role');
    const search = query.get('search')?.trim().toLowerCase();
    let items = db.tiers.slice();
    if (isBank === 'true') items = items.filter((item) => item.roles.includes('banque'));
    if (isBank === 'false') items = items.filter((item) => !item.roles.includes('banque'));
    if (nature) items = items.filter((item) => item.nature === nature);
    if (role) items = items.filter((item) => item.roles.includes(role as (typeof item.roles)[number]));
    if (search) items = items.filter((item) => item.name.toLowerCase().includes(search));
    return pageOf(items, query);
}

function findTier(id: string) {
    const item = demoDb().tiers.find((row) => row.publicId === id);
    if (!item) notFound('Tiers introuvable.');
    return item;
}

function bankFromPayload(bank: TierBankPayload | null) {
    if (!bank) return null;
    if ('bankPublicId' in bank) {
        const found = DEMO_BANKS.find((item) => item.publicId === bank.bankPublicId);
        return {
            bankPublicId: bank.bankPublicId,
            bankName: found?.name ?? null,
            bic: found?.bic ?? null,
            iid: found?.iid ?? null,
            countryCode: found?.countryCode ?? null
        };
    }
    return { bankPublicId: null, bankName: null, bic: bank.bic, iid: bank.iid, countryCode: 'CH' as const };
}

function listRules() {
    const items = demoDb().categorizationRules;
    return { items, totalCount: items.length };
}

function ruleFrom(body: unknown, current?: CategorizationRule): CategorizationRule {
    const raw = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const name = String(raw.name ?? current?.name ?? '').trim();
    const labelContains = String(raw.labelContains ?? current?.labelContains ?? '').trim();
    if (!name || !labelContains) throw new AppError('Le nom et le texte sont requis.', 400);
    /** Absent : la valeur reste ; `null` : elle est effacée. */
    const kept = <Value>(key: string, before: Value | null | undefined, read: (value: unknown) => Value): Value | null =>
        raw[key] === undefined ? (before ?? null) : raw[key] === null ? null : read(raw[key]);
    const sens = raw.sens === 'debit' || raw.sens === 'credit' || raw.sens === 'tous' ? raw.sens : (current?.sens ?? 'tous');
    return {
        publicId: current?.publicId ?? createPublicId(),
        name,
        labelContains,
        minAmount: kept('minAmount', current?.minAmount, Number),
        maxAmount: kept('maxAmount', current?.maxAmount, Number),
        sens: sens as CategorizationRuleSens,
        categoryPublicId: kept('categoryPublicId', current?.categoryPublicId, String),
        tierPublicId: kept('tierPublicId', current?.tierPublicId, String),
        taxNature: kept('taxNature', current?.taxNature, String),
        priority: raw.priority == null ? (current?.priority ?? 0) : Number(raw.priority) || 0,
        isActive: raw.isActive == null ? (current?.isActive ?? true) : raw.isActive !== false,
        isFamily: current?.isFamily ?? (raw.family === true && demoDb().family != null),
        createdAt: current?.createdAt ?? stamp(),
        updatedAt: stamp()
    };
}

function createRule(body: unknown) {
    const created = ruleFrom(body);
    demoDb().categorizationRules.unshift(created);
    return created;
}

function updateRule(id: string, body: unknown) {
    const rules = demoDb().categorizationRules;
    const index = rules.findIndex((item) => item.publicId === id);
    if (index < 0) notFound('Règle introuvable.');
    const next = ruleFrom(body, rules[index]);
    rules[index] = next;
    return next;
}

function removeRule(id: string) {
    const rules = demoDb().categorizationRules;
    if (!rules.some((item) => item.publicId === id)) notFound('Règle introuvable.');
    demoDb().categorizationRules = rules.filter((item) => item.publicId !== id);
}

function findTag(id: string) {
    return demoDb().tags.find((item) => item.publicId === id) ?? notFound('Tag introuvable.');
}

function tagName(raw: string, exceptId: string | null = null) {
    const name = raw.trim();
    if (!name) throw new AppError('Le nom du tag est obligatoire.', 400);
    const taken = demoDb().tags.some((item) => item.publicId !== exceptId && item.name.toLowerCase() === name.toLowerCase());
    if (taken) throw new AppError('Un tag porte déjà ce nom.', 400);
    return name;
}

function createTag(body: CreateTagPayload) {
    const created = {
        publicId: createPublicId(),
        name: tagName(body.name),
        color: body.color ?? null,
        transactionCount: 0,
        recurringExpenseCount: 0,
        createdAt: stamp(),
        updatedAt: null
    };
    demoDb().tags.push(created);
    return created;
}

function updateTag(id: string, body: UpdateTagPayload) {
    const item = findTag(id);
    item.name = tagName(body.name, id);
    item.color = body.color;
    item.updatedAt = stamp();
    return item;
}

/** Comme l'API : le tag est aussi retiré de ce qui le portait. */
function removeTag(id: string) {
    const db = demoDb();
    findTag(id);
    for (const item of [...db.transactions, ...db.recurringExpenses]) {
        item.tagPublicIds = item.tagPublicIds.filter((tag) => tag !== id);
    }
    db.tags = db.tags.filter((item) => item.publicId !== id);
}

function createTier(body: CreateTierPayload) {
    const created = {
        publicId: body.publicId?.trim() || createPublicId(),
        name: body.name,
        nature: body.nature,
        email: body.email,
        phone: body.phone,
        website: body.website,
        iban: body.iban ?? null,
        notes: body.notes,
        roles: body.roles ?? [],
        person: body.person,
        company: body.company,
        organization: body.organization,
        bank: bankFromPayload(body.bank),
        donationEligible: body.donationEligible === true,
        isFamily: body.family === true && demoDb().family != null,
        createdAt: stamp(),
        updatedAt: null
    };
    demoDb().tiers.unshift(created);
    return created;
}

function updateTier(id: string, body: UpdateTierPayload) {
    const item = findTier(id);
    item.name = body.name;
    item.nature = body.nature;
    item.email = body.email;
    item.phone = body.phone;
    item.website = body.website;
    item.iban = body.iban ?? null;
    item.notes = body.notes;
    item.roles = body.roles ?? [];
    item.person = body.person;
    item.company = body.company;
    item.organization = body.organization;
    item.donationEligible = body.donationEligible ?? item.donationEligible ?? false;
    item.bank = bankFromPayload(body.bank);
    item.updatedAt = stamp();
    return item;
}

function removeTier(id: string) {
    const db = demoDb();
    findTier(id);
    const used =
        db.transactions.some((tx) => tx.tierPublicId === id) || db.accounts.some((account) => account.institutionTierPublicId === id);
    if (used) throw new AppError('Ce tiers est utilisé par un compte ou une transaction.', 400);
    if (db.contracts.some((contract) => contract.tierPublicId === id)) {
        throw new AppError('Impossible de supprimer un tier lié à un contrat. Déliez-le d’abord.', 400);
    }
    db.tiers = db.tiers.filter((item) => item.publicId !== id);
    delete db.aliases[id];
}

function listPaymentMethods(query: URLSearchParams) {
    const accountPublicId = query.get('accountPublicId');
    const items = demoDb().paymentMethods.filter((item) => !accountPublicId || item.accountPublicId === accountPublicId);
    return pageOf(items, query);
}

function findPaymentMethod(id: string) {
    const item = demoDb().paymentMethods.find((row) => row.publicId === id);
    if (!item) notFound('Moyen de paiement introuvable.');
    return item;
}

function createPaymentMethod(body: CreatePaymentMethodPayload) {
    findAccount(body.accountPublicId);
    const created = {
        publicId: createPublicId(),
        accountPublicId: body.accountPublicId,
        type: body.type,
        label: body.label,
        reference: body.reference ?? null,
        lastFourDigits: body.lastFourDigits ?? null,
        expirationDate: body.expirationDate ?? null,
        isActive: body.isActive ?? true,
        createdAt: stamp(),
        updatedAt: null
    };
    demoDb().paymentMethods.push(created);
    return created;
}

function updatePaymentMethod(id: string, body: UpdatePaymentMethodPayload) {
    const item = findPaymentMethod(id);
    item.type = body.type;
    item.label = body.label;
    item.reference = body.reference;
    item.lastFourDigits = body.lastFourDigits;
    item.expirationDate = body.expirationDate;
    item.isActive = body.isActive;
    item.updatedAt = stamp();
    return item;
}

function removePaymentMethod(id: string) {
    const db = demoDb();
    findPaymentMethod(id);
    if (db.transactions.some((tx) => tx.paymentMethodPublicId === id)) {
        throw new AppError('Ce moyen de paiement est utilisé par une transaction.', 400);
    }
    db.paymentMethods = db.paymentMethods.filter((item) => item.publicId !== id);
    delete db.aliases[id];
}

function aliasesOf(ownerId: string) {
    const db = demoDb();
    db.aliases[ownerId] ??= [];
    return db.aliases[ownerId];
}

function listAliases(ownerId: string) {
    const items = aliasesOf(ownerId);
    return { items, totalCount: items.length };
}

function createAlias(ownerId: string, body: CreateAliasPayload) {
    const created = {
        publicId: createPublicId(),
        value: body.value,
        matchType: body.matchType ?? 'contains',
        priority: body.priority ?? 0,
        isActive: body.isActive ?? true,
        createdByImport: false,
        createdAt: stamp(),
        updatedAt: null
    };
    aliasesOf(ownerId).push(created);
    return created;
}

function updateAlias(ownerId: string, aliasId: string, body: UpdateAliasPayload) {
    const item = aliasesOf(ownerId).find((row) => row.publicId === aliasId);
    if (!item) notFound('Alias introuvable.');
    item.value = body.value;
    item.matchType = body.matchType;
    item.priority = body.priority;
    item.isActive = body.isActive;
    item.updatedAt = stamp();
    return item;
}

function removeAlias(ownerId: string, aliasId: string) {
    const items = aliasesOf(ownerId);
    const next = items.filter((item) => item.publicId !== aliasId);
    if (next.length === items.length) notFound('Alias introuvable.');
    demoDb().aliases[ownerId] = next;
}

function listBanks(query: URLSearchParams) {
    const q = query.get('q')?.trim().toLowerCase();
    const country = query.get('country')?.trim().toUpperCase();
    const items = DEMO_BANKS.filter((bank) => {
        if (country && bank.countryCode !== country) return false;
        if (!q) return true;
        return bank.name.toLowerCase().includes(q) || (bank.bic ?? '').toLowerCase().includes(q) || bank.iid.includes(q);
    });
    return pageOf(items, query);
}

/** Ticket lu (démo) : alias ou nom du tier dans le commerçant, règle « contient », sinon dernière catégorie du tier. */
function receiptSuggestion(body: { accountPublicId?: string; merchant?: string; amount?: number | null }) {
    const db = demoDb();
    // compte commun : règles et tiers du foyer seulement, comme à l'import
    const family = db.accounts.find((item) => item.publicId === body.accountPublicId)?.isFamily === true;
    const tiers = db.tiers.filter((t) => inScope(t, family));
    const plain = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const merchant = plain(body.merchant ?? '');
    if (!merchant.trim()) return { tierPublicId: null, categoryPublicId: null };
    const amount = body.amount == null ? null : Math.abs(body.amount);
    const rule = db.categorizationRules.find(
        (r) =>
            inScope(r, family) &&
            r.isActive &&
            r.sens !== 'credit' &&
            merchant.includes(plain(r.labelContains)) &&
            (amount === null || ((r.minAmount ?? 0) <= amount && amount <= (r.maxAmount ?? Infinity)))
    );
    const tier =
        tiers.find((t) => (db.aliases[t.publicId] ?? []).some((a) => a.isActive && merchant.includes(plain(a.value)))) ??
        tiers.find((t) => merchant.includes(plain(t.name))) ??
        null;
    const tierPublicId = tier?.publicId ?? rule?.tierPublicId ?? null;
    const lastOfTier = tierPublicId
        ? db.transactions.find((tx) => tx.tierPublicId === tierPublicId && tx.categoryPublicId && tx.type === 'depense')
        : undefined;
    return { tierPublicId, categoryPublicId: rule?.categoryPublicId ?? lastOfTier?.categoryPublicId ?? null };
}

function resolveBank(ibanRaw: string) {
    const iban = ibanRaw.replace(/\s+/g, '').toUpperCase();
    if (!/^(CH|LI)/.test(iban) || iban.length !== 21) throw new AppError('IBAN invalide ou étranger.', 400);
    const iid = iban.slice(4, 9);
    const bank = DEMO_BANKS.find((item) => item.iid === iid);
    if (!bank) notFound('Banque introuvable pour cet IBAN.');
    return { iban, iid, iidType: 'headquarters' as const, branchTown: bank.town, bank };
}

function listCategories(query: URLSearchParams) {
    const type = query.get('type');
    const items = demoDb()
        .categories.filter((item) => !type || item.type === type)
        .map((item) => ({
            ...item,
            children: (item.children ?? []).filter((child) => !type || child.type === type)
        }));
    const totalCount = items.reduce((count, item) => count + 1 + item.children.length, 0);
    return { items, totalCount };
}

function findCategory(id: string) {
    for (const root of demoDb().categories) {
        if (root.publicId === id) return root;
        const child = root.children.find((item) => item.publicId === id);
        if (child) return child;
    }
    notFound('Catégorie introuvable.');
}

function attachCategory(item: ReturnType<typeof findCategory>) {
    const db = demoDb();
    if (item.parentPublicId) {
        const parent = db.categories.find((row) => row.publicId === item.parentPublicId);
        if (!parent) notFound('Catégorie parente introuvable.');
        item.children = [];
        parent.children.push(item);
        return;
    }
    item.parentPublicId = null;
    db.categories.push(item);
}

function detachCategory(id: string) {
    const db = demoDb();
    const rootIndex = db.categories.findIndex((item) => item.publicId === id);
    if (rootIndex >= 0) {
        db.categories.splice(rootIndex, 1);
        return;
    }
    for (const root of db.categories) {
        const index = root.children.findIndex((item) => item.publicId === id);
        if (index >= 0) {
            root.children.splice(index, 1);
            return;
        }
    }
}

function createCategory(body: CreateCategoryPayload) {
    const created = {
        publicId: createPublicId(),
        name: body.name,
        type: body.type,
        color: body.color ?? null,
        icone: body.icone ?? null,
        parentPublicId: body.parentPublicId?.trim() || null,
        taxNature: body.taxNature?.trim() || null,
        spendingKind: body.spendingKind || null,
        isFamily: body.family === true,
        createdAt: stamp(),
        updatedAt: null,
        children: [] as ReturnType<typeof findCategory>['children']
    };
    attachCategory(created);
    return created;
}

function updateCategory(id: string, body: UpdateCategoryPayload) {
    const item = findCategory(id);
    const nextParent = body.parentPublicId?.trim() || null;
    if ((item.parentPublicId ?? null) !== nextParent) {
        if (item.children.length && nextParent) {
            throw new AppError('Une catégorie avec des sous-catégories reste à la racine.', 400);
        }
        detachCategory(id);
        item.parentPublicId = nextParent;
        attachCategory(item);
    }
    item.name = body.name;
    item.type = body.type;
    item.color = body.color;
    item.icone = body.icone;
    // Absent : la nature est conservée ; chaîne vide : elle est effacée (comme l'API).
    if (body.taxNature !== undefined) item.taxNature = body.taxNature.trim() || null;
    if (body.spendingKind !== undefined) item.spendingKind = body.spendingKind || null;
    item.updatedAt = stamp();
    return item;
}

function removeCategory(id: string) {
    const item = findCategory(id);
    if (item.children.length) throw new AppError('Cette catégorie a des sous-catégories.', 400);
    detachCategory(id);
}

function listBudgets(query: URLSearchParams) {
    refreshBudgets(demoDb());
    let items = demoDb().budgets.slice();
    const active = query.get('isActive');
    if (active === 'true') items = items.filter((item) => item.isActive);
    if (active === 'false') items = items.filter((item) => !item.isActive);
    const category = query.get('categoryPublicId');
    if (category) items = items.filter((item) => item.categoryPublicId === category);
    const periode = query.get('periode');
    if (periode) items = items.filter((item) => item.periode === periode);
    return { items, totalCount: items.length };
}

function findBudget(id: string) {
    refreshBudgets(demoDb());
    const item = demoDb().budgets.find((row) => row.publicId === id);
    if (!item) notFound('Budget introuvable.');
    return item;
}

/**
 * Report (lot 3d), comme l'API : l'activer le fait partir de la période en cours, passer d'un mode actif à l'autre garde son
 * départ, le couper l'efface. La démo ne clôt aucune période : le report reste à 0.
 */
function demoRollover(mode: BudgetRollover, current: Budget | null, periodStart: string) {
    if (mode === 'aucun') return { rollover: mode, rolloverSince: null, carriedAmount: 0 };
    const since =
        current && current.rollover && current.rollover !== 'aucun' && current.rolloverSince ? current.rolloverSince : periodStart;
    return { rollover: mode, rolloverSince: since, carriedAmount: current?.carriedAmount ?? 0 };
}

function assertBudgetCategory(family: boolean, categoryPublicId: string | null | undefined) {
    if (!categoryPublicId) return;
    const category = findCategory(categoryPublicId);
    if (family && category.isFamily !== true) {
        throw new AppError("Un budget du foyer ne peut être rattaché qu'à une catégorie du foyer.", 400);
    }
    if (!family && category.isFamily === true) {
        throw new AppError('Un budget personnel ne peut pas être rattaché à une catégorie du foyer.', 400);
    }
}

function createBudget(body: CreateBudgetPayload) {
    const family = body.family === true && demoDb().family != null;
    assertBudgetCategory(family, body.categoryPublicId);
    const bounds = periodBounds(body.periode, body.startDate, body.endDate, localYmd(new Date()));
    const created = {
        publicId: createPublicId(),
        name: body.name,
        limitAmount: body.limitAmount,
        currency: currencyOr(body.currency, 'CHF'),
        periode: body.periode,
        startDate: body.startDate,
        endDate: body.endDate ?? null,
        isActive: body.isActive ?? true,
        categoryPublicId: body.categoryPublicId ?? null,
        ...bounds,
        spentAmount: 0,
        remainingAmount: body.limitAmount,
        percentUsed: 0,
        isCurrent: true,
        createdAt: stamp(),
        updatedAt: null,
        isFamily: family,
        ...demoRollover(body.rollover ?? 'aucun', null, bounds.periodStart)
    };
    demoDb().budgets.push(created);
    refreshBudgets(demoDb());
    return created;
}

function updateBudget(id: string, body: UpdateBudgetPayload) {
    const item = findBudget(id);
    assertBudgetCategory(item.isFamily === true, body.categoryPublicId);
    const bounds = periodBounds(body.periode, body.startDate, body.endDate, localYmd(new Date()));
    item.name = body.name;
    item.limitAmount = body.limitAmount;
    item.periode = body.periode;
    item.startDate = body.startDate;
    item.endDate = body.endDate;
    item.isActive = body.isActive;
    item.categoryPublicId = body.categoryPublicId;
    item.currency = body.currency;
    item.periodStart = bounds.periodStart;
    item.periodEnd = bounds.periodEnd;
    Object.assign(item, demoRollover(body.rollover ?? item.rollover ?? 'aucun', item, bounds.periodStart));
    item.updatedAt = stamp();
    refreshBudgets(demoDb());
    return item;
}

function listGoals(query: URLSearchParams) {
    refreshGoals(demoDb());
    let items = demoDb().goals.slice();
    const status = query.get('status');
    if (status) items = items.filter((item) => item.status === status);
    const account = query.get('accountPublicId');
    if (account) items = items.filter((item) => item.accountPublicId === account);
    return { items: items.map((item) => ({ ...item, contributions: [] })), totalCount: items.length };
}

function findGoal(id: string) {
    refreshGoals(demoDb());
    const item = demoDb().goals.find((row) => row.publicId === id);
    if (!item) notFound('Objectif introuvable.');
    return item;
}

function createGoal(body: CreateSavingsGoalPayload) {
    const opening = body.openingAmount ?? 0;
    const created = {
        publicId: createPublicId(),
        name: body.name,
        targetAmount: body.targetAmount,
        openingAmount: opening,
        expectedReturnRate: body.expectedReturnRate ?? null,
        contributedAmount: 0,
        currentAmount: opening,
        remainingAmount: Math.max(0, body.targetAmount - opening),
        percentReached: body.targetAmount > 0 ? (opening / body.targetAmount) * 100 : 0,
        currency: currencyOr(body.currency, 'CHF'),
        targetDate: body.targetDate ?? null,
        projectedDate: null,
        status: 'active' as const,
        isOverdue: false,
        accountPublicId: body.accountPublicId ?? null,
        contributions: [],
        createdAt: stamp(),
        updatedAt: null,
        isFamily: body.family === true && demoDb().family != null
    };
    demoDb().goals.push(created);
    refreshGoals(demoDb());
    return created;
}

function updateGoal(id: string, body: UpdateSavingsGoalPayload) {
    const item = findGoal(id);
    item.name = body.name;
    item.targetAmount = body.targetAmount;
    item.openingAmount = body.openingAmount;
    item.expectedReturnRate = body.expectedReturnRate ?? null;
    item.targetDate = body.targetDate;
    item.accountPublicId = body.accountPublicId;
    item.currency = body.currency;
    // sans « abandonné », l'objectif reprend : en cours, ou atteint
    item.status = body.status === 'abandonne' ? 'abandonne' : 'active';
    item.updatedAt = stamp();
    refreshGoals(demoDb());
    return item;
}

function dispatchAsset(method: string, path: string, query: URLSearchParams, body: unknown): DemoResult | null {
    const valuations = match(path, '/api/assets/:id/valuations');
    if (valuations && method === 'GET') return ok(listValuations(valuations.id, query));
    if (valuations && method === 'POST') return ok(saveValuation(valuations.id, body as SaveAssetValuationPayload));
    const valuation = match(path, '/api/assets/:id/valuations/:date');
    if (valuation && method === 'DELETE') {
        removeValuation(valuation.id, valuation.date);
        return noContent();
    }

    const mileages = match(path, '/api/assets/:id/vehicle/mileages');
    if (mileages && method === 'GET') return ok(listMileages(mileages.id));
    if (mileages && method === 'POST') return ok(saveMileage(mileages.id, body as SaveVehicleMileagePayload));
    const mileage = match(path, '/api/assets/:id/vehicle/mileages/:date');
    if (mileage && method === 'DELETE') {
        removeMileage(mileage.id, mileage.date);
        return noContent();
    }

    const maintenances = match(path, '/api/assets/:id/vehicle/maintenances');
    if (maintenances && method === 'GET') return ok(listMaintenances(maintenances.id));
    if (maintenances && method === 'POST') return ok(createMaintenance(maintenances.id, body as SaveVehicleMaintenancePayload));
    const maintenance = match(path, '/api/assets/:id/vehicle/maintenances/:maintenanceId');
    if (maintenance && method === 'PUT') {
        return ok(updateMaintenance(maintenance.id, maintenance.maintenanceId, body as SaveVehicleMaintenancePayload));
    }
    if (maintenance && method === 'DELETE') {
        removeMaintenance(maintenance.id, maintenance.maintenanceId);
        return noContent();
    }

    if (path.includes('/files')) {
        if (method === 'GET') return ok({ items: [], totalCount: 0 });
        if (method === 'DELETE') return noContent();
        throw new AppError('Les fichiers ne sont pas dans la démo.', 403);
    }

    const assetId = match(path, '/api/assets/:id');
    if (!assetId) return null;
    if (method === 'GET') return ok(assetResponse(findAsset(assetId.id)));
    if (method === 'PUT') return ok(assetResponse(updateAsset(assetId.id, body as UpdateAssetPayload)));
    if (method === 'DELETE') {
        removeAsset(assetId.id);
        return noContent();
    }
    return null;
}

function blankAssetDetails(): Pick<Asset, 'vehicle' | 'crypto' | 'valuableItem' | 'savingsAccount' | 'other' | 'realEstate'> {
    return { vehicle: null, crypto: null, valuableItem: null, savingsAccount: null, other: null, realEstate: null };
}

function applyAssetDetails(asset: Asset, body: CreateAssetPayload | UpdateAssetPayload) {
    Object.assign(asset, blankAssetDetails());
    if (body.vehicle) asset.vehicle = { ...body.vehicle };
    if (body.crypto) asset.crypto = { ...body.crypto, symbol: body.crypto.symbol.toUpperCase() };
    if (body.valuableItem) asset.valuableItem = { ...body.valuableItem };
    if (body.savingsAccount) asset.savingsAccount = { ...body.savingsAccount };
    if (body.other) asset.other = { ...body.other };
    if (body.realEstate) {
        asset.realEstate = {
            details: { ...body.realEstate, country: body.realEstate.country?.toUpperCase() ?? null },
            summary: null
        };
    }
}

function syncSavingsValue(asset: Asset) {
    const accountId = asset.savingsAccount?.accountPublicId;
    if (asset.type !== 'compteEpargne' || !accountId) {
        asset.isValueFromAccount = false;
        return;
    }
    const account = demoDb().accounts.find((item) => item.publicId === accountId);
    if (account?.currentBalance == null) return;
    asset.estimatedValue = account.currentBalance;
    asset.currency = account.currency;
    asset.isValueFromAccount = true;
}

function createAsset(body: CreateAssetPayload) {
    const db = demoDb();
    const asset: Asset = {
        publicId: body.publicId?.trim() || createPublicId(),
        name: body.name,
        type: body.type,
        estimatedValue: body.estimatedValue,
        currency: currencyOr(body.currency, 'CHF'),
        acquisitionDate: body.acquisitionDate ?? null,
        acquisitionPrice: body.acquisitionPrice ?? null,
        description: body.description ?? null,
        notes: body.notes ?? null,
        isActive: true,
        lastValuationDate: null,
        isValueFromAccount: false,
        isFamily: body.family === true,
        ...blankAssetDetails(),
        createdAt: stamp(),
        updatedAt: null
    };
    applyAssetDetails(asset, body);
    syncSavingsValue(asset);
    db.assets.push(asset);
    db.assetValuations[asset.publicId] = [];
    db.assetMileages[asset.publicId] = [];
    db.assetMaintenances[asset.publicId] = [];
    return findAsset(asset.publicId);
}

function updateAsset(id: string, body: UpdateAssetPayload) {
    const asset = findAsset(id);
    asset.name = body.name;
    asset.estimatedValue = body.estimatedValue;
    asset.currency = body.currency;
    asset.acquisitionDate = body.acquisitionDate;
    asset.acquisitionPrice = body.acquisitionPrice;
    asset.description = body.description;
    asset.notes = body.notes;
    asset.isActive = body.isActive;
    applyAssetDetails(asset, body);
    syncSavingsValue(asset);
    asset.updatedAt = stamp();
    return findAsset(id);
}

function removeAsset(id: string) {
    const db = demoDb();
    if (!db.assets.some((item) => item.publicId === id)) notFound('Actif introuvable.');
    db.assets = db.assets.filter((item) => item.publicId !== id);
    delete db.assetValuations[id];
    delete db.assetMileages[id];
    delete db.assetMaintenances[id];
}

function valuationsOf(id: string) {
    findAsset(id);
    const db = demoDb();
    db.assetValuations[id] ??= [];
    return db.assetValuations[id];
}

function listValuations(id: string, query: URLSearchParams) {
    const from = query.get('from');
    const to = query.get('to');
    const items = valuationsOf(id)
        .filter((item) => (!from || item.valuationDate >= from) && (!to || item.valuationDate <= to))
        .slice()
        .sort((a, b) => b.valuationDate.localeCompare(a.valuationDate));
    return { items, totalCount: items.length };
}

function saveValuation(id: string, body: SaveAssetValuationPayload) {
    const items = valuationsOf(id);
    const existing = items.find((item) => item.valuationDate === body.valuationDate);
    const saved = existing ?? {
        valuationDate: body.valuationDate,
        value: body.value,
        source: 'manuelle' as const,
        createdAt: stamp(),
        updatedAt: null
    };
    saved.value = body.value;
    saved.updatedAt = existing ? stamp() : null;
    if (!existing) items.push(saved);
    const latest = items.slice().sort((a, b) => b.valuationDate.localeCompare(a.valuationDate))[0];
    const asset = findAsset(id);
    if (latest && !asset.isValueFromAccount) {
        asset.estimatedValue = latest.value;
        asset.lastValuationDate = latest.valuationDate;
    }
    return saved;
}

function removeValuation(id: string, date: string) {
    const items = valuationsOf(id);
    const next = items.filter((item) => item.valuationDate !== date);
    if (next.length === items.length) notFound('Valorisation introuvable.');
    demoDb().assetValuations[id] = next;
    const asset = findAsset(id);
    const latest = next.slice().sort((a, b) => b.valuationDate.localeCompare(a.valuationDate))[0];
    if (!asset.isValueFromAccount) {
        asset.lastValuationDate = latest?.valuationDate ?? null;
        if (latest) asset.estimatedValue = latest.value;
    }
}

function mileagesOf(id: string) {
    const asset = findAsset(id);
    if (asset.type !== 'vehicule') throw new AppError('Cet actif n’est pas un véhicule.', 400);
    const db = demoDb();
    db.assetMileages[id] ??= [];
    return db.assetMileages[id];
}

function listMileages(id: string) {
    const items = mileagesOf(id)
        .slice()
        .sort((a, b) => b.statementDate.localeCompare(a.statementDate));
    return { items, totalCount: items.length };
}

function saveMileage(id: string, body: SaveVehicleMileagePayload) {
    const items = mileagesOf(id);
    const existing = items.find((item) => item.statementDate === body.statementDate);
    const saved = existing ?? {
        statementDate: body.statementDate,
        kilometrage: body.kilometrage,
        source: 'manuelle' as const,
        createdAt: stamp()
    };
    saved.kilometrage = body.kilometrage;
    if (!existing) items.push(saved);
    const latest = items.slice().sort((a, b) => b.statementDate.localeCompare(a.statementDate))[0];
    const asset = findAsset(id);
    if (asset.vehicle && latest) asset.vehicle.currentMileage = latest.kilometrage;
    return saved;
}

function removeMileage(id: string, date: string) {
    const items = mileagesOf(id);
    const next = items.filter((item) => item.statementDate !== date);
    if (next.length === items.length) notFound('Relevé introuvable.');
    demoDb().assetMileages[id] = next;
    const asset = findAsset(id);
    const latest = next.slice().sort((a, b) => b.statementDate.localeCompare(a.statementDate))[0];
    if (asset.vehicle) asset.vehicle.currentMileage = latest?.kilometrage ?? null;
}

function maintenancesOf(id: string) {
    const asset = findAsset(id);
    if (asset.type !== 'vehicule') throw new AppError('Cet actif n’est pas un véhicule.', 400);
    const db = demoDb();
    db.assetMaintenances[id] ??= [];
    return db.assetMaintenances[id];
}

function listMaintenances(id: string) {
    const items = maintenancesOf(id)
        .slice()
        .sort((a, b) => b.maintenanceDate.localeCompare(a.maintenanceDate));
    return { items, totalCount: items.length };
}

function maintenanceFrom(id: string, body: SaveVehicleMaintenancePayload, publicId: string) {
    const asset = findAsset(id);
    const garage = body.garageTierPublicId ? demoDb().tiers.find((item) => item.publicId === body.garageTierPublicId) : null;
    return {
        publicId,
        maintenanceDate: body.maintenanceDate,
        maintenanceType: body.maintenanceType,
        kilometrage: body.kilometrage,
        garageTierPublicId: body.garageTierPublicId,
        garageTierName: garage?.name ?? null,
        cost: body.cost,
        currency: asset.currency,
        transactionPublicId: body.transactionPublicId,
        description: body.description,
        nextMaintenanceDate: body.nextMaintenanceDate,
        nextMaintenanceKm: body.nextMaintenanceKm,
        createdAt: stamp(),
        updatedAt: null
    };
}

function createMaintenance(id: string, body: SaveVehicleMaintenancePayload) {
    const created = maintenanceFrom(id, body, createPublicId());
    maintenancesOf(id).push(created);
    return created;
}

function updateMaintenance(id: string, maintenanceId: string, body: SaveVehicleMaintenancePayload) {
    const items = maintenancesOf(id);
    const index = items.findIndex((item) => item.publicId === maintenanceId);
    if (index < 0) notFound('Entretien introuvable.');
    const createdAt = items[index].createdAt;
    const updated = { ...maintenanceFrom(id, body, maintenanceId), createdAt, updatedAt: stamp() };
    items[index] = updated;
    return updated;
}

function removeMaintenance(id: string, maintenanceId: string) {
    const items = maintenancesOf(id);
    const next = items.filter((item) => item.publicId !== maintenanceId);
    if (next.length === items.length) notFound('Entretien introuvable.');
    demoDb().assetMaintenances[id] = next;
}

function listAssets(query: URLSearchParams) {
    let items = demoDb().assets.slice();
    const type = query.get('type');
    const active = query.get('active');
    if (type) items = items.filter((item) => item.type === type);
    if (active === 'true') items = items.filter((item) => item.isActive);
    if (active === 'false') items = items.filter((item) => !item.isActive);
    return {
        items: items.map((item) => ({
            ...assetResponse(item),
            realEstate: item.realEstate ? { ...item.realEstate, summary: null } : null
        })),
        totalCount: items.length
    };
}

/** `canManage` : son propre bien, ou un bien du foyer pour un responsable. */
function assetResponse(asset: Asset) {
    return { ...asset, canManage: asset.isFamily !== true || demoManagesFamily() };
}

function findAsset(id: string) {
    const item = demoDb().assets.find((row) => row.publicId === id);
    if (!item) notFound('Actif introuvable.');
    if (item.realEstate) item.realEstate.summary = realEstateSummary(item);
    return item;
}

/** Suggestion d'après le tiers : « don » pour un organisme éligible (dépense), sinon la nature la plus confirmée sur ce tiers. */
function demoTierNatureSuggestion(db: ReturnType<typeof demoDb>, tierPublicId: string | null, type: string | null) {
    const none = { taxNature: null, source: null };
    const tier = tierPublicId ? db.tiers.find((row) => row.publicId === tierPublicId) : undefined;
    if (!tier) return none;
    const kind = type === 'revenu' ? 'revenu' : 'depense';
    if (kind === 'depense' && tier.donationEligible) return { taxNature: 'donation', source: 'eligible' as const };
    const counts = new Map<string, { count: number; last: string }>();
    for (const tx of db.transactions) {
        if (tx.tierPublicId !== tierPublicId || tx.type !== kind || tx.taxNatureStatus !== 'confirmee' || !tx.taxNature) continue;
        const known = counts.get(tx.taxNature);
        counts.set(tx.taxNature, {
            count: (known?.count ?? 0) + 1,
            last: known && known.last > tx.operationDate ? known.last : tx.operationDate
        });
    }
    const best = [...counts.entries()].sort((a, b) => b[1].count - a[1].count || b[1].last.localeCompare(a[1].last))[0];
    return best ? { taxNature: best[0], source: 'history' as const } : none;
}
