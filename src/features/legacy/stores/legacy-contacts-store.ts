import { defineStore } from 'pinia';
import { ref } from 'vue';
import { withStepUpRetry } from '@/features/auth/step-up';
import { isDemoSession } from '@/features/demo/session';
import { legacyApi } from '@/features/legacy/api';
import {
    contactEnvelopeAad,
    type InviteLegacyContactPayload,
    type LegacyContact,
    type LegacyContactSettings,
    type LegacyEntrusted,
    type LegacyRequestReason,
    type LegacyRequestSummary,
    type LegacyTask
} from '@/features/legacy/contacts';
import type { LegacyFirstDayKey } from '@/features/legacy/print/first-days';
import { decryptOpenedContent, type OpenedDossier } from '@/features/legacy/opened';
import { dossierKeyAad } from '@/features/legacy/crypto';
import { legacyPlanRequirementFrom, type LegacyPlanRequirement } from '@/features/legacy/plan';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import { keyFingerprint, sealForRecipient } from '@/features/vault/keypair';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { AppError } from '@/utils/errors/app-error';

/** Enveloppe factice du mode démo (aucune clé de dossier en démo). */
export const LEGACY_DEMO_ENVELOPE = 'demo';
/** Pas de paire de clés sur cet appareil (Coffre fermé ou absent) au moment d'accepter. */
export const LEGACY_KEY_MISSING_CODE = 'LEGACY_KEY_MISSING';

/**
 * Proches de confiance (phase 4), des deux côtés :
 * - propriétaire : liste, invitation, réglages, révocation ; scellement automatique de la clé du dossier pour chaque proche
 *   accepté (clé publique actuelle), empreintes affichées pour comparaison de vive voix (D7) ;
 * - proche : dossiers confiés (existence et réglages), acceptation avec sa paire de clés, refus, retrait, son empreinte.
 * La clé du dossier n'est déballée que le temps du scellement, octets effacés aussitôt.
 */
export const useLegacyContactsStore = defineStore('legacy-contacts', () => {
    const contacts = ref<LegacyContact[]>([]);
    const entrusted = ref<LegacyEntrusted[]>([]);
    /** Empreinte par clé publique (base64url). */
    const fingerprints = ref<Record<string, string>>({});
    const ownFingerprint = ref<string | null>(null);
    const loading = ref(false);
    const acting = ref(false);
    const error = ref<string | null>(null);
    const planRequired = ref<LegacyPlanRequirement | null>(null);
    /** Des proches acceptés attendent un scellement impossible sur cet appareil (Coffre fermé, clé illisible). */
    const sealPending = ref(false);

    async function remember(publicKey: string | null | undefined): Promise<void> {
        if (!publicKey || fingerprints.value[publicKey]) return;
        const print = await keyFingerprint(publicKey);
        if (print) fingerprints.value = { ...fingerprints.value, [publicKey]: print };
    }

    function fingerprintOf(publicKey: string | null | undefined): string | null {
        return publicKey ? (fingerprints.value[publicKey] ?? null) : null;
    }

    function replace(next: LegacyContact): void {
        const index = contacts.value.findIndex((c) => c.publicId === next.publicId);
        contacts.value = index < 0 ? [...contacts.value, next] : contacts.value.map((c, i) => (i === index ? next : c));
    }

    async function run<T>(action: () => Promise<T>): Promise<T> {
        acting.value = true;
        error.value = null;
        planRequired.value = null;
        try {
            return await action();
        } catch (e: unknown) {
            error.value = AppError.fromUnknown(e).message;
            planRequired.value = legacyPlanRequirementFrom(e);
            throw e;
        } finally {
            acting.value = false;
        }
    }

    /** Proches du dossier, puis scellement de ceux qui l'attendent. L'erreur est exposée, jamais relancée. */
    async function loadContacts(): Promise<void> {
        loading.value = true;
        error.value = null;
        try {
            contacts.value = (await legacyApi.listContacts()) ?? [];
            await Promise.all(contacts.value.map((c) => remember(c.contactPublicKey)));
            await sealWaiting();
        } catch (e: unknown) {
            error.value = AppError.fromUnknown(e).message;
        } finally {
            loading.value = false;
        }
    }

    /** Dossiers confiés et empreinte de sa propre clé. L'erreur est exposée, jamais relancée. */
    async function loadEntrusted(): Promise<void> {
        try {
            entrusted.value = (await legacyApi.listEntrusted()) ?? [];
            const own = isDemoSession() ? null : (useVaultStore().status?.publicKey ?? null);
            ownFingerprint.value = own ? await keyFingerprint(own) : null;
        } catch (e: unknown) {
            error.value = AppError.fromUnknown(e).message;
        }
    }

    /**
     * Scelle la clé du dossier pour chaque proche accepté sans enveloppe. Fail-soft : un échec (Coffre fermé, clé changée
     * entre-temps) laisse `sealPending` vrai, la prochaine ouverture réessaie.
     */
    async function sealWaiting(): Promise<void> {
        const waiting = contacts.value.filter((c) => c.status === 'accepted' && !c.sealed && c.contactPublicKey);
        sealPending.value = false;
        if (waiting.length === 0) return;
        if (isDemoSession()) {
            for (const contact of waiting) {
                replace(
                    await legacyApi.sealContact(contact.publicId, {
                        dkWrappedContact: LEGACY_DEMO_ENVELOPE,
                        contactPublicKey: contact.contactPublicKey!
                    })
                );
            }
            return;
        }
        const dossier = useLegacyStore().dossier;
        const bytes = dossier ? await useVaultStore().unwrapKeyBytes(dossierKeyAad(dossier.publicId), dossier.dkWrappedOwner) : null;
        if (!bytes) {
            sealPending.value = true;
            return;
        }
        try {
            for (const contact of waiting) {
                try {
                    const envelope = await sealForRecipient(bytes, contact.contactPublicKey!, contactEnvelopeAad(contact.publicId));
                    replace(
                        await legacyApi.sealContact(contact.publicId, {
                            dkWrappedContact: envelope,
                            contactPublicKey: contact.contactPublicKey!
                        })
                    );
                } catch {
                    sealPending.value = true;
                }
            }
        } finally {
            bytes.fill(0);
        }
    }

    function invite(payload: InviteLegacyContactPayload): Promise<LegacyContact> {
        return run(async () => {
            const created = await legacyApi.inviteContact({ ...payload, email: payload.email.trim() });
            replace(created);
            return created;
        });
    }

    function update(publicId: string, settings: LegacyContactSettings): Promise<LegacyContact> {
        return run(async () => {
            const updated = await legacyApi.updateContact(publicId, settings);
            replace(updated);
            return updated;
        });
    }

    function revoke(publicId: string): Promise<void> {
        return run(async () => {
            await legacyApi.revokeContact(publicId);
            contacts.value = contacts.value.filter((c) => c.publicId !== publicId);
        });
    }

    /** Accepte une invitation : la paire de clés est créée au besoin (Coffre ouvert requis). */
    function accept(publicId: string): Promise<void> {
        return run(async () => {
            if (!isDemoSession()) {
                const vault = useVaultStore();
                const publicKey = await vault.ensureKeyPair();
                if (!publicKey) throw new AppError('Ouvrez votre Coffre sur cet appareil pour accepter.', 400, LEGACY_KEY_MISSING_CODE);
                ownFingerprint.value = await keyFingerprint(publicKey);
            }
            const accepted = await legacyApi.acceptEntrusted(publicId);
            entrusted.value = entrusted.value.map((e) => (e.publicId === publicId ? accepted : e));
        });
    }

    function decline(publicId: string): Promise<void> {
        return run(async () => {
            await legacyApi.declineEntrusted(publicId);
            entrusted.value = entrusted.value.filter((e) => e.publicId !== publicId);
        });
    }

    function leave(publicId: string): Promise<void> {
        return run(async () => {
            await legacyApi.leaveEntrusted(publicId);
            entrusted.value = entrusted.value.filter((e) => e.publicId !== publicId);
        });
    }

    function patchContact(publicId: string, request: LegacyRequestSummary): void {
        contacts.value = contacts.value.map((c) => (c.publicId === publicId ? { ...c, latestRequest: request } : c));
    }

    function patchRequest(request: LegacyRequestSummary): void {
        contacts.value = contacts.value.map((c) => (c.latestRequest?.publicId === request.publicId ? { ...c, latestRequest: request } : c));
    }

    function patchEntrusted(publicId: string, request: LegacyRequestSummary | null): void {
        entrusted.value = entrusted.value.map((e) => (e.publicId === publicId ? { ...e, latestRequest: request } : e));
    }

    /** Le proche demande l'accès (step-up). Le délai affiché ne court qu'une fois l'avis parti. */
    function requestAccess(publicId: string, reason: LegacyRequestReason): Promise<LegacyRequestSummary> {
        return run(async () => {
            const request = await withStepUpRetry((stepUp) => legacyApi.requestAccess(publicId, { reason, stepUp }));
            patchEntrusted(publicId, request);
            return request;
        });
    }

    function cancelAccess(publicId: string): Promise<void> {
        return run(async () => {
            await legacyApi.cancelAccess(publicId);
            const current = entrusted.value.find((e) => e.publicId === publicId)?.latestRequest;
            patchEntrusted(publicId, current ? { ...current, status: 'cancelled', decidedAt: new Date().toISOString() } : null);
        });
    }

    /** Fin de délai simulée (démo seulement). */
    function advanceAccess(publicId: string): Promise<LegacyRequestSummary> {
        return run(async () => {
            const request = await legacyApi.advanceAccess(publicId);
            patchEntrusted(publicId, request);
            return request;
        });
    }

    /** Lecture d'un accès ouvert : déchiffrement sur cet appareil. */
    function readAccess(publicId: string): Promise<OpenedDossier> {
        return run(async () => decryptOpenedContent(await legacyApi.openedContent(publicId)));
    }

    /** Liste « premiers jours » partagée d'un dossier ouvert pour décès. */
    function listTasks(publicId: string): Promise<LegacyTask[]> {
        return run(async () => (await legacyApi.listTasks(publicId)) ?? []);
    }

    /** Coche ou décoche une ligne de la liste partagée ; renvoie la liste à jour. */
    function setTask(publicId: string, task: LegacyFirstDayKey, done: boolean): Promise<LegacyTask[]> {
        return run(async () => (await legacyApi.setTask(publicId, task, done)) ?? []);
    }

    /** Le propriétaire ouvre sans délai (step-up). */
    function openAccess(publicId: string, reason: LegacyRequestReason): Promise<LegacyRequestSummary> {
        return run(async () => {
            const request = await withStepUpRetry((stepUp) => legacyApi.openAccess(publicId, { reason, stepUp }));
            patchContact(publicId, request);
            return request;
        });
    }

    function refuseAccess(requestPublicId: string): Promise<void> {
        return run(async () => {
            patchRequest(await legacyApi.refuseAccess(requestPublicId));
        });
    }

    function revokeAccess(requestPublicId: string): Promise<void> {
        return run(async () => {
            patchRequest(await legacyApi.revokeAccess(requestPublicId));
        });
    }

    function closeAccess(requestPublicId: string): Promise<void> {
        return run(async () => {
            patchRequest(await legacyApi.closeAccess(requestPublicId));
        });
    }

    function reopenAccess(requestPublicId: string): Promise<void> {
        return run(async () => {
            patchRequest(await withStepUpRetry((stepUp) => legacyApi.reopenAccess(requestPublicId, stepUp)));
        });
    }

    function clearError(): void {
        error.value = null;
        planRequired.value = null;
    }

    /** Déconnexion. */
    function reset(): void {
        contacts.value = [];
        entrusted.value = [];
        fingerprints.value = {};
        ownFingerprint.value = null;
        loading.value = false;
        acting.value = false;
        sealPending.value = false;
        clearError();
    }

    return {
        contacts,
        entrusted,
        ownFingerprint,
        loading,
        acting,
        error,
        planRequired,
        sealPending,
        fingerprintOf,
        loadContacts,
        loadEntrusted,
        sealWaiting,
        invite,
        update,
        revoke,
        accept,
        decline,
        leave,
        requestAccess,
        cancelAccess,
        advanceAccess,
        readAccess,
        listTasks,
        setTask,
        openAccess,
        refuseAccess,
        revokeAccess,
        closeAccess,
        reopenAccess,
        clearError,
        reset
    };
});
