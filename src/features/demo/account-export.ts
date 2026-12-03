/**
 * Export de compte simulé en mode démo : même forme que `POST /api/auth/me/export`, construit depuis la base démo
 * (objets du front, en camelCase), sans réseau ni champ chiffré. Les transactions et les fichiers gardent le nom de
 * table SQL, pour sortir en CSV et pour que les PDF de la démo entrent dans l'archive (`documents.ts`).
 */
import type { AccountExport, AccountExportRow } from '@/features/auth/types';
import { demoDb } from '@/features/demo/db';
import { demoMe } from '@/features/demo/user';

/** Clés de la base démo qui ne sont pas des données (contenus binaires). */
const SKIPPED = new Set(['fileBlobs', 'importFiles']);

/** Noms de table SQL pour les collections qui en ont un équivalent direct. */
const TABLE_NAMES: Record<string, string> = { transactions: 'financial_transaction', files: 'file' };

function isRow(value: unknown): value is AccountExportRow {
    return (
        value != null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Blob) && !(value instanceof Uint8Array)
    );
}

function rowsOf(value: unknown): AccountExportRow[] {
    if (Array.isArray(value)) return value.filter(isRow).map((row) => ({ ...row }));
    if (!isRow(value)) return [];
    const nested = Object.values(value);
    // Collections rangées par identifiant parent (`Record<string, T[]>`) : aplaties.
    if (nested.length && nested.every(Array.isArray)) return nested.flatMap((items) => rowsOf(items));
    return [{ ...value }];
}

/**
 * Construit l'export de la session démo.
 * @param now Date de l'export.
 */
export function buildDemoAccountExport(now = new Date()): AccountExport {
    const db = demoDb() as unknown as Record<string, unknown>;
    const tables: Record<string, AccountExportRow[]> = {};
    for (const [key, value] of Object.entries(db)) {
        if (SKIPPED.has(key)) continue;
        const rows = rowsOf(value);
        if (rows.length) tables[TABLE_NAMES[key] ?? key] = rows;
    }
    return {
        format: 'account-export',
        version: 1,
        generatedAt: now.toISOString(),
        user: { ...(demoMe() as unknown as AccountExportRow) },
        tables
    };
}
