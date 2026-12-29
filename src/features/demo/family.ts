/**
 * Foyer de la démo : Sacha en est propriétaire, Marc admin, Chloé membre. Toutes les actions de `/api/family`
 * (transfert et dissolution compris) sont simulées avec les mêmes règles que l'API (droits par rôle, quota 5, un seul foyer, code expirant).
 */
import type {
    Family,
    FamilyInvitationCode,
    FamilyJoinPreview,
    FamilyMember,
    FamilyMembers,
    FamilyPendingInvitation,
    FamilyPermissions,
    FamilyRole,
    FamilyUserSummary
} from '@/features/family/types';
import { createPublicId, demoDb } from '@/features/demo/db';
import { leaveAll, returnAll } from '@/features/demo/family-return';
import { DEMO_USER_PUBLIC_ID, demoMe } from '@/features/demo/user';
import type { DemoFriend } from '@/features/demo/friends';
import { normalizeFamilyCode } from '@/features/family/rules';
import { AppError } from '@/utils/errors/app-error';

const MAX_MEMBERS = 5;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export type DemoFamilyMember = {
    memberPublicId: string;
    userPublicId: string;
    role: FamilyRole;
    status: 'active' | 'invite';
    joinedVia: 'creation' | 'invitation' | 'code';
    joinedAt: string | null;
    invitedById: string | null;
    invitedAt: string | null;
};

export type DemoFamily = {
    publicId: string;
    name: string;
    description: string | null;
    currency: string;
    rowVersion: number;
    createdAt: string;
    code: string;
    codeActive: boolean;
    codeExpiresAt: string | null;
    members: DemoFamilyMember[];
};

export function seedDemoFamily(): DemoFamily {
    return {
        publicId: 'FAMDEMO',
        name: 'Famille Démo',
        description: 'Le foyer de Sacha, Marc et Chloé.',
        currency: 'CHF',
        rowVersion: 1,
        createdAt: '2026-02-01T09:00:00.000Z',
        code: 'SACHA234',
        codeActive: false,
        codeExpiresAt: null,
        members: [
            member('FAMMSAC', DEMO_USER_PUBLIC_ID, 'chef', 'creation', '2026-02-01'),
            member('FAMMMAR', 'FRDMARC', 'admin', 'invitation', '2026-02-03'),
            member('FAMMCHL', 'FRDCHLO', 'membre', 'code', '2026-03-15')
        ]
    };
}

function member(
    id: string,
    userPublicId: string,
    role: FamilyRole,
    joinedVia: DemoFamilyMember['joinedVia'],
    joinedAt: string
): DemoFamilyMember {
    return { memberPublicId: id, userPublicId, role, status: 'active', joinedVia, joinedAt, invitedById: null, invitedAt: null };
}

type Result = { status: number; body: unknown };
const ok = (body: unknown): Result => ({ status: 200, body });
const created = (body: unknown): Result => ({ status: 201, body });
const noContent = (): Result => ({ status: 204, body: undefined });
const fail = (message: string, status: number): never => {
    throw new AppError(message, status);
};

function people(): DemoFriend[] {
    return demoDb().friendsDirectory;
}

function summary(userPublicId: string): FamilyUserSummary {
    if (userPublicId === DEMO_USER_PUBLIC_ID) {
        const me = demoMe();
        return {
            publicId: me.userPublicId,
            username: me.username,
            firstName: me.firstName,
            name: me.name,
            profilePicture: me.profilePicture
        };
    }
    const person = people().find((item) => item.userPublicId === userPublicId);
    return {
        publicId: userPublicId,
        username: person?.username ?? null,
        firstName: person?.firstName ?? null,
        name: person?.name ?? null,
        profilePicture: person?.profilePicture ?? null
    };
}

function current(): DemoFamily | null {
    return demoDb().family;
}

function requireFamily(): DemoFamily {
    return current() ?? fail('Foyer introuvable.', 404);
}

function active(family: DemoFamily) {
    return family.members.filter((item) => item.status === 'active');
}

function me(family: DemoFamily): DemoFamilyMember {
    return active(family).find((item) => item.userPublicId === DEMO_USER_PUBLIC_ID) ?? fail('Foyer introuvable.', 404);
}

function permissions(role: FamilyRole): FamilyPermissions {
    const manager = role === 'chef' || role === 'admin';
    return {
        canEdit: manager,
        canInvite: manager,
        canManageCode: manager,
        canRemoveMembers: manager,
        canManageRoles: role === 'chef',
        canTransferOwnership: role === 'chef',
        canDissolve: role === 'chef',
        canLeave: role !== 'chef',
        canManageResources: manager
    };
}

/** Propriétaire ou admin du foyer : lui seul complète ce qui est commun. */
export function demoManagesFamily(): boolean {
    const family = demoDb().family;
    return family != null && permissions(me(family).role).canManageResources === true;
}

function ensureManager(family: DemoFamily) {
    const role = me(family).role;
    if (role !== 'chef' && role !== 'admin') fail('Action réservée au propriétaire et aux admins du foyer.', 400);
}

function toFamily(family: DemoFamily): Family {
    const mine = me(family);
    const owner = family.members.find((item) => item.role === 'chef' && item.status === 'active')!;
    return {
        publicId: family.publicId,
        name: family.name,
        description: family.description,
        currency: family.currency,
        owner: summary(owner.userPublicId),
        myRole: mine.role,
        memberCount: active(family).length,
        seatsUsed: family.members.length,
        maxMembers: MAX_MEMBERS,
        rowVersion: family.rowVersion,
        createdAt: family.createdAt,
        permissions: permissions(mine.role),
        // Comme l'API tant que le système d'abonnement est désactivé : la démo n'a pas d'offre à perdre.
        plan: { state: 'ok', readOnlyFrom: null, dissolvesAt: null }
    };
}

function toMember(item: DemoFamilyMember): FamilyMember {
    return {
        memberPublicId: item.memberPublicId,
        user: summary(item.userPublicId),
        role: item.role,
        joinedVia: item.joinedVia,
        joinedAt: item.joinedAt,
        isMe: item.userPublicId === DEMO_USER_PUBLIC_ID
    };
}

function toPending(item: DemoFamilyMember): FamilyPendingInvitation {
    return {
        invitationPublicId: item.memberPublicId,
        invitee: summary(item.userPublicId),
        invitedBy: item.invitedById ? summary(item.invitedById) : null,
        invitedAt: item.invitedAt ?? new Date().toISOString()
    };
}

function listMembers(family: DemoFamily): FamilyMembers {
    const role = me(family).role;
    return {
        members: active(family).map(toMember),
        pendingInvitations: role === 'membre' ? [] : family.members.filter((item) => item.status === 'invite').map(toPending)
    };
}

function toCode(family: DemoFamily): FamilyInvitationCode {
    return { code: family.code, isActive: family.codeActive, expiresAt: family.codeExpiresAt };
}

function newCode(): string {
    let code = '';
    for (let i = 0; i < 8; i += 1) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    return code;
}

function codeUsable(family: DemoFamily, raw: string): boolean {
    return (
        family.codeActive &&
        family.code === normalizeFamilyCode(raw) &&
        (!family.codeExpiresAt || new Date(family.codeExpiresAt).getTime() > Date.now())
    );
}

function name(raw: unknown): string {
    const value = String(raw ?? '').trim();
    if (!value) fail('Le nom du foyer est obligatoire.', 400);
    if (value.length > 100) fail('Le nom du foyer ne doit pas dépasser 100 caractères.', 400);
    return value;
}

function createFamily(body: { name?: string; description?: string | null; currency?: string | null }): Result {
    if (current()) fail('Vous faites déjà partie d’un foyer : quittez-le d’abord.', 409);
    const today = new Date().toISOString();
    demoDb().family = {
        publicId: createPublicId(),
        name: name(body?.name),
        description: body?.description?.trim() || null,
        currency: body?.currency || 'CHF',
        rowVersion: 1,
        createdAt: today,
        code: newCode(),
        codeActive: false,
        codeExpiresAt: null,
        members: [member(createPublicId(), DEMO_USER_PUBLIC_ID, 'chef', 'creation', today.slice(0, 10))]
    };
    return created(toFamily(demoDb().family!));
}

function updateFamily(body: { rowVersion?: number; name?: string; description?: string | null; currency?: string }): Result {
    const family = requireFamily();
    ensureManager(family);
    if (body?.rowVersion !== family.rowVersion) fail('Le foyer a été modifié entre-temps : rechargez la page.', 409);
    let changed = false;
    if (body.name !== undefined && body.name.trim() !== family.name) {
        family.name = name(body.name);
        changed = true;
    }
    if (body.description !== undefined && (body.description?.trim() || null) !== family.description) {
        family.description = body.description?.trim() || null;
        changed = true;
    }
    if (body.currency !== undefined && body.currency !== family.currency) {
        family.currency = body.currency;
        changed = true;
    }
    if (changed) family.rowVersion += 1;
    return ok(toFamily(family));
}

function findActive(family: DemoFamily, memberPublicId: string): DemoFamilyMember {
    return active(family).find((item) => item.memberPublicId === memberPublicId) ?? fail('Membre introuvable.', 404);
}

function changeRole(memberPublicId: string, body: { role?: string }): Result {
    const family = requireFamily();
    if (me(family).role !== 'chef') fail('Seul le propriétaire peut changer un rôle.', 400);
    const target = findActive(family, memberPublicId);
    if (target.role === 'chef') fail('Le rôle du propriétaire passe par le transfert de propriété.', 400);
    if (body?.role !== 'admin' && body?.role !== 'membre') fail('Rôle invalide : admin ou membre.', 400);
    target.role = body.role as FamilyRole;
    return ok(toMember(target));
}

function removeMember(memberPublicId: string): Result {
    const family = requireFamily();
    const actor = me(family);
    const target = findActive(family, memberPublicId);
    const allowed =
        target.role !== 'chef' && target !== actor && (actor.role === 'chef' || (actor.role === 'admin' && target.role === 'membre'));
    if (!allowed) fail('Vous ne pouvez pas exclure ce membre.', 400);
    family.members = family.members.filter((item) => item !== target);
    freezeJointReturns([target.memberPublicId, target.userPublicId]);
    return noContent();
}

/** Un départ fige les déclarations communes de la personne ; sans `partnerIds`, toutes celles de Sacha. */
function freezeJointReturns(partnerIds?: string[]) {
    for (const tax of demoDb().taxReturns) {
        if (tax.joint !== 'pending' && tax.joint !== 'accepted') continue;
        if (!partnerIds || partnerIds.includes(tax.partnerPublicId ?? '')) tax.joint = 'frozen';
    }
}

function leave(): Result {
    const family = requireFamily();
    if (me(family).role === 'chef') fail('Le propriétaire ne peut pas quitter son foyer.', 400);
    leaveAll();
    freezeJointReturns();
    demoDb().family = null;
    return noContent();
}

function transfer(body: { memberPublicId?: string }): Result {
    const family = requireFamily();
    const mine = me(family);
    if (mine.role !== 'chef') fail('Seul le propriétaire peut transférer le foyer.', 400);
    const target = findActive(family, String(body?.memberPublicId ?? ''));
    if (target === mine) fail('Vous êtes déjà propriétaire de ce foyer.', 400);
    target.role = 'chef';
    mine.role = 'admin';
    family.rowVersion += 1;
    return ok(toFamily(family));
}

function dissolve(): Result {
    const family = requireFamily();
    if (me(family).role !== 'chef') fail('Seul le propriétaire peut dissoudre le foyer.', 400);
    returnAll();
    freezeJointReturns();
    demoDb().family = null;
    return noContent();
}

function invite(body: { userPublicId?: string }): Result {
    const family = requireFamily();
    ensureManager(family);
    const friend = people().find((item) => item.userPublicId === body?.userPublicId && item.status === 'accepted');
    if (!friend) fail('Vous ne pouvez inviter qu’un ami.', 400);
    if (family.members.some((item) => item.userPublicId === friend!.userPublicId))
        fail('Cette personne est déjà dans le foyer ou invitée.', 409);
    if (family.members.length >= MAX_MEMBERS) fail('Le foyer est complet.', 400);
    const row: DemoFamilyMember = {
        memberPublicId: createPublicId(),
        userPublicId: friend!.userPublicId,
        role: 'membre',
        status: 'invite',
        joinedVia: 'invitation',
        joinedAt: null,
        invitedById: DEMO_USER_PUBLIC_ID,
        invitedAt: new Date().toISOString()
    };
    family.members.push(row);
    return created(toPending(row));
}

function cancelInvitation(invitationPublicId: string): Result {
    const family = requireFamily();
    ensureManager(family);
    const row = family.members.find((item) => item.memberPublicId === invitationPublicId && item.status === 'invite');
    if (!row) fail('Invitation introuvable.', 404);
    family.members = family.members.filter((item) => item !== row);
    return noContent();
}

function activateCode(body: { regenerate?: boolean; expiresInDays?: number | null }): Result {
    const family = requireFamily();
    ensureManager(family);
    const days = body?.expiresInDays ?? 7;
    if (days < 1 || days > 30) fail('La durée doit être comprise entre 1 et 30 jours.', 400);
    if (body?.regenerate) family.code = newCode();
    family.codeActive = true;
    family.codeExpiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
    return ok(toCode(family));
}

function preview(raw: string): Result {
    const family = current();
    if (!family || !codeUsable(family, raw)) fail('Code d’invitation introuvable.', 404);
    const owner = family!.members.find((item) => item.role === 'chef')!;
    const body: FamilyJoinPreview = {
        familyName: family!.name,
        owner: summary(owner.userPublicId),
        memberCount: active(family!).length,
        maxMembers: MAX_MEMBERS,
        isFull: family!.members.length >= MAX_MEMBERS
    };
    return ok(body);
}

function join(body: { code?: string }): Result {
    const family = current();
    if (!family || !codeUsable(family, String(body?.code ?? ''))) fail('Code d’invitation introuvable.', 404);
    return fail('Vous faites déjà partie d’un foyer : quittez-le d’abord.', 400);
}

/** Routes `/api/family` de la démo ; `null` si la route n'est pas du foyer. */
export function routeFamily(method: string, path: string, body: unknown): Result | null {
    if (path !== '/api/family' && !path.startsWith('/api/family/')) return null;
    const rest = path.slice('/api/family'.length).split('/').filter(Boolean).map(decodeURIComponent);
    const input = (body ?? {}) as Record<string, unknown>;

    if (rest.length === 0) {
        if (method === 'GET') {
            const family = current();
            return family ? ok(toFamily(family)) : noContent();
        }
        if (method === 'POST') return createFamily(input);
        if (method === 'PATCH') return updateFamily(input);
        if (method === 'DELETE') return dissolve();
    }
    if (rest[0] === 'members') {
        if (rest.length === 1 && method === 'GET') return ok(listMembers(requireFamily()));
        if (rest.length === 2 && method === 'PATCH') return changeRole(rest[1], input);
        if (rest.length === 2 && method === 'DELETE') return removeMember(rest[1]);
    }
    if (rest[0] === 'leave' && method === 'POST') return leave();
    if (rest[0] === 'transfer' && method === 'POST') return transfer(input);
    if (rest[0] === 'invitations') {
        if (rest.length === 1 && method === 'POST') return invite(input);
        if (rest[1] === 'received' && method === 'GET') return ok([]);
        if (rest.length === 2 && method === 'DELETE') return cancelInvitation(rest[1]);
        if (rest.length === 3 && method === 'POST') return fail('Invitation introuvable.', 404);
    }
    if (rest[0] === 'code') {
        const family = requireFamily();
        ensureManager(family);
        if (method === 'GET') return ok(toCode(family));
        if (method === 'POST') return activateCode(input);
        if (method === 'DELETE') {
            family.codeActive = false;
            return noContent();
        }
    }
    if (rest[0] === 'join') {
        if (rest.length === 2 && method === 'GET') return preview(rest[1]);
        if (rest.length === 1 && method === 'POST') return join(input);
    }
    return fail('Route du foyer inconnue en démo.', 404);
}
