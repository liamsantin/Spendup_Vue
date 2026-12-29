import { seedDemoFamily, type DemoFamily } from '@/features/demo/family';
import { seedDemoLegacyDossier } from '@/features/demo/legacy-seed';
import { seedDemoLegacyContacts, seedDemoLegacyEntrusted, type DemoLegacyContact } from '@/features/demo/legacy-contacts';
import type { LegacyEntrusted, LegacyTask } from '@/features/legacy/contacts';
import type { LegacyDossier } from '@/features/legacy/types';
import type { Alias } from '@/features/aliases/types';
import type { DataImportTemplate } from '@/features/data-imports/api';
import type { ImportTemplate } from '@/features/imports/types';
import type { DemoDataImport } from '@/features/demo/data-imports';
import type { DemoImportJob } from '@/features/demo/imports/routes';
import { clearDemoDeviceStorage } from '@/features/demo/device-storage';
import { internalCounterpart, reimbursementParts } from '@/features/demo/flows';
import type { Account, AccountType, Currency } from '@/features/accounts/types';
import type { Bank } from '@/features/banks/types';
import type { Asset, AssetValuation, VehicleMaintenance, VehicleMileage } from '@/features/assets/types';
import type { Budget, BudgetOtherCurrency } from '@/features/budgets/types';
import type { CategorizationRule } from '@/features/categorization-rules/types';
import type { Category, CategoryType } from '@/features/categories/types';
import type { FileDto } from '@/features/files/types';
import type { AppNotification } from '@/features/notifications/types';
import type { PaymentMethod } from '@/features/payment-methods/types';
import type { RecurringDue, RecurringExpense, RecurringIncome } from '@/features/recurring-payments/types';
import type { SavingsGoal, SavingsGoalStatus } from '@/features/savings-goals/types';
import type { CompoundCalculation } from '@/features/compound-interest/types';
import type { LamalSavedComparison } from '@/features/insurance/lamal';
import type { RetirementProfile } from '@/features/retirement/types';
import type { Instrument, InvestmentOperation } from '@/features/investments/types';
import type { Liability } from '@/features/liabilities/types';
import { seedContracts, type DemoContract } from '@/features/demo/contracts';
import { seedProjections, type DemoProjection } from '@/features/demo/projections';
import type { PersonalLoan } from '@/features/personal-loans/types';
import type {
    RealEstateCharge,
    RealEstateDocument,
    RealEstateMaintenance,
    RealEstateRental,
    RealEstateUnit
} from '@/features/real-estate/types';
import type { SharedDebt } from '@/features/shared-debts/types';
import { seedFriends, type DemoFriend } from '@/features/demo/friends';
import { seedDemoExchanges } from '@/features/demo/exchanges';
import type { ExchangeEntry } from '@/features/exchanges/types';
import { seedRecurringHousehold } from '@/features/demo/recurring';
import { linkSeedDues } from '@/features/demo/recurring-links';
import {
    DEMO_REFERENCE_TAX_YEAR,
    DEMO_REFERENCE_TODAY,
    demoMonthShift,
    demoTaxYear,
    shiftDemoDates,
    shiftTaxYear,
    shiftYmd
} from '@/features/demo/sliding';
import { seedWealth } from '@/features/demo/wealth';
import { seedTaxReturns, type DemoTaxReturn } from '@/features/demo/tax';
import { seedEuroAccount } from '@/features/demo/euro-seed';
import { seedBalanceSnapshots, type DemoBalanceSnapshot } from '@/features/demo/reconciliation';
import { demoConvert, demoRate } from '@/features/demo/exchange-rates';
import type { Tag } from '@/features/tags/types';
import type { Tier } from '@/features/tiers/types';
import { movementCurrency, signedAmountForSens } from '@/features/transactions/format';
import type { Transaction, TransactionMovement, TransactionType } from '@/features/transactions/types';
import { USER_SETTINGS_DEFAULTS, type UserSettings } from '@/features/user-settings/types';
import { VISUAL_BENCH, visualBenchSettings } from '@/utils/helpers/visual-bench-helpers';
import type { NetWorthConverted, NetWorthHousehold, NetWorthOverview, NetWorthSnapshot } from '@/features/net-worth/types';
import { DEMO_USER_PUBLIC_ID, resetDemoMe } from '@/features/demo/user';
import { seedDemoCalendarEvents, type DemoCalendarEvent } from '@/features/demo/calendar-events';

const NOW = '2026-11-14T09:00:00.000Z';

/** Référentiel bancaire de la démo (lecture seule, comme le référentiel SIX). */
export const DEMO_BANKS: Bank[] = [
    {
        publicId: 'bank-00240',
        name: 'UBS Switzerland AG',
        bic: 'UBSWCHZH80A',
        iid: '00240',
        town: 'Zürich',
        countryCode: 'CH',
        isActive: true
    },
    { publicId: 'bank-09000', name: 'PostFinance AG', bic: 'POFICHBEXXX', iid: '09000', town: 'Bern', countryCode: 'CH', isActive: true },
    {
        publicId: 'bank-80808',
        name: 'Banque Raiffeisen',
        bic: 'RAIFCH22XXX',
        iid: '80808',
        town: 'St. Gallen',
        countryCode: 'CH',
        isActive: true
    },
    {
        publicId: 'bank-00788',
        name: 'Banque Cantonale Vaudoise',
        bic: 'BCVLCH2LXXX',
        iid: '00788',
        town: 'Lausanne',
        countryCode: 'CH',
        isActive: true
    }
];

export type DemoDb = {
    settings: UserSettings;
    /** Montant annuel d'impôts saisi (provision d'impôt) quand aucune décision n'existe. */
    taxProvisionReference?: number | null;
    accounts: Account[];
    /** Relevés de solde, tous comptes. */
    balanceSnapshots: DemoBalanceSnapshot[];
    transactions: Transaction[];
    categories: Category[];
    budgets: Budget[];
    goals: SavingsGoal[];
    /** Calculs d’intérêts composés enregistrés (paramètres seulement). */
    compoundCalculations: CompoundCalculation[];
    /** Comparaisons LAMal enregistrées (saisies seulement), une par année et profil. */
    lamalSaved: LamalSavedComparison[];
    /** Saisie du simulateur retraite (un seul profil). */
    retirementProfile: RetirementProfile | null;
    assets: Asset[];
    assetValuations: Record<string, AssetValuation[]>;
    assetMileages: Record<string, VehicleMileage[]>;
    assetMaintenances: Record<string, VehicleMaintenance[]>;
    paymentMethods: PaymentMethod[];
    tags: Tag[];
    tiers: Tier[];
    /** Règles de catégorisation, personnelles ou du foyer. */
    categorizationRules: CategorizationRule[];
    /** Alias d’import, clé = publicId du tier ou du moyen de paiement. */
    aliases: Record<string, Alias[]>;
    recurringExpenses: RecurringExpense[];
    recurringIncomes: RecurringIncome[];
    expenseDues: Record<string, RecurringDue[]>;
    incomeDues: Record<string, RecurringDue[]>;
    friendsDirectory: DemoFriend[];
    /** Foyer de Sacha (`null` après l'avoir quitté). */
    family: DemoFamily | null;
    files: FileDto[];
    fileBlobs: Record<string, Blob>;
    /** Contrats (roadmap Contrats, phase 2). */
    contracts: DemoContract[];
    /** Projections (solde projeté selon des hypothèses), lignes comprises. */
    projections: DemoProjection[];
    liabilities: Liability[];
    personalLoans: PersonalLoan[];
    sharedDebts: SharedDebt[];
    /** Fil d’échanges (roadmap Échanges), toutes personnes. */
    exchanges: ExchangeEntry[];
    instruments: Instrument[];
    operations: InvestmentOperation[];
    realEstateUnits: Record<string, RealEstateUnit[]>;
    realEstateCharges: Record<string, RealEstateCharge[]>;
    realEstateMaintenance: Record<string, RealEstateMaintenance[]>;
    realEstateDocuments: Record<string, RealEstateDocument[]>;
    realEstateRentals: Record<string, RealEstateRental[]>;
    notifications: AppNotification[];
    taxReturns: DemoTaxReturn[];
    /** Liens remboursement → facture (part reliée). */
    reimbursementLinks: { reimbursementPublicId: string; invoicePublicId: string; amount: number }[];
    /** Imports de relevés lus dans l'onglet. */
    imports: DemoImportJob[];
    /** Modèles d'import personnels. */
    importTemplates: ImportTemplate[];
    /** Imports de données, avec de quoi les annuler. */
    dataImports: DemoDataImport[];
    /** Modèles d'import de données. */
    dataTemplates: DataImportTemplate[];
    /** Octets d'un relevé en revue (relecture), oubliés à la clôture de l'import. Jamais envoyés ni stockés. */
    importFiles: Record<string, Uint8Array>;
    /** Événements d'agenda saisis, posés autour du mois courant (pas décalés avec le reste). */
    calendarEvents: DemoCalendarEvent[];
    /** Dossier pour les proches de Sacha, en clair (codec identité de la démo) ; `null` après sa suppression. */
    legacyDossier: LegacyDossier | null;
    /** Proches de confiance du dossier de Sacha (enveloppe factice gardée à part, jamais renvoyée). */
    legacyContacts: DemoLegacyContact[];
    /** Dossiers confiés à Sacha. */
    legacyEntrusted: LegacyEntrusted[];
    /** Liste « premiers jours » cochée dans les dossiers ouverts à Sacha, par identifiant de dossier confié. */
    legacyTasks: Record<string, LegacyTask[]>;
};

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function createPublicId(): string {
    let id = '';
    for (let i = 0; i < 7; i += 1) {
        id += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    }
    return id;
}

function roundMoney(value: number): number {
    return Math.round(value * 100) / 100;
}

function category(
    publicId: string,
    name: string,
    type: CategoryType,
    color: string,
    extras: {
        parentPublicId?: string | null;
        icone?: string | null;
        taxNature?: string | null;
        spendingKind?: Category['spendingKind'];
    } = {}
): Category {
    return {
        publicId,
        name,
        type,
        color,
        icone: extras.icone ?? null,
        parentPublicId: extras.parentPublicId ?? null,
        createdAt: NOW,
        updatedAt: null,
        children: [],
        taxNature: extras.taxNature ?? null,
        spendingKind: extras.spendingKind ?? null
    };
}

function tree(root: Category, children: Category[]): Category {
    return { ...root, children };
}

function account(
    publicId: string,
    name: string,
    type: AccountType,
    currentBalance: number,
    isPrimary: boolean,
    bank: Account['bank']
): Account {
    return {
        publicId,
        name,
        type,
        currency: 'CHF',
        initialBalance: currentBalance,
        currentBalance,
        iban: type === 'courant' ? 'CH93 0076 2011 6238 5295 7' : null,
        accountNumber: null,
        color: isPrimary ? '#5D87FF' : '#2A9D8F',
        institutionTierPublicId: bank?.tierPublicId ?? null,
        institutionName: bank?.name ?? null,
        bank,
        isPrimary,
        isActive: true,
        createdAt: NOW,
        updatedAt: null,
        isOwned: true,
        myRole: 'owner',
        hiddenFields: []
    };
}

function movement(accountPublicId: string, amount: number, sens: TransactionMovement['sens']): TransactionMovement {
    return { accountPublicId, amount, sens };
}

function transaction(input: {
    publicId: string;
    type: TransactionType;
    label: string;
    amount: number;
    operationDate: string;
    accountPublicId: string;
    counterpartyAccountPublicId?: string;
    categoryPublicId?: string | null;
    tierPublicId?: string | null;
    tagPublicIds?: string[];
    savingsGoalPublicId?: string | null;
    recurringExpensePublicId?: string;
    recurringIncomePublicId?: string;
    taxNature?: string | null;
    taxNatureStatus?: 'confirmee' | 'ecartee' | null;
    taxBeneficiary?: string | null;
    files?: Transaction['files'];
}): Transaction {
    const movements: TransactionMovement[] =
        input.type === 'transfert'
            ? [
                  movement(input.accountPublicId, input.amount, 'debit'),
                  movement(input.counterpartyAccountPublicId ?? '', input.amount, 'credit')
              ]
            : [movement(input.accountPublicId, input.amount, input.type === 'revenu' ? 'credit' : 'debit')];
    return {
        publicId: input.publicId,
        type: input.type,
        status: 'validee',
        source: 'manuelle',
        recurringExpensePublicId: input.recurringExpensePublicId ?? null,
        recurringIncomePublicId: input.recurringIncomePublicId ?? null,
        duePublicId: null,
        duePlannedAmount: null,
        label: input.label,
        amount: input.amount,
        currency: 'CHF',
        operationDate: input.operationDate,
        valueDate: input.operationDate,
        paymentMethodPublicId: input.type === 'depense' ? 'PM00001' : null,
        categoryPublicId: input.categoryPublicId ?? null,
        tierPublicId: input.tierPublicId ?? null,
        createdByUserPublicId: DEMO_USER_PUBLIC_ID,
        createdByDisplayName: 'Sacha Démo',
        createdByPhotoUrl: null,
        createdAt: `${input.operationDate}T08:00:00.000Z`,
        updatedAt: null,
        movements,
        files: input.files ?? [],
        savingsGoalPublicId: input.savingsGoalPublicId ?? null,
        tagPublicIds: input.tagPublicIds ?? [],
        assetPublicId: null,
        taxNature: input.taxNature ?? null,
        taxNatureStatus: input.taxNatureStatus ?? null
    };
}

export function createDemoDb(): DemoDb {
    const recurring = seedRecurringHousehold();
    const friendsDirectory = seedFriends();
    const wealth = seedWealth();
    const [refYear, refMonth] = DEMO_REFERENCE_TODAY.split('-').map(Number);
    const calendarIndex = refYear * 12 + refMonth - 1 + demoMonthShift();
    const calendarYear = Math.floor(calendarIndex / 12);
    const calendarMonth = calendarIndex % 12;
    const ubs: Account['bank'] = {
        tierPublicId: 'TIERUBS',
        name: 'UBS',
        bankPublicId: null,
        bankName: 'UBS Switzerland AG',
        bic: 'UBSWCHZH80A',
        iid: '00240'
    };
    return {
        // Banc visuel : thème et langue imposés par le test (vide hors banc).
        settings: {
            ...USER_SETTINGS_DEFAULTS,
            hiddenModules: [],
            navOrder: [],
            // Données déjà complètes : « Pour bien démarrer » n'aurait rien à montrer.
            dashboardHiddenWidgets: ['getting-started'],
            ...visualBenchSettings()
        },
        accounts: [
            account('ACCCOUR', 'Compte courant', 'courant', 4820.4, true, ubs),
            account('ACCSAVE', 'Épargne', 'epargne', 18600, false, ubs),
            account('ACCCASH', 'Espèces', 'cash', 240, false, null),
            account('ACCINV1', 'Compte titres', 'investissement', 3940, false, ubs)
        ],
        categories: [
            tree(category('CATFOOD', 'Courses', 'depense', '#10B981', { icone: 'shopping-cart', spendingKind: 'obligatoire' }), [
                category('CATGROC', 'Supermarché', 'depense', '#10B981', { parentPublicId: 'CATFOOD', icone: 'building-store' }),
                category('CATMRKT', 'Marché', 'depense', '#10B981', { parentPublicId: 'CATFOOD', icone: 'leaf' }),
                category('CATBAKE', 'Boulangerie', 'depense', '#10B981', { parentPublicId: 'CATFOOD', icone: 'coffee' })
            ]),
            tree(category('CATRENT', 'Logement', 'depense', '#4F46E5', { icone: 'home', spendingKind: 'obligatoire' }), [
                category('CATLOYR', 'Loyer', 'depense', '#4F46E5', { parentPublicId: 'CATRENT', icone: 'home' }),
                category('CATFEES', 'Charges', 'depense', '#4F46E5', { parentPublicId: 'CATRENT', icone: 'bolt' }),
                category('CATREPR', 'Entretien', 'depense', '#4F46E5', { parentPublicId: 'CATRENT', icone: 'tools' })
            ]),
            tree(category('CATFUN1', 'Sorties', 'depense', '#F59E0B', { icone: 'music', spendingKind: 'plaisir' }), [
                category('CATREST', 'Restaurants', 'depense', '#F59E0B', { parentPublicId: 'CATFUN1', icone: 'utensils' }),
                category('CATCAFE', 'Cafés', 'depense', '#F59E0B', { parentPublicId: 'CATFUN1', icone: 'coffee' })
            ]),
            tree(category('CATMOVE', 'Transports', 'depense', '#0EA5E9', { icone: 'bus', spendingKind: 'obligatoire' }), [
                category('CATPUBL', 'Transports publics', 'depense', '#0EA5E9', { parentPublicId: 'CATMOVE', icone: 'bus' }),
                category('CATFUEL', 'Carburant', 'depense', '#0EA5E9', { parentPublicId: 'CATMOVE', icone: 'flame' })
            ]),
            tree(category('CATSAL1', 'Salaire', 'revenu', '#2A9D8F', { icone: 'briefcase' }), [
                category('CATSALN', 'Salaire net', 'revenu', '#2A9D8F', { parentPublicId: 'CATSAL1', icone: 'cash' }),
                category('CAT13TH', '13e salaire', 'revenu', '#2A9D8F', { parentPublicId: 'CATSAL1', icone: 'star' })
            ]),
            tree(category('CATHLTH', 'Santé', 'depense', '#EF4444', { icone: 'heart', spendingKind: 'obligatoire' }), [
                category('CATHINS', 'Assurance maladie', 'depense', '#EF4444', {
                    parentPublicId: 'CATHLTH',
                    icone: 'heart',
                    taxNature: 'healthInsurancePremium'
                }),
                category('CATMEDX', 'Soins', 'depense', '#EF4444', {
                    parentPublicId: 'CATHLTH',
                    icone: 'receipt',
                    taxNature: 'medicalExpense'
                })
            ]),
            tree(category('CATSAVE', 'Épargne & prévoyance', 'transfert', '#0D9488', { icone: 'pig-money' }), [
                category('CAT3PIL', '3e pilier', 'transfert', '#0D9488', {
                    parentPublicId: 'CATSAVE',
                    icone: 'pig-money',
                    taxNature: 'pillar3aContribution'
                })
            ])
        ],
        transactions: [
            transaction({
                publicId: 'TXN0001',
                type: 'revenu',
                label: 'Salaire novembre',
                amount: 6200,
                operationDate: '2026-11-01',
                accountPublicId: 'ACCCOUR',
                categoryPublicId: 'CATSALN',
                recurringIncomePublicId: 'RINSAL1'
            }),
            transaction({
                publicId: 'TXN0002',
                type: 'depense',
                label: 'Loyer',
                amount: 1850,
                operationDate: '2026-11-02',
                accountPublicId: 'ACCCOUR',
                categoryPublicId: 'CATLOYR',
                tierPublicId: 'TIERREG',
                tagPublicIds: ['TAGHOME'],
                recurringExpensePublicId: 'REXLOYR'
            }),
            transaction({
                publicId: 'TXN0003',
                type: 'depense',
                label: 'Migros',
                amount: 86.4,
                operationDate: '2026-11-05',
                accountPublicId: 'ACCCOUR',
                categoryPublicId: 'CATGROC',
                tierPublicId: 'TIERMIG',
                tagPublicIds: ['TAGFOOD']
            }),
            transaction({
                publicId: 'TXN0004',
                type: 'depense',
                label: 'CFF',
                amount: 42,
                operationDate: '2026-11-08',
                accountPublicId: 'ACCCOUR',
                categoryPublicId: 'CATPUBL'
            }),
            transaction({
                publicId: 'TXN0005',
                type: 'depense',
                label: 'Restaurant',
                amount: 64.5,
                operationDate: '2026-11-10',
                accountPublicId: 'ACCCOUR',
                categoryPublicId: 'CATREST'
            }),
            transaction({
                publicId: 'TXN0006',
                type: 'transfert',
                label: 'Versement vacances',
                amount: 200,
                operationDate: '2026-11-12',
                accountPublicId: 'ACCCOUR',
                counterpartyAccountPublicId: 'ACCSAVE',
                savingsGoalPublicId: 'GOALVAC'
            }),
            transaction({
                publicId: 'TXN0007',
                type: 'revenu',
                label: 'Salaire octobre',
                amount: 6200,
                operationDate: '2026-10-01',
                accountPublicId: 'ACCCOUR',
                categoryPublicId: 'CATSALN',
                recurringIncomePublicId: 'RINSAL1'
            }),
            transaction({
                publicId: 'TXN0008',
                type: 'depense',
                label: 'Loyer',
                amount: 1850,
                operationDate: '2026-10-02',
                accountPublicId: 'ACCCOUR',
                categoryPublicId: 'CATLOYR',
                tierPublicId: 'TIERREG',
                recurringExpensePublicId: 'REXLOYR'
            }),
            transaction({
                publicId: 'TXN0009',
                type: 'depense',
                label: 'Migros',
                amount: 112.2,
                operationDate: '2026-10-18',
                accountPublicId: 'ACCCOUR',
                categoryPublicId: 'CATGROC',
                tierPublicId: 'TIERMIG'
            }),
            // Nature fiscale : la catégorie suggère, la dernière est déjà confirmée.
            transaction({
                publicId: 'TXN0010',
                type: 'depense',
                label: 'Prime assurance maladie',
                amount: 412,
                operationDate: '2026-11-01',
                accountPublicId: 'ACCCOUR',
                categoryPublicId: 'CATHINS'
            }),
            transaction({
                publicId: 'TXN0011',
                type: 'depense',
                label: 'Dr Martin',
                amount: 95,
                operationDate: '2026-10-22',
                accountPublicId: 'ACCCOUR',
                categoryPublicId: 'CATMEDX'
            }),
            transaction({
                publicId: 'TXN0012',
                type: 'depense',
                label: 'Dentiste',
                files: [{ publicId: 'FILEDEN', nameOriginal: 'facture-dentiste.pdf', sizeBytes: 48200, mimeType: 'application/pdf' }],
                amount: 180,
                operationDate: '2026-10-09',
                accountPublicId: 'ACCCOUR',
                categoryPublicId: 'CATMEDX',
                taxNature: 'medicalExpense',
                taxNatureStatus: 'confirmee'
            }),
            transaction({
                publicId: 'TXN0013',
                type: 'depense',
                label: 'Versement 3e pilier a',
                amount: 2000,
                operationDate: '2026-09-15',
                accountPublicId: 'ACCCOUR',
                categoryPublicId: 'CAT3PIL',
                taxNature: 'pillar3aContribution',
                taxNatureStatus: 'confirmee'
            }),
            transaction({
                publicId: 'TXN0017',
                type: 'depense',
                label: 'Acompte impôts 2026',
                amount: 650,
                operationDate: '2026-03-31',
                accountPublicId: 'ACCCOUR',
                taxNature: 'taxPayment',
                taxNatureStatus: 'confirmee'
            }),
            transaction({
                publicId: 'TXN0016',
                type: 'depense',
                label: 'Rachat 2e pilier',
                amount: 3000,
                operationDate: '2026-10-20',
                accountPublicId: 'ACCCOUR',
                taxNature: 'pillar2BuyIn',
                taxNatureStatus: 'confirmee'
            }),
            transaction({
                publicId: 'TXN0015',
                type: 'depense',
                label: 'Don Croix-Rouge',
                amount: 100,
                operationDate: '2026-06-12',
                accountPublicId: 'ACCCOUR',
                taxNature: 'donation',
                taxNatureStatus: 'confirmee'
            }),
            transaction({
                publicId: 'TXN0014',
                type: 'revenu',
                label: 'Remboursement CSS',
                amount: 120,
                operationDate: '2026-11-05',
                accountPublicId: 'ACCCOUR'
            })
        ],
        budgets: [],
        assets: [
            {
                publicId: 'ASTCAR1',
                name: 'Volkswagen Golf',
                type: 'vehicule',
                estimatedValue: 18500,
                currency: 'CHF',
                acquisitionDate: '2022-06-01',
                acquisitionPrice: 24900,
                description: null,
                notes: null,
                isActive: true,
                lastValuationDate: '2026-10-01',
                isValueFromAccount: false,
                vehicle: {
                    brand: 'Volkswagen',
                    model: 'Golf',
                    vehicleType: 'voiture',
                    fuel: 'essence',
                    firstRegistrationYear: 2019,
                    plate: 'VD 123456',
                    currentMileage: 64200
                },
                crypto: null,
                valuableItem: null,
                savingsAccount: null,
                other: null,
                realEstate: null,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'ASTFLAT',
                name: 'Appartement Lausanne',
                type: 'immobilier',
                estimatedValue: 890000,
                currency: 'CHF',
                acquisitionDate: '2018-03-15',
                acquisitionPrice: 720000,
                description: null,
                notes: null,
                isActive: true,
                lastValuationDate: '2026-09-01',
                isValueFromAccount: false,
                vehicle: null,
                crypto: null,
                valuableItem: null,
                savingsAccount: null,
                other: null,
                realEstate: {
                    details: {
                        propertyType: 'appartement',
                        addressLine1: 'Avenue de Cour 12',
                        addressLine2: null,
                        postalCode: '1007',
                        city: 'Lausanne',
                        country: 'CH',
                        livingAreaM2: 78,
                        landAreaM2: null,
                        rooms: 3.5,
                        bedrooms: 2,
                        bathrooms: 1,
                        floor: 3,
                        hasElevator: true,
                        hasBalcony: true,
                        hasCellar: true,
                        hasGarage: false,
                        constructionYear: 1974,
                        renovationYear: 2016,
                        taxValue: 610000
                    },
                    summary: null
                },
                createdAt: NOW,
                updatedAt: null
            },
            {
                // Avoir 3a hors compte suivi (la démo n'a pas de compte 3a) : prévoyance proposée dans le dossier pour les proches.
                publicId: 'ASTP3A1',
                name: 'Pilier 3a Raiffeisen',
                type: 'compteEpargne',
                estimatedValue: 31400,
                currency: 'CHF',
                acquisitionDate: '2019-01-15',
                acquisitionPrice: null,
                description: null,
                notes: null,
                isActive: true,
                lastValuationDate: '2026-10-31',
                isValueFromAccount: false,
                vehicle: null,
                crypto: null,
                valuableItem: null,
                savingsAccount: {
                    savingsType: 'pilier3a',
                    accountPublicId: null,
                    interestRate: 0.9,
                    isBlocked: true,
                    releaseDate: null
                },
                other: null,
                realEstate: null,
                createdAt: NOW,
                updatedAt: null
            }
        ],
        paymentMethods: [
            {
                publicId: 'PM00001',
                accountPublicId: 'ACCCOUR',
                type: 'carte',
                label: 'Carte UBS',
                reference: null,
                lastFourDigits: '4242',
                expirationDate: '2028-08-31',
                isActive: true,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'PM00002',
                accountPublicId: 'ACCCOUR',
                type: 'twint',
                label: 'TWINT',
                reference: null,
                lastFourDigits: null,
                expirationDate: null,
                isActive: true,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'PM00003',
                accountPublicId: 'ACCCOUR',
                type: 'prelevement',
                label: 'Prélèvement loyer',
                reference: 'Régie du Lac',
                lastFourDigits: null,
                expirationDate: null,
                isActive: true,
                createdAt: NOW,
                updatedAt: null
            }
        ],
        categorizationRules: [],
        tags: [
            {
                publicId: 'TAGFOOD',
                name: 'Courses',
                color: '#10B981',
                transactionCount: 2,
                recurringExpenseCount: 0,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TAGHOME',
                name: 'Maison',
                color: '#4F46E5',
                transactionCount: 1,
                recurringExpenseCount: 0,
                createdAt: NOW,
                updatedAt: null
            }
        ],
        tiers: [
            {
                publicId: 'TIERUBS',
                name: 'UBS',
                nature: 'company',
                email: null,
                phone: null,
                website: 'https://www.ubs.com',
                notes: null,
                roles: ['banque'],
                person: null,
                company: { legalName: 'UBS Switzerland AG', vatNumber: null, companyRegistrationNumber: null },
                organization: null,
                bank: { bankPublicId: 'bank-00240', bankName: 'UBS Switzerland AG', bic: 'UBSWCHZH80A', iid: '00240', countryCode: 'CH' },
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TIERPOF',
                name: 'PostFinance',
                nature: 'company',
                email: null,
                phone: null,
                website: 'https://www.postfinance.ch',
                notes: null,
                roles: ['banque'],
                person: null,
                company: { legalName: 'PostFinance AG', vatNumber: null, companyRegistrationNumber: null },
                organization: null,
                bank: { bankPublicId: 'bank-09000', bankName: 'PostFinance AG', bic: 'POFICHBEXXX', iid: '09000', countryCode: 'CH' },
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TIERRFF',
                name: 'Raiffeisen',
                nature: 'company',
                email: null,
                phone: null,
                website: null,
                notes: null,
                roles: ['banque'],
                person: null,
                company: { legalName: 'Banque Raiffeisen', vatNumber: null, companyRegistrationNumber: null },
                organization: null,
                bank: { bankPublicId: 'bank-80808', bankName: 'Banque Raiffeisen', bic: 'RAIFCH22XXX', iid: '80808', countryCode: 'CH' },
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TIEREMP',
                name: 'Atelier Horizon',
                nature: 'company',
                email: 'rh@atelier-horizon.ch',
                phone: null,
                website: null,
                notes: null,
                roles: ['employeur'],
                person: null,
                company: { legalName: 'Atelier Horizon SA', vatNumber: null, companyRegistrationNumber: null },
                organization: null,
                bank: null,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TIERCSS',
                name: 'CSS Assurance',
                nature: 'company',
                email: null,
                phone: null,
                website: 'https://www.css.ch',
                notes: null,
                roles: ['assurance'],
                person: null,
                company: { legalName: 'CSS Assurance', vatNumber: null, companyRegistrationNumber: null },
                organization: null,
                bank: null,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TIERCFF',
                name: 'CFF',
                nature: 'company',
                email: null,
                phone: null,
                website: 'https://www.cff.ch',
                notes: null,
                roles: ['service'],
                person: null,
                company: { legalName: 'Chemins de fer fédéraux', vatNumber: null, companyRegistrationNumber: null },
                organization: null,
                bank: null,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TIERSWC',
                name: 'Swisscom',
                nature: 'company',
                email: null,
                phone: null,
                website: 'https://www.swisscom.ch',
                notes: null,
                roles: ['service'],
                person: null,
                company: { legalName: 'Swisscom SA', vatNumber: null, companyRegistrationNumber: null },
                organization: null,
                bank: null,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TIERNFL',
                name: 'Netflix',
                nature: 'company',
                email: null,
                phone: null,
                website: null,
                notes: null,
                roles: ['fournisseur'],
                person: null,
                company: { legalName: 'Netflix International', vatNumber: null, companyRegistrationNumber: null },
                organization: null,
                bank: null,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TIERMAR',
                name: 'Marie Dubois',
                nature: 'person',
                email: 'marie.dubois@example.ch',
                phone: '+41 79 000 00 00',
                website: null,
                notes: null,
                roles: ['contactPersonnel'],
                person: { firstName: 'Marie', lastName: 'Dubois', birthDate: null },
                company: null,
                organization: null,
                bank: null,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TIERDOC',
                name: 'Dr Alain Rochat',
                nature: 'person',
                email: null,
                phone: null,
                website: null,
                notes: null,
                roles: ['medecin'],
                person: { firstName: 'Alain', lastName: 'Rochat', birthDate: null },
                company: null,
                organization: null,
                bank: null,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TIERIMP',
                name: 'Administration cantonale des impôts',
                nature: 'administration',
                email: null,
                phone: null,
                website: null,
                notes: 'Canton de Vaud',
                roles: ['administration'],
                person: null,
                company: null,
                organization: null,
                bank: null,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TIERCRX',
                name: 'Croix-Rouge vaudoise',
                nature: 'organization',
                email: null,
                phone: null,
                website: null,
                notes: null,
                roles: ['other'],
                person: null,
                company: null,
                organization: { officialName: 'Croix-Rouge vaudoise', organizationType: 'association' },
                bank: null,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TIERMIG',
                name: 'Migros',
                nature: 'company',
                email: null,
                phone: null,
                website: null,
                notes: null,
                roles: ['fournisseur'],
                person: null,
                company: { legalName: 'Migros', vatNumber: null, companyRegistrationNumber: null },
                organization: null,
                bank: null,
                createdAt: NOW,
                updatedAt: null
            },
            {
                publicId: 'TIERREG',
                name: 'Régie du Lac',
                nature: 'company',
                email: null,
                phone: null,
                website: null,
                iban: 'CH9300762011623852957',
                notes: null,
                roles: ['bailleur'],
                person: null,
                company: { legalName: 'Régie du Lac', vatNumber: null, companyRegistrationNumber: null },
                organization: null,
                bank: null,
                createdAt: NOW,
                updatedAt: null
            }
        ],
        notifications: [
            {
                id: 1,
                type: 'budgetAlert',
                title: 'Budget Courses',
                subtitle: 'Novembre',
                message: 'Les courses approchent de l’enveloppe du mois.',
                metadata: null,
                isRead: false,
                readAt: null,
                link: '/app/planning/budgets/BDGFOOD',
                photoUrl: null,
                createdAt: '2026-11-12T18:00:00.000Z'
            },
            {
                id: 2,
                type: 'other',
                title: 'Bienvenue dans la démo',
                subtitle: null,
                message: 'Ajoutez une transaction : elle reste dans ce navigateur.',
                metadata: null,
                isRead: false,
                readAt: null,
                link: '/app/finances/transactions',
                photoUrl: null,
                createdAt: '2026-11-14T08:00:00.000Z'
            }
        ],
        ...recurring,
        friendsDirectory,
        exchanges: seedDemoExchanges(),
        family: seedDemoFamily(),
        legacyDossier: seedDemoLegacyDossier(),
        legacyContacts: seedDemoLegacyContacts(),
        legacyEntrusted: seedDemoLegacyEntrusted(),
        legacyTasks: {},
        ...wealth,
        contracts: seedContracts(),
        projections: [],
        files: [],
        fileBlobs: {},
        taxReturns: seedTaxReturns(),
        reimbursementLinks: [],
        balanceSnapshots: [],
        imports: [],
        importTemplates: [],
        dataImports: [],
        dataTemplates: [],
        importFiles: {},
        aliases: {
            TIERMIG: [
                {
                    publicId: 'ALS0001',
                    value: 'MIGROS',
                    matchType: 'contains',
                    priority: 0,
                    isActive: true,
                    createdByImport: false,
                    createdAt: NOW,
                    updatedAt: null
                }
            ]
        },
        goals: [],
        calendarEvents: seedDemoCalendarEvents(calendarYear, calendarMonth),
        compoundCalculations: [],
        lamalSaved: [],
        retirementProfile: null,
        assetValuations: {
            ASTCAR1: [{ valuationDate: '2026-10-01', value: 18500, source: 'manuelle', createdAt: NOW, updatedAt: null }],
            ASTFLAT: [{ valuationDate: '2026-09-01', value: 890000, source: 'manuelle', createdAt: NOW, updatedAt: null }]
        },
        assetMileages: {
            ASTCAR1: [{ statementDate: '2026-10-01', kilometrage: 64200, source: 'manuelle', createdAt: NOW }]
        },
        assetMaintenances: {
            ASTCAR1: [
                {
                    publicId: 'MNT0001',
                    maintenanceDate: '2026-06-12',
                    maintenanceType: 'revision',
                    kilometrage: 61000,
                    garageTierPublicId: null,
                    garageTierName: null,
                    cost: 480,
                    currency: 'CHF',
                    transactionPublicId: null,
                    description: 'Révision annuelle',
                    nextMaintenanceDate: null,
                    nextMaintenanceKm: 70000,
                    createdAt: NOW,
                    updatedAt: null
                }
            ]
        }
    };
}

/**
 * Période d'un budget à une date (sa première, par défaut), comme l'API (`BudgetPeriod.Resolve`) : celle qui contient
 * `today`, sinon la première ou la dernière de la série. Elle finit la veille de la suivante, ou à la fin du budget.
 */
export function periodBounds(
    periode: Budget['periode'],
    startDate: string,
    endDate?: string | null,
    today = startDate
): { periodStart: string; periodEnd: string } {
    const [year, month, day] = startDate.split('-').map(Number);
    const step = periode === 'trimestriel' ? 3 : periode === 'annuel' ? 12 : 1;
    // `index` : rang de la période ; le jour de départ, ou le dernier d'un mois plus court
    const startOf = (index: number, shift = 0) => {
        if (periode === 'hebdomadaire') return localYmd(new Date(year, month - 1, day + index * 7 + shift));
        const last = new Date(year, month + index * step, 0).getDate();
        return localYmd(new Date(year, month - 1 + index * step, Math.min(day, last) + shift));
    };
    const target = endDate && endDate < today ? endDate : today;
    let index = 0;
    while (startOf(index + 1) <= target) index += 1;
    const end = startOf(index + 1, -1);
    return { periodStart: startOf(index), periodEnd: endDate && endDate < end ? endDate : end };
}

/** Date civile locale (`YYYY-MM-DD`). `toISOString` donnerait le jour UTC, donc la veille à minuit en Suisse. */
export function localYmd(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
}

/** La catégorie du budget et ses sous-catégories. */
function budgetCategoryIds(db: DemoDb, publicId: string | null): Set<string> | null {
    if (!publicId) return null;
    const ids = new Set([publicId]);
    const root = db.categories.find((item) => item.publicId === publicId);
    for (const child of root?.children ?? []) ids.add(child.publicId);
    return ids;
}

/**
 * Périmètre (comptes, période, hors virements internes) et catégories d'un budget, comme l'API : sert au consommé et au
 * filtre « budget » de la liste des transactions (C-F4). Une autre devise y est, convertie.
 */
export function budgetMatchers(db: DemoDb, budget: Budget) {
    const familyAccounts = new Set(db.accounts.filter((a) => a.isFamily).map((a) => a.publicId));
    const onFamilyAccount = (tx: DemoDb['transactions'][number]) => tx.movements.some((m) => familyAccounts.has(m.accountPublicId));
    const ids = budgetCategoryIds(db, budget.categoryPublicId);
    // comptes du foyer pour un budget commun, hors foyer pour un budget personnel ; catégorie (et enfants) ou toutes
    const inCategory = (categoryPublicId: string | null | undefined) => !ids || ids.has(categoryPublicId ?? '');
    const inScope = (tx: DemoDb['transactions'][number]) =>
        (budget.isFamily ? onFamilyAccount(tx) : !onFamilyAccount(tx)) &&
        tx.operationDate >= budget.periodStart &&
        tx.operationDate <= budget.periodEnd &&
        !internalCounterpart(db, tx);
    return { inScope, inCategory };
}

/**
 * Dépenses, moins la part reliée des remboursements arrivés dans la fenêtre (catégorie de la facture), comme l'API. Les frais
 * de change n'ont pas de catégorie : seul un budget global les compte. Une autre devise est convertie, et détaillée.
 */
function spentForBudget(db: DemoDb, budget: Budget): { spent: number; otherCurrencies: BudgetOtherCurrency[] | null } {
    const { inScope, inCategory } = budgetMatchers(db, budget);
    const others = new Map<string, BudgetOtherCurrency>();
    let spent = 0;
    const count = (amount: number, currency: string) => {
        const value = demoConvert(amount, currency, budget.currency);
        spent += value ?? 0;
        if (currency === budget.currency) return;
        const row = others.get(currency) ?? { currency, amount: 0, convertedAmount: value == null ? null : 0 };
        row.amount = roundMoney(row.amount + amount);
        if (value != null) row.convertedAmount = roundMoney((row.convertedAmount ?? 0) + value);
        others.set(currency, row);
    };
    for (const tx of db.transactions) {
        if (tx.amount == null || !inScope(tx)) continue;
        if (tx.type === 'depense' && inCategory(tx.categoryPublicId)) count(tx.amount, tx.currency);
        if (tx.type === 'transfert' && tx.exchange?.feeAmount && inCategory(null)) count(tx.exchange.feeAmount, tx.currency);
        if (tx.type === 'revenu') {
            for (const part of reimbursementParts(db, tx)) if (inCategory(part.categoryPublicId)) count(-part.amount, tx.currency);
        }
    }
    return { spent: roundMoney(spent), otherCurrencies: others.size ? [...others.values()] : null };
}

export function refreshBudgets(db: DemoDb): void {
    const today = localYmd(new Date());
    for (const budget of db.budgets) {
        Object.assign(budget, periodBounds(budget.periode, budget.startDate, budget.endDate, today));
        const { spent, otherCurrencies } = spentForBudget(db, budget);
        budget.spentAmount = spent;
        budget.otherCurrencies = otherCurrencies;
        // disponible = limite + report (lot 3d) ; la démo ne clôt pas de période, le report vaut 0 sauf donnée importée
        const available = roundMoney(budget.limitAmount + (budget.carriedAmount ?? 0));
        budget.availableAmount = available;
        budget.remainingAmount = roundMoney(available - spent);
        budget.percentUsed = available > 0 ? roundMoney((spent / available) * 100) : 100;
        budget.isCurrent = today >= budget.periodStart && today <= budget.periodEnd;
    }
}

/** Montant compté dans un objectif : ce qui entre sur son compte, ou en sort (négatif), dans sa devise (sinon `null`). */
function goalAmount(tx: Transaction, goal: SavingsGoal): number | null {
    const move = tx.movements.find((item) => item.accountPublicId === goal.accountPublicId);
    if (!move || movementCurrency(tx, move) !== goal.currency) return null;
    return signedAmountForSens(move.amount, move.sens) ?? 0;
}

function goalFromTransactions(db: DemoDb, goal: SavingsGoal): void {
    const linked = db.transactions.flatMap((tx) => {
        const amount = tx.savingsGoalPublicId === goal.publicId ? goalAmount(tx, goal) : null;
        return amount == null ? [] : [{ tx, amount }];
    });
    const contributed = roundMoney(linked.reduce((sum, { amount }) => sum + amount, 0));
    goal.contributedAmount = contributed;
    goal.currentAmount = roundMoney(goal.openingAmount + contributed);
    goal.remainingAmount = roundMoney(Math.max(0, goal.targetAmount - goal.currentAmount));
    goal.percentReached = goal.targetAmount > 0 ? roundMoney((goal.currentAmount / goal.targetAmount) * 100) : 0;
    goal.status = goalStatus(goal);
    goal.isOverdue =
        goal.status === 'active' && !!goal.targetDate && goal.targetDate < localYmd(new Date()) && goal.currentAmount < goal.targetAmount;
    goal.contributions = linked
        .slice()
        .sort((a, b) => b.tx.operationDate.localeCompare(a.tx.operationDate))
        .slice(0, 20)
        .map(({ tx, amount }) => ({
            transactionPublicId: tx.publicId,
            label: tx.label,
            operationDate: tx.operationDate,
            amount
        }));
}

export function refreshGoals(db: DemoDb): void {
    for (const goal of db.goals) goalFromTransactions(db, goal);
}

function seedBudgetsAndGoals(db: DemoDb): void {
    const foodBounds = periodBounds('mensuel', '2026-11-01');
    const funBounds = periodBounds('mensuel', '2026-11-01');
    db.budgets = [
        {
            publicId: 'BDGFOOD',
            name: 'Courses',
            limitAmount: 500,
            currency: 'CHF',
            periode: 'mensuel',
            startDate: '2026-11-01',
            endDate: null,
            isActive: true,
            categoryPublicId: 'CATFOOD',
            ...foodBounds,
            spentAmount: 0,
            remainingAmount: 500,
            percentUsed: 0,
            isCurrent: true,
            createdAt: NOW,
            updatedAt: null
        },
        {
            publicId: 'BDGFUN1',
            name: 'Sorties',
            limitAmount: 200,
            currency: 'CHF',
            periode: 'mensuel',
            startDate: '2026-11-01',
            endDate: null,
            isActive: true,
            categoryPublicId: 'CATFUN1',
            ...funBounds,
            spentAmount: 0,
            remainingAmount: 200,
            percentUsed: 0,
            isCurrent: true,
            createdAt: NOW,
            updatedAt: null
        }
    ];
    db.goals = [
        {
            publicId: 'GOALVAC',
            name: 'Vacances d’été',
            targetAmount: 3000,
            openingAmount: 800,
            expectedReturnRate: null,
            contributedAmount: 0,
            currentAmount: 800,
            remainingAmount: 2200,
            percentReached: 0,
            currency: 'CHF',
            targetDate: '2027-06-01',
            projectedDate: null,
            status: 'active',
            isOverdue: false,
            accountPublicId: 'ACCSAVE',
            contributions: [],
            createdAt: NOW,
            updatedAt: null
        }
    ];
    refreshBudgets(db);
    refreshGoals(db);
}

/** Décalage en mois appliqué à la base courante (0 = dates de référence). */
let monthShift = 0;

/**
 * Fait glisser la base de référence sur le mois de `now` (V6.7) : opérations, budgets, patrimoine et
 * notifications avancent d’autant de mois entiers. Les récurrences ne bougent pas, leurs échéances
 * sont déjà calculées depuis la date du jour. La déclaration d’impôts suit l’année qui contient le
 * plus d’opérations une fois le décalage fait.
 */
export function slideDemoDb(source: DemoDb, now?: Date): DemoDb {
    const months = demoMonthShift(now);
    monthShift = months;
    if (!months) return source;

    const today = now ?? new Date();
    const todayYmd = localYmd(today);
    const skip = new Set<string>([
        ...Object.keys(seedRecurringHousehold()),
        'taxReturns',
        // échéances calculées par rapport à aujourd'hui : décaler le 31 décembre d'une LAMal donnerait le 31 janvier
        'contracts',
        'fileBlobs',
        'imports',
        'importTemplates',
        'dataImports',
        'dataTemplates',
        'importFiles',
        'calendarEvents',
        'family',
        'legacyDossier',
        'legacyContacts',
        'legacyEntrusted'
    ]);
    const slid: Record<string, unknown> = { ...source };
    for (const key of Object.keys(slid)) {
        if (!skip.has(key)) slid[key] = shiftDemoDates(slid[key], months, today);
    }
    const next = slid as DemoDb;

    const taxYear = demoTaxYear(next.transactions.map((tx) => tx.operationDate));
    next.taxReturns = shiftTaxYear(source.taxReturns, taxYear);
    // Les acomptes d’impôts restent dans l’année de la déclaration qu’ils règlent, sans tomber dans le futur.
    for (const tx of next.transactions) {
        if (tx.taxNature !== 'taxPayment') continue;
        const original = source.transactions.find((item) => item.publicId === tx.publicId);
        if (!original) continue;
        const due = shiftYmd(original.operationDate, (taxYear - DEMO_REFERENCE_TAX_YEAR) * 12);
        tx.operationDate = due <= todayYmd ? due : todayYmd;
        tx.label = original.label.replaceAll(String(DEMO_REFERENCE_TAX_YEAR), String(taxYear));
    }

    refreshBudgets(next);
    refreshGoals(next);
    return next;
}

function freshDemoDb(): DemoDb {
    const fresh = createDemoDb();
    if (!VISUAL_BENCH) seedEuroAccount(fresh);
    seedBudgetsAndGoals(fresh);
    // lignes importées des récurrences et solde repris des comptes de la démo, puis glissées avec le reste
    fresh.projections = seedProjections(fresh);
    const slid = slideDemoDb(fresh);
    linkSeedDues(slid);
    if (!VISUAL_BENCH) seedBalanceSnapshots(slid);
    return slid;
}

let db = freshDemoDb();

export function demoDb(): DemoDb {
    return db;
}

export function resetDemoDb(): void {
    db = freshDemoDb();
    resetDemoMe();
    // étapes validées, montants lus d'un PDF… : la démo repart de zéro et ne laisse rien sur l'appareil
    clearDemoDeviceStorage();
}

export function applyMovement(tx: Transaction, sign: 1 | -1): void {
    for (const move of tx.movements) {
        if (move.amount == null) continue;
        const acc = db.accounts.find((item) => item.publicId === move.accountPublicId);
        if (!acc || acc.currentBalance == null) continue;
        const delta = move.sens === 'credit' ? move.amount : -move.amount;
        acc.currentBalance = roundMoney(acc.currentBalance + sign * delta);
    }
}

export function buildMovements(
    type: TransactionType,
    accountPublicId: string,
    amount: number,
    counterparty?: string | null,
    /** Montant reçu d'un transfert entre devises ; absent = le même montant des deux côtés. */
    received?: number | null
): TransactionMovement[] {
    if (type === 'transfert') {
        return [movement(accountPublicId, amount, 'debit'), movement(counterparty ?? '', received ?? amount, 'credit')];
    }
    return [movement(accountPublicId, amount, type === 'revenu' ? 'credit' : 'debit')];
}

export function emptyPage(query: URLSearchParams, pageSizeDefault = 20) {
    const page = Math.max(1, Number(query.get('page') ?? 1) || 1);
    const pageSize = Math.max(1, Number(query.get('pageSize') ?? pageSizeDefault) || pageSizeDefault);
    return { items: [] as unknown[], page, pageSize, totalCount: 0 };
}

export function pageOf<T>(items: T[], query: URLSearchParams, pageSizeDefault = 50) {
    const page = Math.max(1, Number(query.get('page') ?? 1) || 1);
    const pageSize = Math.max(1, Number(query.get('pageSize') ?? pageSizeDefault) || pageSizeDefault);
    const start = (page - 1) * pageSize;
    return { items: items.slice(start, start + pageSize), page, pageSize, totalCount: items.length };
}

/** Élément du patrimoine : `value` est dans la devise de base, `amount` dans la sienne. */
type WorthItem = { type: string; currency: string; amount: number; value: number };

const sumValues = (items: readonly WorthItem[]) => roundMoney(items.reduce((sum, item) => sum + item.value, 0));

/** Prêts et dettes partagées en cours : personnels, jamais dans le total du foyer. */
function friendsRows(owedToMe: boolean) {
    return {
        loans: db.personalLoans.filter((row) => row.direction === (owedToMe ? 'pret' : 'emprunt') && row.status === 'active'),
        debts: db.sharedDebts.filter(
            (row) => row.role === (owedToMe ? 'creditor' : 'debtor') && row.status !== 'canceled' && row.remainingAmount > 0
        )
    };
}

/** Comptes, biens et passifs actifs du périmètre, convertis dans `base` au cours figé de la démo. */
function worthSlice(family: boolean, base: string) {
    const inScope = (item: { isFamily?: boolean }) => (family ? item.isFamily === true : !item.isFamily);
    const item = (type: string, currency: string, amount: number): WorthItem => ({
        type,
        currency,
        amount,
        value: demoConvert(amount, currency, base) ?? 0
    });
    const friends = (owedToMe: boolean) => {
        if (family) return [];
        const { loans, debts } = friendsRows(owedToMe);
        return [
            ...loans.map((row) => item(owedToMe ? 'pretAccorde' : 'emprunt', row.currency, row.remainingAmount)),
            ...debts.map((row) => item('dettePartagee', row.currency, row.remainingAmount))
        ];
    };
    // un compte de crédit à découvert est une dette
    const isDebt = (row: Account) => row.type === 'credit' && (row.currentBalance ?? 0) < 0;
    const live = db.accounts.filter((row) => row.isActive && inScope(row));
    const accounts = live.filter((row) => !isDebt(row)).map((row) => item(row.type, row.currency, row.currentBalance ?? 0));
    const assets = [
        // une épargne adossée à un compte est déjà comptée dans le compte
        ...db.assets
            .filter((row) => row.isActive && inScope(row) && !row.isValueFromAccount)
            .map((row) => item(row.type, row.currency, row.estimatedValue)),
        ...friends(true)
    ];
    const activeLiabilities = [
        ...live.filter(isDebt).map((row) => item('compteCredit', row.currency, -(row.currentBalance ?? 0))),
        ...db.liabilities
            .filter((row) => row.status === 'active' && inScope(row))
            .map((row) => item(row.type, row.currency, row.remainingAmount)),
        ...friends(false)
    ];
    const totalAccounts = sumValues(accounts);
    const totalAssets = sumValues(assets);
    const totalLiabilities = sumValues(activeLiabilities);
    const investments = sumValues(accounts.filter((row) => row.type === 'investissement' || row.type === 'crypto'));
    return {
        totalAccounts,
        totalAssets,
        totalLiabilities,
        netWorth: roundMoney(totalAccounts + totalAssets - totalLiabilities),
        investments,
        accounts,
        assets,
        activeLiabilities,
        converted: convertedWorth(base, accounts, assets, activeLiabilities)
    };
}

/** Détail des autres devises, déjà comprises dans les totaux. */
function convertedWorth(
    base: string,
    accounts: readonly WorthItem[],
    assets: readonly WorthItem[],
    liabilities: readonly WorthItem[]
): NetWorthConverted[] {
    const all = [...accounts, ...assets, ...liabilities];
    const currencies = [...new Set(all.map((row) => row.currency))].filter((currency) => currency !== base).sort();
    return currencies.flatMap((currency) => {
        const rate = demoRate(currency, base, localYmd(new Date()));
        if (!rate) return [];
        const mine = (rows: readonly WorthItem[]) => rows.filter((row) => row.currency === currency);
        const net = (field: 'amount' | 'value') =>
            roundMoney(
                [...mine(accounts), ...mine(assets)].reduce((sum, row) => sum + row[field], 0) -
                    mine(liabilities).reduce((sum, row) => sum + row[field], 0)
            );
        return [
            {
                ...rate,
                accountsCount: mine(accounts).length,
                assetsCount: mine(assets).length,
                liabilitiesCount: mine(liabilities).length,
                amount: net('amount'),
                convertedAmount: net('value')
            }
        ];
    });
}

function worthBuckets(
    slice: ReturnType<typeof worthSlice>
): Pick<NetWorthOverview, 'accountsByType' | 'assetsByType' | 'liabilitiesByType'> {
    const bucket = (rows: readonly WorthItem[], type: string) => {
        const items = rows.filter((row) => row.type === type);
        return { type, count: items.length, total: sumValues(items) };
    };
    const types = (rows: readonly WorthItem[]) => [...new Set(rows.map((row) => row.type))];
    return {
        accountsByType: types(slice.accounts).map((type) => bucket(slice.accounts, type)),
        assetsByType: types(slice.assets).map((type) => bucket(slice.assets, type)),
        liabilitiesByType: types(slice.activeLiabilities).map((type) => bucket(slice.activeLiabilities, type))
    };
}

export function netWorthOverview(scope?: string | null): NetWorthOverview {
    const base = currencyOr(db.settings.defaultCurrency, 'CHF');
    const personal = worthSlice(false, base);
    const familySlice = worthSlice(true, db.family?.currency ?? base);
    const owed = (owedToMe: boolean) => {
        const { loans, debts } = friendsRows(owedToMe);
        return roundMoney([...loans, ...debts].reduce((sum, row) => sum + (demoConvert(row.remainingAmount, row.currency, base) ?? 0), 0));
    };
    const household: NetWorthHousehold | null = db.family
        ? {
              currency: db.family.currency,
              totalAccounts: familySlice.totalAccounts,
              totalAssets: familySlice.totalAssets,
              totalLiabilities: familySlice.totalLiabilities,
              netWorth: familySlice.netWorth,
              investments: familySlice.investments,
              investmentsWithoutQuote: 0,
              ...worthBuckets(familySlice),
              converted: familySlice.converted,
              excluded: []
          }
        : null;
    const foyer = scope === 'foyer' && household != null;
    const shown = foyer ? familySlice : personal;
    return {
        currency: foyer ? household!.currency : base,
        asOf: new Date().toISOString().slice(0, 10),
        totalAccounts: shown.totalAccounts,
        totalAssets: shown.totalAssets,
        totalLiabilities: shown.totalLiabilities,
        netWorth: shown.netWorth,
        investments: shown.investments,
        investmentsWithoutQuote: 0,
        ...worthBuckets(shown),
        friendsBalance: foyer ? { receivable: 0, payable: 0 } : { receivable: owed(true), payable: owed(false) },
        converted: shown.converted,
        excluded: [],
        lastSnapshot: foyer
            ? null
            : {
                  periode: shiftYmd('2026-10-01', monthShift),
                  netWorth: shown.netWorth - 1200,
                  delta: 1200
              },
        household
    };
}

export function netWorthSnapshots(): NetWorthSnapshot[] {
    const current = netWorthOverview();
    const months = ['2026-06-01', '2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01'].map((month) =>
        shiftYmd(month, monthShift)
    );
    // Période par défaut des graphiques (réglage `netWorthChartMonths`), comme l'API sans début demandé.
    const shown = months.slice(-Math.max(1, demoDb().settings.netWorthChartMonths ?? months.length));
    return shown.map((periode, index) => {
        const netWorth = roundMoney(current.netWorth - (shown.length - 1 - index) * 1800);
        return {
            periode,
            totalAccounts: current.totalAccounts,
            totalAssets: current.totalAssets,
            totalLiabilities: current.totalLiabilities,
            netWorth,
            monthlyIncome: 6200,
            monthlyExpenses: 2100,
            savingsRate: 66,
            currency: current.currency,
            computedAt: `${periode}T06:00:00.000Z`
        };
    });
}

export function currencyOr(value: unknown, fallback: Currency): Currency {
    return value === 'EUR' || value === 'USD' || value === 'GBP' || value === 'CHF' ? value : fallback;
}

export function goalStatus(goal: SavingsGoal): SavingsGoalStatus {
    if (goal.status === 'abandonne') return 'abandonne';
    return goal.currentAmount >= goal.targetAmount ? 'atteint' : 'active';
}
