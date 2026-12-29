import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';

const authMock = vi.hoisted(() => ({ user: { userPublicId: 'U1', hasPassword: true } }));
const create = vi.hoisted(() => vi.fn());
const status = vi.hoisted(() => vi.fn());
vi.mock('@/features/auth/stores/auth-store', () => ({ useAuthStore: () => authMock }));
vi.mock('@/features/vault/api', () => ({ vaultApi: { status } }));
vi.mock('@/features/data-imports/api', () => ({ dataImportsApi: { create } }));

import { decryptAccountFields, encryptAccountPayload } from '@/features/accounts/vault-fields';
import type { Account } from '@/features/accounts/types';
import type { DataImportOperation } from '@/features/data-imports/api';
import { knownData, planOf, table } from '@/features/data-imports/__tests__/known-data';
import type { ImportPlan } from '@/features/data-imports/plan';
import { refreshLists } from '@/features/data-imports/refresh';
import { applyElements } from '@/features/data-imports/submit';
import { useNotificationsStore } from '@/features/notifications';
import type { Tier } from '@/features/tiers/types';
import { encryptTierPayload } from '@/features/tiers/vault-fields';
import { isCipher } from '@/features/vault/crypto';
import { useVaultStore } from '@/features/vault/stores/vault-store';

const IBAN = 'CH5604835012345678009';
const NEW_TIER = { email: null, website: null, iban: null, notes: null, roles: [], company: null, organization: null, bank: null };

async function sent(plan: ImportPlan): Promise<DataImportOperation[]> {
    await applyElements(plan, 'comptes.csv');
    return create.mock.calls.at(-1)![0].operations;
}

beforeEach(() => {
    createTestPinia();
    create.mockReset().mockImplementation(({ operations }: { operations: DataImportOperation[] }) => ({
        import: {},
        created: operations.flatMap(({ ref }) => (ref ? [{ ref, publicId: `NEW${ref}` }] : []))
    }));
});

describe('envoi des éléments', () => {
    it('Coffre actif : un IBAN part chiffré, lié à l’identifiant choisi sur l’appareil', async () => {
        const vault = useVaultStore();
        await vault.prepareRegistration('Secret123');
        await vault.commitRegistration();

        const [operation] = await sent(planOf(table('Comptes', 'Nom;Type;IBAN', `Compte joint;Courant;${IBAN}`)));
        const payload = operation.payload as { publicId: string; iban: string; name: string };
        expect(isCipher(payload.iban)).toBe(true);
        expect(payload.name).toBe('Compte joint');
        const read = await decryptAccountFields({ ...payload, isOwned: true, myRole: 'owner', hiddenFields: [] } as unknown as Account);
        expect(read.iban?.replace(/\s/g, '')).toBe(IBAN);
    }, 20_000);

    it('Coffre actif : l’état d’avant garde les textes chiffrés de la base, avec l’empreinte de l’IBAN', async () => {
        status.mockResolvedValue({ exists: true, state: 'active', allowedScope: 'extended' });
        const vault = useVaultStore();
        await vault.prepareRegistration('Secret123');
        await vault.commitRegistration();
        const [clear] = knownData().account;
        const person = { firstName: 'Anne', lastName: 'Muller', birthDate: null };
        const contact = {
            ...NEW_TIER,
            publicId: 'tier-1',
            name: 'Anne',
            nature: 'person',
            phone: '021 000 00 00',
            roles: ['bailleur'],
            person
        } as unknown as Tier;
        const [account, tier] = [
            { ...clear, ...(await encryptAccountPayload(clear.publicId, { iban: clear.iban })) } as Account,
            { ...contact, ...(await encryptTierPayload(contact.publicId, { ...contact, person })) } as Tier
        ];
        const known = knownData({
            tier: [contact],
            stored: new Map<string, Account | Tier>([account, tier].map((item) => [item.publicId, item]))
        });
        const plan = planOf(
            [table('Comptes', 'Nom;Couleur', 'Compte privé;#112233'), table('Tiers', 'Nom;Téléphone', 'Anne;022 111 11 11')],
            { known, choices: { policy: 'overwrite' } }
        );
        await applyElements(plan, 'comptes.csv', known.stored);
        const operations: DataImportOperation[] = create.mock.calls.at(-1)![0].operations;
        const of = (type: string) => operations.find((item) => item.type === type)!;
        expect(of('account').previous).toMatchObject({ color: null, iban: account.iban, ibanFingerprint: expect.stringMatching(/^h:/) });
        expect(of('tier').previous).toEqual({ ...of('tier').payload, phone: tier.phone, person: tier.person, roles: ['bailleur'] });
        const sentPhone = (of('tier').payload as Tier).phone;
        expect([isCipher(tier.phone), isCipher(tier.person?.lastName), isCipher(sentPhone), sentPhone === tier.phone]).toEqual([
            true,
            true,
            true,
            false
        ]);
    }, 20_000);

    it('sans Coffre : le corps du formulaire, tel quel, et un seul ordre d’actualisation par type', async () => {
        status.mockResolvedValue({ exists: false });
        const tags = vi.fn();
        useNotificationsStore().subscribeToTagChanged(tags);
        const operations = await sent(planOf(table('Tags', 'Nom;Couleur', 'Été;#112233', 'Hiver;')));
        expect(operations).toEqual([
            { type: 'tag', ref: '1', payload: { name: 'Été', color: '#112233' } },
            { type: 'tag', ref: '2', payload: { name: 'Hiver' } }
        ]);
        expect(tags.mock.calls).toEqual([[{ change: 'tagUpdated', tagPublicId: 'NEW1' }]]);
    });
});

describe('actualisation des listes', () => {
    it('une suppression s’annonce élément par élément, et chaque compte une fois', () => {
        const store = useNotificationsStore();
        const tiers = vi.fn();
        const accounts = vi.fn();
        store.subscribeToTierChanged(tiers);
        store.subscribeToAccountChanged(accounts);
        refreshLists(
            [
                { type: 'tier', publicId: 'T1', deleted: true },
                { type: 'tier', publicId: 'T2', deleted: true },
                { type: 'rule', publicId: 'R1' }
            ],
            { accountsWithTransactions: ['A1', null, 'A1'] }
        );
        expect(tiers.mock.calls.map(([payload]) => payload.tierPublicId)).toEqual(['T1', 'T2']);
        expect(accounts).toHaveBeenCalledTimes(1);
    });
});
