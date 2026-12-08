import { describe, expect, it } from 'vitest';
import type { AccountExport } from '@/features/auth/types';
import { generateDossierKeyBytes, importDossierKey, sealField } from '@/features/legacy/crypto';
import { decryptLegacyExport, hasLegacyFields } from '@/features/user-settings/account-export/legacy';

const LABEL = '[chiffré]';
const DOSSIER_ID = '5d1c0a52-7b0e-4c41-9a39-3f0d2b6c8e01';
const ITEM_ID = '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f01';
const OTHER_ITEM_ID = '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f02';

const newKey = () => importDossierKey(generateDossierKeyBytes());

async function exportWith(dk: CryptoKey): Promise<AccountExport> {
    return {
        format: 'test',
        version: 1,
        generatedAt: '2026-12-08T10:00:00Z',
        user: {},
        tables: {
            legacy_dossier: [{ public_id: DOSSIER_ID, intro: await sealField(dk, 'legacy_dossier', 'intro', DOSSIER_ID, 'Introduction') }],
            legacy_item: [
                {
                    public_id: ITEM_ID,
                    section: 'accounts',
                    title: await sealField(dk, 'legacy_item', 'title', ITEM_ID, 'Titre'),
                    body: null,
                    location: await sealField(dk, 'legacy_item', 'location', ITEM_ID, 'Emplacement')
                },
                // chiffré lié à un autre élément : copié d'une ligne à l'autre, il doit rester illisible
                {
                    public_id: OTHER_ITEM_ID,
                    section: 'debts',
                    title: await sealField(dk, 'legacy_item', 'title', ITEM_ID, 'Volé'),
                    body: null,
                    location: null
                },
                { section: 'debts', title: await sealField(dk, 'legacy_item', 'title', ITEM_ID, 'Sans id'), body: null, location: null }
            ],
            accounts: [{ public_id: 'x', name: 'enc:d1:AAAA' }]
        }
    };
}

describe('export de compte : textes du dossier', () => {
    it('détecte les textes enc:d1: des seules tables du dossier', async () => {
        const data = await exportWith(await newKey());
        expect(hasLegacyFields(data)).toBe(true);
        expect(hasLegacyFields({ ...data, tables: { accounts: data.tables.accounts } })).toBe(false);
    });

    it('déchiffre avec la clé du dossier ; autre ligne ou ligne sans public_id → marqueur', async () => {
        const dk = await newKey();
        const data = await exportWith(dk);
        const { data: clear, stats } = await decryptLegacyExport(data, dk, LABEL);

        expect(clear.tables.legacy_dossier[0].intro).toBe('Introduction');
        expect(clear.tables.legacy_item[0]).toMatchObject({ title: 'Titre', body: null, location: 'Emplacement', section: 'accounts' });
        expect(clear.tables.legacy_item[1].title).toBe(LABEL);
        expect(clear.tables.legacy_item[2].title).toBe(LABEL);
        expect(stats).toEqual({ decrypted: 3, unreadable: 2 });
        // les autres tables ne sont pas touchées, l'original non plus
        expect(clear.tables.accounts).toEqual(data.tables.accounts);
        expect(String(data.tables.legacy_item[0].title)).toMatch(/^enc:d1:/);
    });

    it('autre clé ou pas de clé : tous les textes deviennent le marqueur', async () => {
        const data = await exportWith(await newKey());
        const wrongKey = await decryptLegacyExport(data, await newKey(), LABEL);
        expect(wrongKey.stats).toEqual({ decrypted: 0, unreadable: 5 });
        expect(wrongKey.data.tables.legacy_dossier[0].intro).toBe(LABEL);

        const noKey = await decryptLegacyExport(data, null, LABEL);
        expect(noKey.stats).toEqual({ decrypted: 0, unreadable: 5 });
        expect(noKey.data.tables.legacy_item[0].location).toBe(LABEL);
    });

    it('copie datée d’une entité liée : déchiffrée comme les autres textes de l’élément', async () => {
        const dk = await newKey();
        const data = await exportWith(dk);
        const snapshot = JSON.stringify({ v: 1, name: 'Entité' });
        data.tables.legacy_item[0] = {
            ...data.tables.legacy_item[0],
            entity_type: 'account',
            entity_public_id: 'ACC1',
            snapshot: await sealField(dk, 'legacy_item', 'snapshot', ITEM_ID, snapshot)
        };
        const { data: clear } = await decryptLegacyExport(data, dk, LABEL);
        expect(clear.tables.legacy_item[0]).toMatchObject({ snapshot, entity_type: 'account', entity_public_id: 'ACC1' });

        const noKey = await decryptLegacyExport(data, null, LABEL);
        expect(noKey.data.tables.legacy_item[0].snapshot).toBe(LABEL);
    });
});
