import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/features/auth';
import { withStepUpRetry } from '@/features/auth/step-up';
import { getErrorMessage } from '@/utils/errors/app-error';

/**
 * Modal / flux de suppression définitive du compte (mdp ou Google + step-up).
 * @returns État et actions (objet réactif).
 */
export function useAccountDeletion() {
    const auth = useAuthStore();
    const { t } = useI18n();

    const deleteOpen = ref(false);
    const deleteSaving = ref(false);
    const deletePassword = ref('');
    const deleteGoogleIdToken = ref<string | null>(null);
    const deleteError = ref<string | null>(null);
    const deletePasswordExpanded = ref(false);

    /** Pas de mot de passe : compte lié seulement à Google et/ou Infomaniak. */
    const isExternalOnlyAccount = computed(() => auth.user?.hasPassword === false);
    const showDeleteGoogle = computed(
        () => auth.user?.hasGoogle === true || (isExternalOnlyAccount.value && auth.user?.hasInfomaniak !== true)
    );
    const showDeletePassword = computed(() => !isExternalOnlyAccount.value);
    /** Compte Infomaniak sans mot de passe : la confirmation Infomaniak est demandée après le clic (step-up). */
    const confirmWithInfomaniak = computed(() => isExternalOnlyAccount.value && auth.user?.hasInfomaniak === true);
    const canSubmitDelete = computed(
        () => !!deleteGoogleIdToken.value || (!!deletePassword.value && showDeletePassword.value) || confirmWithInfomaniak.value
    );

    /** Ouvre le modal et réinitialise les preuves. */
    function openDeleteModal() {
        deletePassword.value = '';
        deleteGoogleIdToken.value = null;
        deleteError.value = null;
        deletePasswordExpanded.value = auth.user?.hasPassword === true || auth.user?.hasGoogle === false;
        deleteOpen.value = true;
    }

    /**
     * Exécute la suppression avec le payload fourni.
     * @param payload Preuve mdp et/ou Google.
     */
    async function runDeleteAccount(payload: { currentPassword?: string; googleIdToken?: string }) {
        if (deleteSaving.value) return;
        deleteError.value = null;
        deleteSaving.value = true;
        try {
            await withStepUpRetry((stepUp) => auth.deleteAccount({ ...payload, stepUp }));
        } catch (e: unknown) {
            deleteError.value = getErrorMessage(e);
            deleteSaving.value = false;
        }
    }

    /** Soumet la suppression selon la preuve disponible. */
    async function submitDeleteAccount() {
        if (deleteGoogleIdToken.value) {
            await runDeleteAccount({ googleIdToken: deleteGoogleIdToken.value });
            return;
        }
        if (showDeletePassword.value && deletePassword.value) {
            await runDeleteAccount({ currentPassword: deletePassword.value });
            return;
        }
        if (confirmWithInfomaniak.value) {
            await runDeleteAccount({});
            return;
        }
        if (showDeleteGoogle.value && !deleteGoogleIdToken.value) {
            deleteError.value = t('accounts.deleteModal.errors.confirmGoogleFirst');
            return;
        }
        deleteError.value = t('accounts.deleteModal.errors.passwordRequired');
    }

    /**
     * Enregistre le credential Google pour la suppression.
     * @param idToken Jeton Google.
     */
    function onDeleteGoogleCredential(idToken: string) {
        deleteGoogleIdToken.value = idToken;
        deleteError.value = null;
        deletePassword.value = '';
    }

    /** Efface le credential Google stocké. */
    function clearDeleteGoogleCredential() {
        deleteGoogleIdToken.value = null;
    }

    watch(deleteOpen, (open) => {
        if (!open) {
            deleteError.value = null;
            deleteGoogleIdToken.value = null;
            deletePassword.value = '';
            deletePasswordExpanded.value = false;
        }
    });

    return reactive({
        deleteOpen,
        deleteSaving,
        deletePassword,
        deleteGoogleIdToken,
        deleteError,
        deletePasswordExpanded,
        showDeleteGoogle,
        showDeletePassword,
        confirmWithInfomaniak,
        canSubmitDelete,
        openDeleteModal,
        submitDeleteAccount,
        onDeleteGoogleCredential,
        clearDeleteGoogleCredential
    });
}
