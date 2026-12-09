import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AccountExport } from '@/features/auth/types';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import { withStepUpRetry } from '@/features/auth/step-up';
import { isDemoSession } from '@/features/demo/session';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { decryptAccountExport, type DecryptStats } from '@/features/user-settings/account-export/decrypt';
import { decryptEntrustedExport, decryptLegacyExport, hasLegacyFields } from '@/features/user-settings/account-export/legacy';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import { buildAccountExportZip, downloadZip, exportFileName } from '@/features/user-settings/account-export/bundle';
import {
    collectDocuments,
    DOCUMENTS_INDEX,
    documentsIndexCsv,
    type ExportDocument
} from '@/features/user-settings/account-export/documents';
import { loadReadableFile } from '@/features/files/content';
import { useFileContentIndexStore } from '@/features/files/content-index/content-index-store';
import { contentIndexEntry } from '@/features/user-settings/account-export/content-index';
import type { ZipEntry } from '@/features/user-settings/account-export/zip';
import { getErrorMessage } from '@/utils/errors/app-error';

const CANCELLED = 'STEP_UP_CANCELLED';

/** Texte des documents gardé sur cet appareil ; vide si l'index est indisponible. */
async function indexedContent() {
    try {
        return await useFileContentIndexStore().readableEntries();
    } catch {
        return [];
    }
}

export type AccountExportState = 'idle' | 'vaultLocked' | 'done';

/** Documents traités pendant le chargement des PDF. */
export type DocumentsProgress = { done: number; total: number };

/** Bilan des PDF : ajoutés à l'archive, absents (raison dans `documents/index.csv`). */
export type DocumentsStats = { included: number; skipped: number };

/**
 * Export des données du compte (art. 28 LPD) : preuve de propriété, déchiffrement des champs du Coffre dans le
 * navigateur, chargement des PDF, puis téléchargement d'un ZIP (JSON complet, CSV des transactions, PDF et leur index,
 * explication). En mode démo, l'export est construit depuis la base démo.
 */
export function useAccountExport() {
    const { t } = useI18n();
    const running = ref(false);
    const error = ref<string | null>(null);
    const state = ref<AccountExportState>('idle');
    const stats = ref<DecryptStats | null>(null);
    const progress = ref<DocumentsProgress | null>(null);
    const documents = ref<DocumentsStats | null>(null);

    function statusLabel(document: ExportDocument): string {
        if (!document.reason) return t('userSettings.accountExport.documentStatus.included');
        return t(`userSettings.accountExport.documentStatus.${document.reason}`, { device: document.device ?? '' });
    }

    /**
     * Coffre existant mais clé absente de l'appareil : demande la phrase avant l'appel, pour ne pas consommer
     * l'export de l'heure avec des champs illisibles.
     * @returns Vrai si l'export peut partir.
     */
    async function vaultReady(): Promise<boolean> {
        const vault = useVaultStore();
        const status = await vault.ensureStatus();
        if (!status?.exists || (await vault.ensureReady())) return true;
        vault.requestPhraseUnlock();
        return false;
    }

    async function fetchExport(): Promise<AccountExport> {
        if (isDemoSession()) return (await import('@/features/demo/account-export')).buildDemoAccountExport();
        const auth = useAuthStore();
        return withStepUpRetry((stepUp) => auth.exportAccount(stepUp));
    }

    /** Lance l'export et propose le fichier au téléchargement. */
    async function run(): Promise<void> {
        if (running.value) return;
        running.value = true;
        error.value = null;
        state.value = 'idle';
        stats.value = null;
        progress.value = null;
        documents.value = null;
        try {
            if (!isDemoSession() && !(await vaultReady())) {
                state.value = 'vaultLocked';
                return;
            }
            const raw = await fetchExport();
            const vault = useVaultStore();
            const vaultPass = await decryptAccountExport(
                raw,
                (table, column, publicId, value) => vault.decrypt(table, column, publicId, value),
                t('vault.encrypted')
            );
            // dossier ouvert au demandeur : l'enveloppe de la clé est sur la demande, pas dans le Coffre
            const privateKey = isDemoSession() ? null : await vault.openPrivateKey();
            const entrustedPass = await decryptEntrustedExport(vaultPass.data, privateKey, vault.status?.publicKey ?? null);
            // dossier pour les proches : textes `enc:d1:` déchiffrés avec la clé du dossier, déballée par la DEK
            const legacyPass = hasLegacyFields(entrustedPass.data)
                ? await decryptLegacyExport(entrustedPass.data, await useLegacyStore().exportKey(), t('vault.encrypted'))
                : null;
            const data = legacyPass?.data ?? entrustedPass.data;
            const counted: DecryptStats = {
                decrypted: vaultPass.stats.decrypted + entrustedPass.stats.decrypted + (legacyPass?.stats.decrypted ?? 0),
                unreadable: vaultPass.stats.unreadable + entrustedPass.stats.unreadable + (legacyPass?.stats.unreadable ?? 0)
            };
            const collected = await collectDocuments(
                data,
                (publicId) => loadReadableFile(publicId, { keep: false }),
                t('vault.encrypted'),
                (done, total) => (progress.value = { done, total })
            );
            const extra: ZipEntry[] = collected.documents.length
                ? [
                      ...collected.entries,
                      {
                          name: DOCUMENTS_INDEX,
                          data: documentsIndexCsv(collected.documents, {
                              header: [
                                  t('userSettings.accountExport.documentIndex.path'),
                                  t('userSettings.accountExport.documentIndex.publicId'),
                                  t('userSettings.accountExport.documentIndex.name'),
                                  t('userSettings.accountExport.documentIndex.status')
                              ],
                              status: statusLabel
                          })
                      }
                  ]
                : [];
            // texte gardé sur cet appareil pour la recherche (lot 4, D2) : il suit les fichiers dans l'export
            const indexed = contentIndexEntry(await indexedContent());
            if (indexed) extra.push(indexed);
            const zip = buildAccountExportZip(
                data,
                { readme: t('userSettings.accountExport.readme', { date: data.generatedAt.slice(0, 10) }) },
                new Date(),
                extra
            );
            downloadZip(zip, exportFileName(data.generatedAt));
            stats.value = counted;
            documents.value = {
                included: collected.entries.length,
                skipped: collected.documents.length - collected.entries.length
            };
            state.value = 'done';
        } catch (e: unknown) {
            if ((e as { code?: string } | null)?.code === CANCELLED) return;
            error.value = getErrorMessage(e);
        } finally {
            running.value = false;
            progress.value = null;
        }
    }

    return { running, error, state, stats, progress, documents, run };
}
