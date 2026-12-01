/** Contrat `/api/family` (voir `Contracts/Family/FamilyContracts.cs` côté API). */

/** `chef` = propriétaire. */
export type FamilyRole = 'chef' | 'admin' | 'membre';
export type FamilyJoinedVia = 'creation' | 'invitation' | 'code';

/** Profil résumé : jamais d'e-mail ni de donnée financière. Même forme que `FriendUser`. */
export type FamilyUserSummary = {
    publicId: string;
    username: string | null;
    firstName: string | null;
    name: string | null;
    profilePicture: string | null;
};

export type FamilyPermissions = {
    canEdit: boolean;
    canInvite: boolean;
    canManageCode: boolean;
    canRemoveMembers: boolean;
    canManageRoles: boolean;
    canTransferOwnership: boolean;
    canDissolve: boolean;
    canLeave: boolean;
    /** Créer, modifier, supprimer les comptes, budgets et objectifs communs (propriétaire et admins). */
    canManageResources?: boolean;
};

/** `GET /api/family` (204 → pas de foyer). `seatsUsed` = membres actifs + invitations en attente. */
export type Family = {
    publicId: string;
    name: string;
    description: string | null;
    currency: string;
    owner: FamilyUserSummary;
    myRole: FamilyRole;
    memberCount: number;
    seatsUsed: number;
    maxMembers: number;
    rowVersion: number;
    createdAt: string;
    permissions: FamilyPermissions;
};

export type CreateFamilyPayload = {
    name: string;
    description?: string | null;
    currency?: string | null;
};

/** Clé absente → inchangé ; `description` à `null` → effacée. */
export type UpdateFamilyPayload = {
    rowVersion: number;
    name?: string;
    description?: string | null;
    currency?: string;
};

export type FamilyMember = {
    memberPublicId: string;
    user: FamilyUserSummary;
    role: FamilyRole;
    joinedVia: FamilyJoinedVia;
    /** `yyyy-MM-dd`. */
    joinedAt: string | null;
    isMe: boolean;
};

export type FamilyPendingInvitation = {
    invitationPublicId: string;
    invitee: FamilyUserSummary;
    invitedBy: FamilyUserSummary | null;
    invitedAt: string;
};

/** Invitations en attente renseignées pour le propriétaire et les admins seulement. */
export type FamilyMembers = {
    members: FamilyMember[];
    pendingInvitations: FamilyPendingInvitation[];
};

export type ReceivedFamilyInvitation = {
    invitationPublicId: string;
    familyName: string;
    invitedBy: FamilyUserSummary | null;
    owner: FamilyUserSummary;
    memberCount: number;
    invitedAt: string;
};

export type FamilyInvitationCode = {
    code: string;
    isActive: boolean;
    expiresAt: string | null;
};

export type ActivateFamilyCodePayload = {
    regenerate?: boolean;
    /** 1 à 30, défaut 7. */
    expiresInDays?: number | null;
};

export type FamilyJoinPreview = {
    familyName: string;
    owner: FamilyUserSummary;
    memberCount: number;
    maxMembers: number;
    isFull: boolean;
};
