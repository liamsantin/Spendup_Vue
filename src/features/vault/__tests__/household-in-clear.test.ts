import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { isCipher } from '@/features/vault/crypto';
import { useVaultStore } from '@/features/vault/stores/vault-store';

/**
 * Coffre et foyer (bug n° 228) : ce qui se lit à plusieurs part en clair, le personnel part chiffré. L'API est remplacée par
 * un écho : elle rend ce qu'elle a reçu, et les tests lisent ce qui est parti.
 */
const authMock = vi.hoisted(() => ({ user: { userPublicId: 'U1', hasPassword: true } }));
vi.mock('@/features/auth/stores/auth-store', () => ({ useAuthStore: () => authMock }));
vi.mock('@/features/vault/api', () => ({
    vaultApi: { status: vi.fn(async () => ({ exists: true, state: 'active', allowedScope: 'extended' })) }
}));
const net = vi.hoisted(() => ({ rows: new Map<string, unknown>(), sent: [] as { url: string; body: Record<string, unknown> }[] }));
vi.mock('@/utils/helpers/fetch-helpers', () => {
    const write = async (url: string, body: Record<string, unknown> = {}) => {
        net.sent.push({ url, body });
        const id = url.split('/')[3] ?? (body.publicId as string) ?? 'nouveau';
        const row = { ...(net.rows.get(id) as object), ...body, publicId: id, isFamily: body.family ?? undefined };
        return { ...row, isFamily: row.isFamily ?? (net.rows.get(id) as { isFamily?: boolean } | undefined)?.isFamily ?? false };
    };
    const get = async (url: string) => net.rows.get(url.split('/')[3] ?? '') ?? { items: [], page: 1, pageSize: 50, totalCount: 0 };
    return { fetchWrapper: { get, post: write, put: write, patch: write, delete: vi.fn(), postForm: write } };
});

import { accountsApi } from '@/features/accounts/api';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import type { Account, CreateAccountPayload, UpdateAccountPayload } from '@/features/accounts/types';
import { encryptAccountPayload, openForFamily } from '@/features/accounts/vault-fields';
import { emptyAssetFormFields } from '@/features/assets/payload';
import { useAssetsStore } from '@/features/assets/stores/assets-store';
import { fileToFormFields } from '@/features/files/payload';
import { useFilesStore } from '@/features/files/stores/files-store';
import type { FileDto } from '@/features/files/types';
import { taxApi } from '@/features/tax/api';
import type { UpdateTaxReturnPayload } from '@/features/tax/types';
import { emptyTierFormFields } from '@/features/tiers/payload';
import { useTiersStore } from '@/features/tiers/stores/tiers-store';

const IBAN = 'CH9300762011623852957';
const last = () => net.sent[net.sent.length - 1].body;

const account = (overrides: Partial<Account> = {}) =>
    ({
        publicId: 'compte',
        name: 'Ménage',
        type: 'cash',
        currency: 'CHF',
        initialBalance: 0,
        currentBalance: 0,
        iban: null,
        accountNumber: null,
        color: null,
        institutionTierPublicId: null,
        institutionName: null,
        bank: null,
        isPrimary: false,
        isActive: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: null,
        isOwned: true,
        myRole: 'owner',
        hiddenFields: [],
        ...overrides
    }) as Account;

describe('Coffre ouvert : le foyer en clair, le personnel chiffré', () => {
    beforeEach(async () => {
        createTestPinia();
        net.rows.clear();
        net.sent.length = 0;
        const vault = useVaultStore();
        await vault.prepareRegistration('Secret123');
        await vault.commitRegistration();
    }, 20_000);

    it.each([
        { family: true, encrypted: false },
        { family: false, encrypted: true }
    ])('création, foyer $family : compte, tiers et bien chiffrés $encrypted', async ({ family, encrypted }) => {
        const plan = family ? { family: true } : {};
        await useAccountsStore().createAccount({
            name: 'Ménage',
            type: 'cash',
            currency: 'CHF',
            initialBalance: 0,
            iban: IBAN,
            accountNumber: '12-34',
            ...plan
        } as CreateAccountPayload);
        expect([isCipher(last().iban as string), isCipher(last().accountNumber as string)]).toEqual([encrypted, encrypted]);

        await useTiersStore().createTier({ ...emptyTierFormFields('company'), name: 'Garage', phone: '+41 21 000 00 00', family });
        expect(isCipher(last().phone as string)).toBe(encrypted);

        const fields = emptyAssetFormFields({ type: 'vehicule', currency: 'CHF' });
        Object.assign(fields, { name: 'Voiture', estimatedValue: '5000', notes: 'Pneus au garage', family });
        Object.assign(fields.vehicle, { brand: 'VW', model: 'Polo', vehicleType: 'voiture', plate: 'VD 1' });
        await useAssetsStore().createAsset(fields);
        const sent = last() as { notes: string; vehicle: { plate: string } };
        expect([isCipher(sent.notes), isCipher(sent.vehicle.plate)]).toEqual([encrypted, encrypted]);
    });

    it.each([
        { family: true, encrypted: false },
        { family: false, encrypted: true }
    ])('modification, foyer $family : compte, tiers, bien et fichier chiffrés $encrypted', async ({ family, encrypted }) => {
        net.rows.set('compte', account({ isFamily: family, familyCanManage: family }));
        const accounts = useAccountsStore();
        await accounts.loadAccountDetail('compte');
        await accounts.updateAccount('compte', {
            name: 'Ménage',
            type: 'cash',
            currency: 'CHF',
            initialBalance: 0,
            iban: IBAN,
            accountNumber: null,
            color: null,
            isPrimary: false
        } as UpdateAccountPayload);
        expect(isCipher(last().iban as string)).toBe(encrypted);

        const tiers = useTiersStore();
        const tier = { ...emptyTierFormFields('company'), name: 'Garage', family };
        await tiers.createTier(tier);
        net.rows.set('nouveau', { isFamily: family });
        await tiers.updateTier('nouveau', { ...tier, phone: '+41 21 000 00 00' });
        expect(isCipher(last().phone as string)).toBe(encrypted);

        const assets = useAssetsStore();
        const fields = emptyAssetFormFields({ type: 'vehicule', currency: 'CHF' });
        Object.assign(fields, { name: 'Voiture', estimatedValue: '5000', family });
        Object.assign(fields.vehicle, { brand: 'VW', model: 'Polo', vehicleType: 'voiture' });
        await assets.createAsset(fields);
        await assets.updateAsset('nouveau', { ...fields, notes: 'Pneus au garage' });
        expect(isCipher(last().notes as string)).toBe(encrypted);

        const file = {
            publicId: 'fichier',
            nameOriginal: 'bail.pdf',
            extension: 'pdf',
            mimeType: 'application/pdf',
            sizeBytes: 10,
            sha256Hash: 'a'.repeat(64),
            source: 'upload',
            status: 'active',
            documentDate: null,
            description: null,
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: null,
            isFamily: family
        } as FileDto;
        net.rows.set('fichier', file);
        const files = useFilesStore();
        await files.fetchFile('fichier');
        await files.updateFile('fichier', { ...fileToFormFields(file), nameOriginal: 'bail signé.pdf' });
        expect(isCipher(last().nameOriginal as string)).toBe(encrypted);
    });

    it.each(['pending', 'accepted', 'refused', 'frozen'])('déclaration commune « %s » : identités en clair', async (joint) => {
        const identity = { officialName: 'Dupont', firstName: 'Ada', vn: '756.1234.5678.97', municipality: null, job: null };
        const header = { canton: 'VD', couple: true, status: 'enCours', taxpayerNumber: '123.456', notes: 'Rappel', name: null };
        const body = { ...header, person1: identity, person2: identity } as unknown as UpdateTaxReturnPayload;

        await taxApi.update({ publicId: 'impots', joint }, body);
        expect(last()).toEqual(body);

        await taxApi.update({ publicId: 'impots', joint: null }, body);
        const sent = last() as unknown as UpdateTaxReturnPayload;
        expect([sent.person1.vn, sent.person2?.officialName, sent.taxpayerNumber, sent.notes].every((v) => isCipher(v))).toBe(true);
    });

    it('mise en commun : l’IBAN et le numéro chiffrés repartent ouverts, une valeur illisible est omise', async () => {
        const stored = await encryptAccountPayload('compte', { iban: IBAN, accountNumber: '12-34' });
        const mine = account({ iban: stored.iban, accountNumber: stored.accountNumber });
        expect(await openForFamily(mine)).toEqual({ iban: IBAN, accountNumber: '12-34' });
        await accountsApi.moveToFamily('compte', [], await openForFamily(mine));
        expect(net.sent.at(-1)).toEqual({ url: '/api/accounts/compte/family', body: { iban: IBAN, accountNumber: '12-34' } });

        expect(await openForFamily({ ...mine, publicId: 'autre' })).toEqual({});
        expect(await openForFamily(account({ iban: IBAN }))).toEqual({});
    });
});
