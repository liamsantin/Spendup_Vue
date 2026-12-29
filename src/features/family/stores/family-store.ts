import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { familyApi } from '@/features/family/api';
import { planRequirementFrom, sortFamilyMembers, type PlanRequirement } from '@/features/family/rules';
import type {
    CreateFamilyPayload,
    Family,
    FamilyInvitationCode,
    FamilyMember,
    FamilyPendingInvitation,
    ReceivedFamilyInvitation,
    UpdateFamilyPayload
} from '@/features/family/types';
import { getErrorMessage } from '@/utils/errors/app-error';

/**
 * Foyer courant : foyer, membres, invitations (envoyées et reçues), code.
 * Les mutations rechargent ce qu'elles touchent ; l'erreur est exposée dans `error` puis relancée.
 */
export const useFamilyStore = defineStore('family', () => {
    const family = ref<Family | null>(null);
    const members = ref<FamilyMember[]>([]);
    const pendingInvitations = ref<FamilyPendingInvitation[]>([]);
    const received = ref<ReceivedFamilyInvitation[]>([]);
    const code = ref<FamilyInvitationCode | null>(null);
    const loaded = ref(false);
    const loading = ref(false);
    const acting = ref(false);
    const error = ref<string | null>(null);
    /** Dernière action refusée faute d'offre (403 `PLAN_REQUIRED`, phase 7) : l'écran propose l'offre requise. */
    const planRequired = ref<PlanRequirement | null>(null);

    const hasFamily = computed(() => family.value != null);
    const permissions = computed(() => family.value?.permissions ?? null);
    const seatsLeft = computed(() => (family.value ? Math.max(0, family.value.maxMembers - family.value.seatsUsed) : 0));

    let ensuring: Promise<void> | null = null;
    /** Change à chaque remise à zéro : une réponse demandée avant la déconnexion n'écrit plus rien. */
    let session = 0;

    function clearFamily() {
        family.value = null;
        members.value = [];
        pendingInvitations.value = [];
        code.value = null;
    }

    /** Déconnexion : plus rien du foyer ni des invitations de la personne précédente. */
    function reset() {
        session += 1;
        clearFamily();
        received.value = [];
        loaded.value = false;
        loading.value = false;
        acting.value = false;
        error.value = null;
        planRequired.value = null;
        ensuring = null;
    }

    async function loadDetails() {
        const current = family.value;
        if (!current) {
            clearFamily();
            return;
        }
        const asked = session;
        const [list, currentCode] = await Promise.all([
            familyApi.members(),
            current.permissions.canManageCode ? familyApi.code() : Promise.resolve(null)
        ]);
        if (asked !== session) return;
        members.value = sortFamilyMembers(list.members ?? []);
        pendingInvitations.value = list.pendingInvitations ?? [];
        code.value = currentCode;
    }

    /** Foyer et invitations reçues (toujours utiles : bandeau, page sans foyer). */
    async function load() {
        const asked = session;
        loading.value = true;
        error.value = null;
        try {
            const [current, invitations] = await Promise.all([familyApi.get(), familyApi.received()]);
            if (asked !== session) return;
            family.value = current;
            received.value = invitations ?? [];
            await loadDetails();
            if (asked === session) loaded.value = true;
        } catch (e: unknown) {
            if (asked === session) error.value = getErrorMessage(e);
            throw e;
        } finally {
            if (asked === session) loading.value = false;
        }
    }

    /** Foyer seul, sans détails, s'il n'est pas déjà chargé (formulaires « commun » des autres pages). Sans erreur. */
    function ensureFamily(): Promise<void> {
        if (loaded.value || family.value) return Promise.resolve();
        const asked = session;
        ensuring ??= familyApi
            .get()
            .then((current) => {
                if (asked === session && !loaded.value) family.value = current;
            })
            .catch(() => undefined)
            .finally(() => {
                if (asked === session) ensuring = null;
            });
        return ensuring;
    }

    /** Seulement les invitations reçues (bandeau du tableau de bord). */
    async function loadReceived() {
        try {
            received.value = (await familyApi.received()) ?? [];
        } catch {
            received.value = [];
        }
    }

    async function run<T>(action: () => Promise<T>, after: 'family' | 'details' | 'none' = 'details'): Promise<T> {
        acting.value = true;
        error.value = null;
        planRequired.value = null;
        try {
            const result = await action();
            if (after === 'family') await load();
            else if (after === 'details') {
                family.value = await familyApi.get();
                await loadDetails();
            }
            return result;
        } catch (e: unknown) {
            error.value = getErrorMessage(e);
            planRequired.value = planRequirementFrom(e);
            throw e;
        } finally {
            acting.value = false;
        }
    }

    const create = (body: CreateFamilyPayload) => run(() => familyApi.create(body), 'family');

    /** `rowVersion` lu du foyer affiché : 409 si un autre responsable l'a modifié entre-temps. */
    function update(changes: Omit<UpdateFamilyPayload, 'rowVersion'>) {
        const rowVersion = family.value?.rowVersion ?? 0;
        return run(async () => {
            family.value = await familyApi.update({ ...changes, rowVersion });
        }, 'none');
    }

    const setRole = (memberPublicId: string, role: 'admin' | 'membre') => run(() => familyApi.changeRole(memberPublicId, role));
    const removeMember = (memberPublicId: string) => run(() => familyApi.removeMember(memberPublicId));
    const leave = () => run(() => familyApi.leave(), 'family');
    const transfer = (memberPublicId: string) => run(() => familyApi.transfer(memberPublicId));
    const dissolve = () => run(() => familyApi.dissolve(), 'family');
    const invite = (userPublicId: string) => run(() => familyApi.invite(userPublicId));
    const cancelInvitation = (invitationPublicId: string) => run(() => familyApi.cancelInvitation(invitationPublicId));
    const accept = (invitationPublicId: string) => run(() => familyApi.accept(invitationPublicId), 'family');
    const decline = (invitationPublicId: string) =>
        run(async () => {
            await familyApi.decline(invitationPublicId);
            received.value = received.value.filter((item) => item.invitationPublicId !== invitationPublicId);
        }, 'none');

    function activateCode(regenerate: boolean, expiresInDays: number) {
        return run(async () => {
            code.value = await familyApi.activateCode({ regenerate, expiresInDays });
        }, 'none');
    }

    function deactivateCode() {
        return run(async () => {
            await familyApi.deactivateCode();
            code.value = await familyApi.code();
        }, 'none');
    }

    const join = (rawCode: string) => run(() => familyApi.join(rawCode), 'family');

    return {
        family,
        members,
        pendingInvitations,
        received,
        code,
        loaded,
        loading,
        acting,
        error,
        planRequired,
        hasFamily,
        permissions,
        seatsLeft,
        load,
        ensureFamily,
        loadReceived,
        create,
        update,
        setRole,
        removeMember,
        leave,
        transfer,
        dissolve,
        invite,
        cancelInvitation,
        accept,
        decline,
        activateCode,
        deactivateCode,
        join,
        reset
    };
});
