import type { Family, FamilyInvitationCode, FamilyMember, FamilyPermissions, FamilyPlan, FamilyRole } from '@/features/family/types';
import { AppError } from '@/utils/errors/app-error';

/** Page du foyer (P4) et lien d'invitation par code. */
export const FAMILY_PATH = '/app/foyer';
export const FAMILY_JOIN_PATH = `${FAMILY_PATH}/rejoindre`;

export const FAMILY_NAME_MAX_LENGTH = 100;
export const FAMILY_DESCRIPTION_MAX_LENGTH = 500;
export const FAMILY_CODE_LENGTH = 8;
export const FAMILY_CODE_DEFAULT_DAYS = 7;
export const FAMILY_CODE_MAX_DAYS = 30;
/** Devises acceptées par l'API (celles des comptes). */
export const FAMILY_CURRENCIES = ['CHF', 'EUR', 'USD', 'GBP'] as const;

/** Erreur API d'une action réservée à une offre (403). */
export const PLAN_REQUIRED_CODE = 'PLAN_REQUIRED';
/** Fonction et offre qui permettent de créer un foyer. */
export const FAMILY_CREATE_FEATURE = 'family.create';
export const FAMILY_PLAN_CODE = 'family';

export type PlanRequirement = { featureCode: string; requiredPlanCode: string };

/** Offre manquante d'après une erreur API `PLAN_REQUIRED`, sinon `null`. */
export function planRequirementFrom(error: unknown): PlanRequirement | null {
    const appError = AppError.fromUnknown(error);
    if (appError.code !== PLAN_REQUIRED_CODE) return null;
    const details = (appError.details ?? {}) as Partial<PlanRequirement>;
    return {
        featureCode: details.featureCode ?? FAMILY_CREATE_FEATURE,
        requiredPlanCode: details.requiredPlanCode ?? FAMILY_PLAN_CODE
    };
}

/** Offre du foyer à signaler (grâce ou lecture seule), sinon `null`. */
export function familyPlanNotice(family: Pick<Family, 'plan'> | null | undefined): FamilyPlan | null {
    const plan = family?.plan;
    return plan && plan.state !== 'ok' ? plan : null;
}

/** Alphabet du code côté API : ni 0/O, ni 1/I/L. */
const CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;

/** Même normalisation que l'API : majuscules, espaces et tirets ignorés. */
export function normalizeFamilyCode(raw: string | null | undefined): string {
    return String(raw ?? '')
        .toUpperCase()
        .replace(/[\s-]+/g, '');
}

export function isValidFamilyCode(raw: string | null | undefined): boolean {
    return CODE_PATTERN.test(normalizeFamilyCode(raw));
}

/** Code affiché en deux blocs lisibles (`ABCD-EFGH`). */
export function formatFamilyCode(code: string): string {
    const normalized = normalizeFamilyCode(code);
    return normalized.length === FAMILY_CODE_LENGTH ? `${normalized.slice(0, 4)}-${normalized.slice(4)}` : normalized;
}

/** Chemin applicatif du lien d'invitation (`/app/foyer/rejoindre/{code}`). */
export function familyJoinPath(code: string): string {
    return `${FAMILY_JOIN_PATH}/${encodeURIComponent(normalizeFamilyCode(code))}`;
}

export type FamilyCodeState = 'active' | 'inactive' | 'expired';

export function familyCodeState(code: FamilyInvitationCode | null | undefined, now: Date = new Date()): FamilyCodeState {
    if (!code?.isActive) return 'inactive';
    if (code.expiresAt && new Date(code.expiresAt).getTime() <= now.getTime()) return 'expired';
    return 'active';
}

const ROLE_ORDER: Record<FamilyRole, number> = { chef: 0, admin: 1, membre: 2 };

/** Propriétaire, puis admins, puis membres ; à rôle égal, les plus anciens d'abord. */
export function sortFamilyMembers(members: FamilyMember[]): FamilyMember[] {
    return [...members].sort(
        (a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || String(a.joinedAt ?? '').localeCompare(String(b.joinedAt ?? ''))
    );
}

/** Actions proposées sur un membre, d'après les droits de l'appelant (section 5.3 de la roadmap). */
export function memberActions(
    member: FamilyMember,
    permissions: FamilyPermissions,
    myRole: FamilyRole
): { promote: boolean; demote: boolean; remove: boolean } {
    if (member.isMe || member.role === 'chef') return { promote: false, demote: false, remove: false };
    const remove = permissions.canRemoveMembers && (myRole === 'chef' || member.role === 'membre');
    return {
        promote: permissions.canManageRoles && member.role === 'membre',
        demote: permissions.canManageRoles && member.role === 'admin',
        remove
    };
}
