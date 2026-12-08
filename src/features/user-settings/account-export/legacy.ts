/**
 * Déchiffre dans le navigateur les textes du dossier pour les proches d'un export de compte. Le serveur les exporte tels
 * quels (`enc:d1:`) et retire l'emballage de la clé (`dk_wrapped_owner`) : la clé vient du store du dossier
 * (`GET /api/legacy/dossier` puis déballage par la DEK). AAD : `table:colonne:<public_id de la ligne>`.
 */
import type { AccountExport, AccountExportRow } from '@/features/auth/types';
import { isLegacyCipher, openField } from '@/features/legacy/crypto';
import type { DecryptStats } from '@/features/user-settings/account-export/decrypt';

/** Colonnes chiffrées par la clé du dossier, par table SQL. */
export const LEGACY_EXPORT_COLUMNS: Readonly<Record<string, readonly string[]>> = {
    legacy_dossier: ['intro'],
    legacy_item: ['title', 'body', 'location', 'snapshot']
};

function publicIdOf(row: AccountExportRow): string | null {
    const value = row.public_id;
    return typeof value === 'string' && value !== '' ? value : null;
}

/** Vrai si l'export contient au moins un texte chiffré du dossier. */
export function hasLegacyFields(data: AccountExport): boolean {
    return Object.entries(LEGACY_EXPORT_COLUMNS).some(([table, columns]) =>
        (data.tables[table] ?? []).some((row) => columns.some((column) => isLegacyCipher(row[column])))
    );
}

/**
 * Remplace, dans une copie de l'export, chaque texte `enc:d1:` par sa valeur en clair ; illisible (pas de clé, autre
 * clé, ligne sans `public_id`) → le marqueur donné.
 * @param data Export (déjà passé par le déchiffrement du Coffre).
 * @param dk Clé du dossier, ou `null` si elle n'est pas disponible sur cet appareil.
 * @param unreadableLabel Marqueur d'un champ illisible (`vault.encrypted`).
 */
export async function decryptLegacyExport(
    data: AccountExport,
    dk: CryptoKey | null,
    unreadableLabel: string
): Promise<{ data: AccountExport; stats: DecryptStats }> {
    const tables: Record<string, AccountExportRow[]> = { ...data.tables };
    const stats: DecryptStats = { decrypted: 0, unreadable: 0 };
    for (const [table, columns] of Object.entries(LEGACY_EXPORT_COLUMNS)) {
        const rows = data.tables[table];
        if (!rows?.length) continue;
        tables[table] = await Promise.all(
            rows.map(async (source) => {
                const row = { ...source };
                const publicId = publicIdOf(row);
                for (const column of columns) {
                    const value = row[column];
                    if (!isLegacyCipher(value)) continue;
                    const result = dk && publicId ? await openField(dk, table, column, publicId, value) : null;
                    if (result?.ok) {
                        row[column] = result.value;
                        stats.decrypted += 1;
                    } else {
                        row[column] = unreadableLabel;
                        stats.unreadable += 1;
                    }
                }
                return row;
            })
        );
    }
    return { data: { ...data, tables }, stats };
}
