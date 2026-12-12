import { describe, expect, it } from 'vitest';
import type { Account } from '@/features/accounts/types';
import type { Asset } from '@/features/assets/types';
import type { FileDto } from '@/features/files/types';
import type { Position } from '@/features/investments/types';
import type { Liability } from '@/features/liabilities/types';
import type { PersonalLoan } from '@/features/personal-loans/types';
import type { RecurringExpense } from '@/features/recurring-payments/types';
import type { RetirementProfile } from '@/features/retirement/types';
import type { SharedDebt } from '@/features/shared-debts/types';
import type { Tier } from '@/features/tiers/types';
import { mapAccounts, mapInvestmentPositions, positionEntityId } from '@/features/legacy/prefill/map-accounts';
import { mapAssets } from '@/features/legacy/prefill/map-assets';
import { mapLiabilities, mapPersonalLoans, mapSharedDebts } from '@/features/legacy/prefill/map-debts';
import { mapFiles } from '@/features/legacy/prefill/map-files';
import { isLegacyAdvisorTier, mapRetirementProfile, mapTiers, RETIREMENT_PROFILE_ENTITY_ID } from '@/features/legacy/prefill/map-people';
import { mapInsurances, mapLeasings, mapRecurringExpenses } from '@/features/legacy/prefill/map-recurring';
import { coveredExpenseIds, mapContracts } from '@/features/legacy/prefill/map-contracts';
import type { Contract } from '@/features/contracts/types';

const CIPHER = 'enc:v1:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

const account = (over: Partial<Account>): Account =>
    ({
        publicId: 'A1',
        name: 'Account 1',
        type: 'courant',
        currency: 'CHF',
        currentBalance: 100,
        iban: null,
        accountNumber: null,
        institutionName: 'Institution 1',
        bank: null,
        isActive: true,
        isOwned: true,
        hiddenFields: [],
        ...over
    }) as Account;

const asset = (over: Partial<Asset>): Asset =>
    ({
        publicId: 'S1',
        name: 'Asset 1',
        type: 'other',
        estimatedValue: 10,
        currency: 'CHF',
        isActive: true,
        vehicle: null,
        crypto: null,
        valuableItem: null,
        savingsAccount: null,
        other: null,
        realEstate: null,
        ...over
    }) as Asset;

describe('comptes et positions', () => {
    it('comptes actifs possédés ou du foyer ; un IBAN illisible n’est jamais copié', () => {
        const proposals = mapAccounts([
            account({ publicId: 'A1', iban: 'CH00 0000 0000 0000 0000 0' }),
            account({ publicId: 'A2', iban: CIPHER, accountNumber: null }),
            account({ publicId: 'A3', isActive: false }),
            account({ publicId: 'A4', isOwned: false }),
            account({ publicId: 'A5', isOwned: false, isFamily: true }),
            account({ publicId: 'A6', hiddenFields: ['balance'] })
        ]);
        expect(proposals.map((p) => p.entityPublicId)).toEqual(['A1', 'A2', 'A5', 'A6']);
        expect(proposals[0]).toMatchObject({
            section: 'accounts',
            entityType: 'account',
            title: 'Account 1',
            snapshot: {
                v: 1,
                name: 'Account 1',
                institution: 'Institution 1',
                reference: 'CH00 0000 0000 0000 0000 0',
                amount: 100,
                currency: 'CHF'
            }
        });
        expect(proposals[1].snapshot.reference).toBeUndefined();
        expect(JSON.stringify(proposals)).not.toContain('enc:v1:');
        expect(proposals[3].snapshot.amount).toBeUndefined();
    });

    it('positions ouvertes : identifiant dérivé stable, au format du lien', () => {
        const id = positionEntityId('ACC', 'INS');
        expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
        expect(positionEntityId('ACC', 'INS')).toBe(id);
        expect(positionEntityId('ACC2', 'INS')).not.toBe(id);

        const positions = [
            {
                instrument: { publicId: 'INS', name: 'Instrument', symbol: 'SYM', isin: 'XX0000000000', currency: 'CHF' },
                quantity: 3,
                marketValue: 30
            },
            { instrument: { publicId: 'OLD', name: 'Closed', symbol: 'OLD', isin: null, currency: 'CHF' }, quantity: 0, marketValue: 0 }
        ] as unknown as Position[];
        const proposals = mapInvestmentPositions({ publicId: 'ACC', name: 'Account', institutionName: 'Institution' }, positions);
        expect(proposals).toHaveLength(1);
        expect(proposals[0]).toMatchObject({
            entityType: 'investmentPosition',
            entityPublicId: id,
            section: 'accounts',
            snapshot: {
                name: 'Instrument',
                institution: 'Institution',
                reference: 'XX0000000000',
                amount: 30,
                details: { account: 'Account', quantity: '3' }
            }
        });
    });
});

describe('actifs', () => {
    it('range chaque actif dans sa partie ; un actif vendu n’est pas proposé', () => {
        const proposals = mapAssets([
            asset({ publicId: 'P3A', type: 'compteEpargne', savingsAccount: { savingsType: 'pilier3a' } as Asset['savingsAccount'] }),
            asset({
                publicId: 'SAV',
                type: 'compteEpargne',
                savingsAccount: { savingsType: 'epargneClassique' } as Asset['savingsAccount']
            }),
            asset({
                publicId: 'CRY',
                type: 'crypto',
                crypto: { name: 'C', symbol: 'C', quantity: 1, platform: 'Platform', walletAddress: 'secret-like' } as Asset['crypto']
            }),
            asset({
                publicId: 'HOME',
                type: 'immobilier',
                realEstate: {
                    details: { addressLine1: 'Street 1', postalCode: '1000', city: 'City' },
                    summary: null
                } as unknown as Asset['realEstate']
            }),
            asset({ publicId: 'CAR', type: 'vehicule', vehicle: { brand: 'Brand', model: 'Model', plate: CIPHER } as Asset['vehicle'] }),
            asset({
                publicId: 'VAL',
                type: 'objetValeur',
                valuableItem: { storageLocation: 'Place', serialNumber: 'SN' } as Asset['valuableItem']
            }),
            asset({ publicId: 'SOLD', isActive: false })
        ]);
        const sectionOf = Object.fromEntries(proposals.map((p) => [p.entityPublicId, p.section]));
        expect(sectionOf).toEqual({
            P3A: 'pension',
            SAV: 'accounts',
            CRY: 'accounts',
            HOME: 'property',
            CAR: 'valuables',
            VAL: 'valuables'
        });
        const byId = Object.fromEntries(proposals.map((p) => [p.entityPublicId, p.snapshot]));
        expect(byId.P3A.details).toEqual({ pillar: '3a' });
        expect(byId.CRY).toMatchObject({ institution: 'Platform' });
        expect(JSON.stringify(byId.CRY)).not.toContain('secret-like');
        expect(byId.HOME.reference).toBe('Street 1, 1000 City');
        expect(byId.CAR.reference).toBeUndefined();
        expect(byId.VAL.reference).toBe('Place');
        expect(JSON.stringify(byId.VAL)).not.toContain('SN');
    });
});

describe('dettes', () => {
    it('passifs ouverts ; une hypothèque liée à un bien va en « immobilier »', () => {
        const liabilities = [
            {
                publicId: 'L1',
                name: 'Mortgage',
                type: 'hypotheque',
                status: 'active',
                assetPublicId: 'HOME',
                lenderTierName: 'Lender',
                remainingAmount: 5,
                currency: 'CHF'
            },
            {
                publicId: 'L2',
                name: 'Credit',
                type: 'credit',
                status: 'active',
                assetPublicId: null,
                lenderTierName: null,
                remainingAmount: 1,
                currency: 'CHF'
            },
            { publicId: 'L3', name: 'Done', type: 'credit', status: 'rembourse', assetPublicId: null, remainingAmount: 0, currency: 'CHF' }
        ] as Liability[];
        const proposals = mapLiabilities(liabilities, new Set(['HOME']));
        expect(proposals.map((p) => [p.entityPublicId, p.section])).toEqual([
            ['L1', 'property'],
            ['L2', 'debts']
        ]);
        expect(proposals[0].snapshot).toMatchObject({ institution: 'Lender', amount: 5 });
    });

    it('prêts et dettes partagées ouverts, avec leur sens', () => {
        const loans = [
            {
                publicId: 'P1',
                direction: 'pret',
                label: null,
                counterpartName: 'Person',
                status: 'active',
                remainingAmount: 2,
                currency: 'CHF'
            },
            {
                publicId: 'P2',
                direction: 'emprunt',
                label: 'Loan',
                counterpartName: 'Person',
                status: 'annule',
                remainingAmount: 0,
                currency: 'CHF'
            }
        ] as PersonalLoan[];
        expect(mapPersonalLoans(loans)).toEqual([
            expect.objectContaining({
                entityType: 'personalLoan',
                entityPublicId: 'P1',
                title: 'Person',
                snapshot: expect.objectContaining({ details: { direction: 'lent' } })
            })
        ]);
        const debts = [
            {
                publicId: 'D1',
                role: 'debtor',
                label: 'Debt',
                counterpart: { firstName: 'First', name: 'Last' },
                status: 'aRembourser',
                remainingAmount: 3,
                currency: 'CHF',
                dueDate: null
            },
            {
                publicId: 'D2',
                role: 'creditor',
                label: 'Closed',
                counterpart: {},
                status: 'remboursee',
                remainingAmount: 0,
                currency: 'CHF'
            }
        ] as unknown as SharedDebt[];
        expect(mapSharedDebts(debts)).toEqual([
            expect.objectContaining({
                entityPublicId: 'D1',
                section: 'debts',
                snapshot: expect.objectContaining({ institution: 'First Last', details: { direction: 'borrowed' } })
            })
        ]);
    });
});

describe('charges récurrentes', () => {
    const expense = (over: Partial<RecurringExpense>) =>
        ({
            publicId: 'R',
            name: 'Expense',
            expenseType: 'abonnement',
            isActive: true,
            plannedAmount: 9,
            currency: 'CHF',
            tierPublicId: 'T1',
            endDate: null,
            ...over
        }) as RecurringExpense;
    const tiers = new Map([['T1', 'Provider']]);
    const expenses = [
        expense({
            publicId: 'INS',
            expenseType: 'assurance',
            insurance: { policyNumber: 'POL-1', renewalDate: '2027-01-01' } as RecurringExpense['insurance']
        }),
        expense({ publicId: 'LEA', expenseType: 'leasing' }),
        expense({ publicId: 'SUB' }),
        expense({ publicId: 'RENT', expenseType: 'loyer' }),
        expense({ publicId: 'TRF', expenseType: 'virement' }),
        expense({ publicId: 'OFF', isActive: false })
    ];

    it('assurance, leasing, loyer et autres charges actives ; ni virement permanent ni charge arrêtée', () => {
        expect(mapInsurances(expenses, tiers)).toEqual([
            expect.objectContaining({
                entityType: 'insurance',
                entityPublicId: 'INS',
                section: 'insurance',
                snapshot: expect.objectContaining({ institution: 'Provider', reference: 'POL-1', details: { renewalDate: '2027-01-01' } })
            })
        ]);
        expect(mapLeasings(expenses, tiers).map((p) => [p.entityPublicId, p.section])).toEqual([['LEA', 'debts']]);
        expect(mapRecurringExpenses(expenses, tiers).map((p) => [p.entityPublicId, p.section])).toEqual([
            ['SUB', 'contracts'],
            ['RENT', 'property']
        ]);
    });

    it('une charge liée à un contrat reste connue mais n’est plus proposée', () => {
        const covered = new Set(['INS', 'SUB']);
        expect(mapInsurances(expenses, tiers, covered)[0]).toMatchObject({ entityPublicId: 'INS', suggested: false });
        expect(mapRecurringExpenses(expenses, tiers, covered).map((p) => [p.entityPublicId, p.suggested])).toEqual([
            ['SUB', false],
            ['RENT', undefined]
        ]);
    });
});

describe('personnes et prévoyance', () => {
    const tier = (over: Partial<Tier>) =>
        ({
            publicId: 'T',
            name: 'Tier',
            nature: 'company',
            roles: [],
            phone: null,
            email: null,
            company: null,
            organization: null,
            ...over
        }) as Tier;

    it('rôles de conseiller, et une personne de banque ou d’assurance (pas l’établissement)', () => {
        expect(isLegacyAdvisorTier(tier({ roles: ['medecin'], nature: 'person' }))).toBe(true);
        expect(isLegacyAdvisorTier(tier({ roles: ['employeur'] }))).toBe(true);
        expect(isLegacyAdvisorTier(tier({ roles: ['banque'] }))).toBe(false);
        expect(isLegacyAdvisorTier(tier({ roles: ['banque'], nature: 'person' }))).toBe(true);
        expect(isLegacyAdvisorTier(tier({ roles: ['fournisseur'] }))).toBe(false);
        const proposals = mapTiers([
            tier({ publicId: 'T1', roles: ['contactPersonnel'], nature: 'person', phone: CIPHER, email: 'name@example.test' })
        ]);
        expect(proposals[0]).toMatchObject({
            entityType: 'tier',
            section: 'people',
            snapshot: { details: { email: 'name@example.test' } }
        });
    });

    it('profil de prévoyance enregistré, sous un libellé fixe', () => {
        expect(mapRetirementProfile({ input: null, updatedAt: null }, 'Label')).toEqual([]);
        const profile = {
            input: { avsMonthlyPension: 2000, lppCapital: 100000, lppAnnualPension: 0, pillar3aCapital: 0 },
            updatedAt: null
        } as unknown as RetirementProfile;
        expect(mapRetirementProfile(profile, 'Label')).toEqual([
            expect.objectContaining({
                entityType: 'retirementProfile',
                entityPublicId: RETIREMENT_PROFILE_ENTITY_ID,
                section: 'pension',
                title: 'Label',
                snapshot: { v: 1, name: 'Label', details: { avsMonthlyPension: '2000', lppCapital: '100000' } }
            })
        ]);
    });
});

describe('fichiers', () => {
    it('type reconnu de référence : proposé ; autre : connu sans être proposé', () => {
        const files = [
            { publicId: 'F1', nameOriginal: 'document-1.pdf', documentDate: '2026-01-31' },
            { publicId: 'F2', nameOriginal: 'document-2.pdf', documentDate: null },
            { publicId: 'F3', nameOriginal: CIPHER, documentDate: null }
        ] as FileDto[];
        const kinds: Record<string, 'lppCertificate' | 'receipt'> = { F1: 'lppCertificate', F2: 'receipt' };
        const proposals = mapFiles(files, (id) => kinds[id] ?? null);
        expect(proposals.map((p) => [p.entityPublicId, p.section, p.suggested])).toEqual([
            ['F1', 'originals', undefined],
            ['F2', 'originals', false]
        ]);
        expect(proposals[0].snapshot.details).toEqual({ documentDate: '2026-01-31' });
    });
});

describe('contrats', () => {
    const contract = (over: Partial<Contract>) =>
        ({
            publicId: 'C',
            name: 'Contrat',
            type: 'abonnement',
            status: 'active',
            tierName: 'Swisscom',
            contractNumber: null,
            cancellationDeadline: '2027-01-31',
            nextPossibleEnd: '2027-04-30',
            expenses: [],
            ...over
        }) as Contract;

    it('range chaque contrat comme sa charge ; un contrat terminé est connu sans être proposé', () => {
        const contracts = [
            contract({
                publicId: 'INS',
                type: 'assurance',
                contractNumber: 'POL-9',
                expenses: [
                    { publicId: 'R1', name: 'Prime', amount: 42, currency: 'CHF', frequency: 'mensuel', endDate: null, isActive: true }
                ]
            }),
            contract({ publicId: 'BAIL', type: 'loyer' }),
            contract({ publicId: 'CAR', type: 'leasing' }),
            contract({ publicId: 'MOB' }),
            contract({ publicId: 'OLD', status: 'resilie' })
        ];
        const proposals = mapContracts(contracts);
        expect(proposals.map((p) => [p.entityPublicId, p.section, p.suggested])).toEqual([
            ['INS', 'insurance', undefined],
            ['BAIL', 'property', undefined],
            ['CAR', 'debts', undefined],
            ['MOB', 'contracts', undefined],
            ['OLD', 'contracts', false]
        ]);
        expect(proposals[0]).toMatchObject({
            entityType: 'contract',
            snapshot: expect.objectContaining({
                institution: 'Swisscom',
                reference: 'POL-9',
                amount: 42,
                details: { cancellationDeadline: '2027-01-31', nextPossibleEnd: '2027-04-30' }
            })
        });
        expect([...coveredExpenseIds(contracts)]).toEqual(['R1']);
    });
});
