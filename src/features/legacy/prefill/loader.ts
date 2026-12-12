/**
 * Lecture des entités du compte pour les propositions et les écarts, par les API existantes de chaque module et leurs
 * fonctions de déchiffrement du Coffre (valeurs telles que ces modules les exposent). Chaque source est lue à part : une
 * source en échec est ignorée et sa nature n'entre pas dans `loadedTypes` (ses éléments ne sont pas dits disparus).
 * Les charges liées à un contrat ne sont proposées qu'à travers leur contrat. Source absente du front (pas d'API) : lignes
 * fiscales de dons (`taxEntry`).
 */
import { accountsApi } from '@/features/accounts/api';
import type { Account } from '@/features/accounts/types';
import { decryptAccountFields } from '@/features/accounts/vault-fields';
import { assetsApi } from '@/features/assets/api';
import { contractsApi } from '@/features/contracts/api';
import { normalizeAsset } from '@/features/assets/format';
import type { Asset } from '@/features/assets/types';
import { decryptAssetFields } from '@/features/assets/vault-fields';
import { filesApi } from '@/features/files/api';
import { useFileContentIndexStore } from '@/features/files/content-index/content-index-store';
import { FILE_PAGE_SIZE_MAX, type FileDto } from '@/features/files/types';
import { decryptFileFields } from '@/features/files/vault-fields';
import { investmentsApi } from '@/features/investments/api';
import type { Position } from '@/features/investments/types';
import { liabilitiesApi } from '@/features/liabilities/api';
import { personalLoansApi } from '@/features/personal-loans/api';
import { recurringExpensesApi } from '@/features/recurring-payments/api';
import { RECURRING_PAGE_SIZE_MAX, type RecurringExpense } from '@/features/recurring-payments/types';
import { retirementApi } from '@/features/retirement/api';
import { sharedDebtsApi } from '@/features/shared-debts/api';
import { tiersApi } from '@/features/tiers/api';
import { TIER_PAGE_SIZE_MAX, type Tier } from '@/features/tiers/types';
import { decryptTierFields } from '@/features/tiers/vault-fields';
import { mapAccounts, mapInvestmentPositions } from '@/features/legacy/prefill/map-accounts';
import { mapAssets } from '@/features/legacy/prefill/map-assets';
import { coveredExpenseIds, mapContracts } from '@/features/legacy/prefill/map-contracts';
import { mapLiabilities, mapPersonalLoans, mapSharedDebts } from '@/features/legacy/prefill/map-debts';
import { mapFiles } from '@/features/legacy/prefill/map-files';
import { mapRetirementProfile, mapTiers } from '@/features/legacy/prefill/map-people';
import { mapInsurances, mapLeasings, mapRecurringExpenses } from '@/features/legacy/prefill/map-recurring';
import type { LegacyEntityCatalog, LegacyPrefillLabels, LegacyProposal } from '@/features/legacy/prefill/types';
import type { LegacyEntityType } from '@/features/legacy/types';

/** Garde-fou de pagination (au plus 50 pages lues par source). */
const MAX_PAGES = 50;

type Page<T> = { items: T[]; totalCount: number };

async function allPages<T>(fetchPage: (page: number) => Promise<Page<T>>): Promise<T[]> {
    const items: T[] = [];
    for (let page = 1; page <= MAX_PAGES; page += 1) {
        const result = await fetchPage(page);
        const batch = result?.items ?? [];
        items.push(...batch);
        if (!batch.length || items.length >= (result?.totalCount ?? 0)) break;
    }
    return items;
}

async function attempt<T>(read: () => Promise<T>): Promise<T | null> {
    try {
        return await read();
    } catch {
        return null;
    }
}

const readAccounts = () =>
    attempt(async () => Promise.all(((await accountsApi.list())?.items ?? []).map((account) => decryptAccountFields(account))));
const readAssets = () =>
    attempt(async () =>
        Promise.all(((await assetsApi.list({ active: true }))?.items ?? []).map((asset) => decryptAssetFields(normalizeAsset(asset))))
    );
const readTiers = () =>
    attempt(async () =>
        Promise.all((await allPages<Tier>((page) => tiersApi.list({ page, pageSize: TIER_PAGE_SIZE_MAX }))).map(decryptTierFields))
    );
const readRecurring = () =>
    attempt(() =>
        allPages<RecurringExpense>((page) => recurringExpensesApi.list({ isActive: true, page, pageSize: RECURRING_PAGE_SIZE_MAX }))
    );
const readFiles = () =>
    attempt(async () =>
        Promise.all((await allPages<FileDto>((page) => filesApi.list({ page, pageSize: FILE_PAGE_SIZE_MAX }))).map(decryptFileFields))
    );

async function readPositions(accounts: readonly Account[]): Promise<LegacyProposal[] | null> {
    const investing = accounts.filter((account) => account.type === 'investissement' && account.isActive !== false);
    return attempt(async () => {
        const lists = await Promise.all(
            investing.map(async (account) =>
                mapInvestmentPositions(account, ((await investmentsApi.positions(account.publicId))?.items ?? []) as Position[])
            )
        );
        return lists.flat();
    });
}

async function readFileKinds() {
    const index = useFileContentIndexStore();
    await attempt(() => index.load());
    return (publicId: string) => index.entryOf(publicId)?.kind ?? null;
}

/**
 * Lit les entités du compte et les transforme en propositions.
 * @param labels Libellés fixes (entités sans nom propre).
 */
export async function loadLegacyEntities(labels: LegacyPrefillLabels): Promise<LegacyEntityCatalog> {
    const [accounts, assets, tiers, recurring, files, liabilities, loans, sharedDebts, retirement, contracts] = await Promise.all([
        readAccounts(),
        readAssets(),
        readTiers(),
        readRecurring(),
        readFiles(),
        attempt(async () => (await liabilitiesApi.list())?.items ?? []),
        attempt(async () => (await personalLoansApi.list())?.items ?? []),
        attempt(async () => (await sharedDebtsApi.list())?.items ?? []),
        attempt(() => retirementApi.getProfile()),
        attempt(async () => (await contractsApi.list())?.items ?? [])
    ]);
    const positions = accounts ? await readPositions(accounts) : null;
    const kindOf = files ? await readFileKinds() : () => null;
    const tierNames = new Map((tiers ?? []).map((tier) => [tier.publicId, tier.name]));
    const realEstateIds = new Set((assets ?? []).filter((asset: Asset) => asset.type === 'immobilier').map((asset) => asset.publicId));

    const proposals: LegacyProposal[] = [];
    const loadedTypes: LegacyEntityType[] = [];
    const add = (types: LegacyEntityType[], mapped: LegacyProposal[] | null | false) => {
        if (!mapped) return;
        proposals.push(...mapped);
        loadedTypes.push(...types);
    };
    add(['account'], accounts && mapAccounts(accounts));
    add(['investmentPosition'], positions);
    add(['asset'], assets && mapAssets(assets));
    // Sans les actifs, une hypothèque ne peut pas être rangée avec son bien : elle reste en « dettes ».
    add(['liability'], liabilities && mapLiabilities(liabilities, realEstateIds));
    add(['personalLoan'], loans && mapPersonalLoans(loans));
    add(['sharedDebt'], sharedDebts && mapSharedDebts(sharedDebts));
    // Sans les contrats, aucune charge n'est dite couverte : elles restent proposées comme avant.
    const covered = coveredExpenseIds(contracts ?? []);
    add(
        ['insurance', 'leasing', 'recurringExpense'],
        recurring && [
            ...mapInsurances(recurring, tierNames, covered),
            ...mapLeasings(recurring, tierNames, covered),
            ...mapRecurringExpenses(recurring, tierNames, covered)
        ]
    );
    add(['contract'], contracts && mapContracts(contracts));
    add(['retirementProfile'], retirement && mapRetirementProfile(retirement, labels.retirementProfile));
    add(['tier'], tiers && mapTiers(tiers));
    add(['file'], files && mapFiles(files, kindOf));
    return { proposals, loadedTypes };
}
