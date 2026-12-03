import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AccountExport } from '@/features/auth/types';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import { withStepUpRetry } from '@/features/auth/step-up';
import { isDemoSession } from '@/features/demo/session';
import { buildDemoAccountExport } from '@/features/demo/account-export';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { decryptAccountExport, type DecryptStats } from '@/features/user-settings/account-export/decrypt';
import { buildAccountExportZip, downloadZip, exportFileName } from '@/features/user-settings/account-export/bundle';
import { getErrorMessage } from '@/utils/errors/app-error';

const CANCELLED = 'STEP_UP_CANCELLED';

export type AccountExportState = 'idle' | 'vaultLocked' | 'done';

/**
 * Export des données du compte (art. 28 LPD) : preuve de propriété, déchiffrement des champs du Coffre dans le
 * navigateur, puis téléchargement d'un ZIP (JSON complet, CSV des transactions, explication). En mode démo, l'export
 * est construit depuis la base démo.
 */
export function useAccountExport() {
    const { t } = useI18n();
    const running = ref(false);
    const error = ref<string | null>(null);
    const state = ref<AccountExportState>('idle');
    const stats = ref<DecryptStats | null>(null);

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
        if (isDemoSession()) return buildDemoAccountExport();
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
        try {
            if (!isDemoSession() && !(await vaultReady())) {
                state.value = 'vaultLocked';
                return;
            }
            const raw = await fetchExport();
            const vault = useVaultStore();
            const { data, stats: counted } = await decryptAccountExport(
                raw,
                (table, column, publicId, value) => vault.decrypt(table, column, publicId, value),
                t('vault.encrypted')
            );
            const zip = buildAccountExportZip(data, {
                readme: t('userSettings.accountExport.readme', { date: data.generatedAt.slice(0, 10) })
            });
            downloadZip(zip, exportFileName(data.generatedAt));
            stats.value = counted;
            state.value = 'done';
        } catch (e: unknown) {
            if ((e as { code?: string } | null)?.code === CANCELLED) return;
            error.value = getErrorMessage(e);
        } finally {
            running.value = false;
        }
    }

    return { running, error, state, stats, run };
}
