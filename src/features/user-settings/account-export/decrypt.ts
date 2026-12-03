/**
 * Déchiffre dans le navigateur les champs du Coffre d'un export de compte. Le serveur les renvoie tels quels
 * (`enc:v1:`) : seule la clé de l'appareil les rend lisibles. Tables et colonnes sont les noms SQL du catalogue.
 */
import type { AccountExport, AccountExportRow } from '@/features/auth/types';
import { VAULT_CATALOG, type VaultTableName } from '@/features/vault/catalog';
import { isCipher } from '@/features/vault/crypto';

export type DecryptOutcome = { ok: true; value: string } | { ok: false; reason: string };

/** Déchiffrement d'un champ, branché sur le store du Coffre (`vault.decrypt`). */
export type FieldDecryptor = (table: string, column: string, publicId: string, value: string) => Promise<DecryptOutcome>;

export type DecryptStats = { decrypted: number; unreadable: number };

/**
 * Tables de détail : l'AAD porte l'identifiant public de la ligne parente (l'actif pour un véhicule, le tier pour
 * une personne), retrouvée par la clé `id_dep_*`.
 */
const PARENT_OF: Partial<Record<VaultTableName, { table: string; key: string }>> = {
    vehicle_asset: { table: 'asset', key: 'id_dep_asset' },
    crypto_asset: { table: 'asset', key: 'id_dep_asset' },
    valuable_item_asset: { table: 'asset', key: 'id_dep_asset' },
    real_estate_asset: { table: 'asset', key: 'id_dep_asset' },
    tier_person: { table: 'tier', key: 'id_dep_tier' },
    tier_company: { table: 'tier', key: 'id_dep_tier' }
};

function publicIdOf(row: AccountExportRow): string | null {
    const value = row.public_id;
    return typeof value === 'string' && value !== '' ? value : null;
}

/**
 * Remplace, dans une copie de l'export, chaque champ chiffré par sa valeur en clair. Un champ illisible (clé absente
 * ou autre clé) prend le marqueur donné.
 * @param data Export reçu de l'API.
 * @param decrypt Déchiffrement d'un champ.
 * @param unreadableLabel Marqueur d'un champ illisible (`vault.encrypted`).
 * @returns L'export déchiffré et le décompte.
 */
export async function decryptAccountExport(
    data: AccountExport,
    decrypt: FieldDecryptor,
    unreadableLabel: string
): Promise<{ data: AccountExport; stats: DecryptStats }> {
    const tables: Record<string, AccountExportRow[]> = {};
    for (const [name, rows] of Object.entries(data.tables)) tables[name] = rows.map((row) => ({ ...row }));
    const stats: DecryptStats = { decrypted: 0, unreadable: 0 };

    for (const [table, specs] of Object.entries(VAULT_CATALOG) as [VaultTableName, (typeof VAULT_CATALOG)[VaultTableName]][]) {
        const rows = tables[table];
        if (!rows?.length) continue;
        const parent = PARENT_OF[table];
        const parentIds = parent ? new Map((tables[parent.table] ?? []).map((row) => [row.id, publicIdOf(row)])) : null;

        for (const row of rows) {
            const publicId = parent ? (parentIds!.get(row[parent.key]) ?? null) : publicIdOf(row);
            for (const { column } of specs) {
                const value = row[column];
                if (!isCipher(value)) continue;
                const result = publicId ? await decrypt(table, column, publicId, value) : null;
                if (result?.ok) {
                    row[column] = result.value;
                    stats.decrypted += 1;
                } else {
                    row[column] = unreadableLabel;
                    stats.unreadable += 1;
                }
            }
        }
    }

    return { data: { ...data, tables }, stats };
}

/** Vrai si l'export contient au moins un champ chiffré. */
export function hasEncryptedFields(data: AccountExport): boolean {
    return (Object.entries(VAULT_CATALOG) as [VaultTableName, (typeof VAULT_CATALOG)[VaultTableName]][]).some(([table, specs]) =>
        (data.tables[table] ?? []).some((row) => specs.some(({ column }) => isCipher(row[column])))
    );
}
