import { describe, expect, it } from 'vitest';
import type { AccountExport } from '@/features/auth/types';
import { createVaultSetup, encryptField } from '@/features/vault/crypto';
import { createZip, crc32 } from '@/features/user-settings/account-export/zip';
import { decryptAccountExport, hasEncryptedFields } from '@/features/user-settings/account-export/decrypt';
import { buildAccountExportZip, exportFileName, tableCsv } from '@/features/user-settings/account-export/bundle';

const decoder = new TextDecoder();

/** Lit les entrées d'un ZIP « stored » à partir du répertoire central. */
function readZip(bytes: Uint8Array): Record<string, string> {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const end = bytes.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    const count = view.getUint16(end + 10, true);
    let central = view.getUint32(end + 16, true);
    const files: Record<string, string> = {};
    for (let i = 0; i < count; i += 1) {
        expect(view.getUint32(central, true)).toBe(0x02014b50);
        const crc = view.getUint32(central + 16, true);
        const size = view.getUint32(central + 20, true);
        const nameLength = view.getUint16(central + 28, true);
        const local = view.getUint32(central + 42, true);
        const name = decoder.decode(bytes.subarray(central + 46, central + 46 + nameLength));
        const localNameLength = view.getUint16(local + 26, true);
        const data = bytes.subarray(local + 30 + localNameLength, local + 30 + localNameLength + size);
        expect(crc32(data)).toBe(crc);
        files[name] = decoder.decode(data);
        central += 46 + nameLength;
    }
    return files;
}

function exportOf(tables: AccountExport['tables']): AccountExport {
    return { format: 'account-export', version: 1, generatedAt: '2026-12-03T10:00:00Z', user: { id: 1, email: 'a@example.com' }, tables };
}

describe('zip', () => {
    it('CRC-32 standard', () => {
        expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    });

    it('écrit une archive relisible, noms UTF-8 compris', () => {
        const files = readZip(
            createZip([
                { name: 'a.txt', data: 'bonjour' },
                { name: 'données/é.json', data: '{"x":1}' }
            ])
        );
        expect(files).toEqual({ 'a.txt': 'bonjour', 'données/é.json': '{"x":1}' });
    });
});

describe('decryptAccountExport', () => {
    it('déchiffre avec l’identifiant public de la ligne ou de sa ligne parente', async () => {
        const { keys } = await createVaultSetup('phrase-de-test-longue');
        const iban = await encryptField(keys.dek, 'account', 'iban', 'ACC1', 'CH9300762011623852957');
        const plate = await encryptField(keys.dek, 'vehicle_asset', 'immatriculation', 'AST1', 'JU 1234');
        const first = await encryptField(keys.dek, 'tier_person', 'first_name', 'TIE1', 'Alex');
        const data = exportOf({
            account: [{ id: 10, public_id: 'ACC1', iban }],
            asset: [{ id: 20, public_id: 'AST1' }],
            vehicle_asset: [{ id_dep_asset: 20, immatriculation: plate }],
            tier: [{ id: 30, public_id: 'TIE1' }],
            tier_person: [{ id_dep_tier: 30, first_name: first }]
        });
        expect(hasEncryptedFields(data)).toBe(true);

        const { data: plain, stats } = await decryptAccountExport(
            data,
            async (table, column, publicId, value) => {
                const { decryptField } = await import('@/features/vault/crypto');
                return decryptField(keys.dek, table, column, publicId, value);
            },
            'Chiffré'
        );

        expect(plain.tables.account[0].iban).toBe('CH9300762011623852957');
        expect(plain.tables.vehicle_asset[0].immatriculation).toBe('JU 1234');
        expect(plain.tables.tier_person[0].first_name).toBe('Alex');
        expect(stats).toEqual({ decrypted: 3, unreadable: 0 });
        expect(data.tables.account[0].iban).toBe(iban);
        expect(hasEncryptedFields(plain)).toBe(false);
    });

    it('marque un champ illisible au lieu de laisser le chiffré', async () => {
        const data = exportOf({ account: [{ id: 1, public_id: 'ACC1', iban: 'enc:v1:AAAA' }] });
        const { data: plain, stats } = await decryptAccountExport(data, async () => ({ ok: false, reason: 'unreadable' }), 'Chiffré');
        expect(plain.tables.account[0].iban).toBe('Chiffré');
        expect(stats).toEqual({ decrypted: 0, unreadable: 1 });
    });
});

describe('bundle', () => {
    it('CSV : une colonne par clé rencontrée, BOM et point-virgule', () => {
        const csv = tableCsv([
            { id: 1, label: 'Café; croissant' },
            { id: 2, amount: -4.5, flag: true }
        ]);
        expect(csv).toBe(String.fromCharCode(0xfeff) + 'id;label;amount;flag\r\n1;"Café; croissant";;\r\n2;;-4.5;true');
        expect(tableCsv([])).toBeNull();
    });

    it('ZIP : explication, JSON complet et CSV des transactions', () => {
        const data = exportOf({ financial_transaction: [{ id: 1, montant: 12 }], tag: [{ id: 2, name: 'x' }] });
        const files = readZip(buildAccountExportZip(data, { readme: 'Lisez-moi' }));
        expect(Object.keys(files)).toEqual(['LISEZMOI.txt', 'donnees.json', 'transactions.csv']);
        expect(JSON.parse(files['donnees.json'])).toEqual(data);
        expect(files['transactions.csv']).toContain('id;montant');
        expect(exportFileName(data.generatedAt)).toBe('donnees-2026-12-03.zip');
    });

    it('ZIP sans transactions : pas de CSV', () => {
        const files = readZip(buildAccountExportZip(exportOf({ tag: [{ id: 2 }] }), { readme: 'x' }));
        expect(Object.keys(files)).toEqual(['LISEZMOI.txt', 'donnees.json']);
    });
});
