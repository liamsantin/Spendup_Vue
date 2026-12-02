import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import type {
    ActivateFamilyCodePayload,
    CreateFamilyPayload,
    Family,
    FamilyInvitationCode,
    FamilyJoinPreview,
    FamilyMembers,
    FamilyPendingInvitation,
    FamilyRole,
    FamilyMember,
    ReceivedFamilyInvitation,
    UpdateFamilyPayload
} from '@/features/family/types';

const id = (value: string) => encodeURIComponent(value);

/** Foyer **courant** de l'utilisateur : aucune route ne prend d'identifiant de foyer. */
export const familyApi = {
    /** `null` sans foyer (204). */
    async get(): Promise<Family | null> {
        const result = (await fetchWrapper.get('/api/family')) as Family | null | undefined;
        return result ?? null;
    },

    create(body: CreateFamilyPayload) {
        return fetchWrapper.post('/api/family', body) as Promise<Family>;
    },

    update(body: UpdateFamilyPayload) {
        return fetchWrapper.patch('/api/family', body) as Promise<Family>;
    },

    members() {
        return fetchWrapper.get('/api/family/members') as Promise<FamilyMembers>;
    },

    changeRole(memberPublicId: string, role: Exclude<FamilyRole, 'chef'>) {
        return fetchWrapper.patch(`/api/family/members/${id(memberPublicId)}`, { role }) as Promise<FamilyMember>;
    },

    removeMember(memberPublicId: string) {
        return fetchWrapper.delete(`/api/family/members/${id(memberPublicId)}`) as Promise<void>;
    },

    /** L'ancien propriétaire devient admin ; renvoie le foyer vu par lui. */
    transfer(memberPublicId: string) {
        return fetchWrapper.post('/api/family/transfer', { memberPublicId }) as Promise<Family>;
    },

    /** Dissolution (propriétaire) : calendriers Famille rendus au propriétaire. */
    dissolve() {
        return fetchWrapper.delete('/api/family') as Promise<void>;
    },

    leave() {
        return fetchWrapper.post('/api/family/leave') as Promise<void>;
    },

    invite(userPublicId: string) {
        return fetchWrapper.post('/api/family/invitations', { userPublicId }) as Promise<FamilyPendingInvitation>;
    },

    cancelInvitation(invitationPublicId: string) {
        return fetchWrapper.delete(`/api/family/invitations/${id(invitationPublicId)}`) as Promise<void>;
    },

    received() {
        return fetchWrapper.get('/api/family/invitations/received') as Promise<ReceivedFamilyInvitation[]>;
    },

    accept(invitationPublicId: string) {
        return fetchWrapper.post(`/api/family/invitations/${id(invitationPublicId)}/accept`) as Promise<Family>;
    },

    decline(invitationPublicId: string) {
        return fetchWrapper.post(`/api/family/invitations/${id(invitationPublicId)}/decline`) as Promise<void>;
    },

    code() {
        return fetchWrapper.get('/api/family/code') as Promise<FamilyInvitationCode>;
    },

    activateCode(body: ActivateFamilyCodePayload) {
        return fetchWrapper.post('/api/family/code', body) as Promise<FamilyInvitationCode>;
    },

    deactivateCode() {
        return fetchWrapper.delete('/api/family/code') as Promise<void>;
    },

    preview(code: string) {
        return fetchWrapper.get(`/api/family/join/${id(code)}`) as Promise<FamilyJoinPreview>;
    },

    join(code: string) {
        return fetchWrapper.post('/api/family/join', { code }) as Promise<Family>;
    }
};
