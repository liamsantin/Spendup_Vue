/**
 * Pièces jointes des éléments du foyer (bien, tiers, récurrence, crédit, opération d'un compte commun…) : tout membre les ouvre,
 * elles sont donc en clair, nom et contenu. De même pour celles d'une déclaration d'impôts commune, lues par ses deux adultes. L'API refuse d'y joindre un fichier du Coffre (409 `file_sealed`) : il est ouvert ici,
 * avec la clé de son propriétaire, puis l'envoi reprend. Une pièce personnelle reste chiffrée.
 */
import { filesApi } from '@/features/files/api';
import { useFilesStore } from '@/features/files/stores/files-store';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { AppError } from '@/utils/errors/app-error';

/** `details.reason` du 409 quand le fichier joint est chiffré par le Coffre. */
export const FILE_SEALED_REASON = 'file_sealed';

function sealedFileOf(e: unknown): string | null {
    const err = AppError.fromUnknown(e);
    const details = err.details as { reason?: string; filePublicId?: string } | null | undefined;
    return err.status === 409 && details?.reason === FILE_SEALED_REASON ? (details.filePublicId ?? null) : null;
}

/**
 * Joint un ou plusieurs fichiers ; ceux que l'API refuse parce qu'ils sont au Coffre sont ouverts pour le foyer, puis l'appel
 * est refait. Coffre fermé sur cet appareil : le refus de l'API remonte, il dit quoi faire.
 * @param attach Appel à l'API, sans effet tant qu'il est refusé.
 */
export async function attachReadable<T>(attach: () => Promise<T>): Promise<T> {
    const opened = new Set<string>();
    for (;;) {
        try {
            const result = await attach();
            // la bibliothèque déjà chargée ignore ce nouveau lien, qui décide si un nom part en clair : elle sera relue
            if (useVaultStore().exists) useFilesStore().invalidateAllLists();
            return result;
        } catch (e: unknown) {
            const sealed = sealedFileOf(e);
            if (!sealed || opened.has(sealed) || !(await useFilesStore().openForHousehold(sealed))) throw e;
            opened.add(sealed);
        }
    }
}

let running: Promise<void> | null = null;

async function openPending(): Promise<void> {
    if (!(await useVaultStore().ensureReady())) return;
    const { publicIds } = await filesApi.toOpen();
    for (const publicId of publicIds ?? []) {
        try {
            await useFilesStore().openForHousehold(publicId);
        } catch (e: unknown) {
            // hors ligne : inutile d'essayer les suivants ; un fichier refusé n'arrête pas les autres
            if (AppError.fromUnknown(e).status === 0) return;
        }
    }
}

/**
 * Ouvre les fichiers du Coffre devenus la pièce d'un élément du foyer (compte mis en commun avec ses opérations). En arrière-plan,
 * une seule exécution à la fois ; ce qui échoue est repris à la prochaine ouverture du Coffre.
 */
export function openHouseholdPieces(): Promise<void> {
    running ??= openPending()
        .catch(() => undefined)
        .finally(() => {
            running = null;
        });
    return running;
}
