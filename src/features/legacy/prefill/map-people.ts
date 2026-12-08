/** Tiers « conseillers » → « personnes et conseillers » ; profil de prévoyance → « prévoyance ». Fonctions pures. */
import type { RetirementProfile } from '@/features/retirement/types';
import type { Tier, TierRole } from '@/features/tiers/types';
import { compact, legacyProposal } from '@/features/legacy/prefill/proposal';
import type { LegacyProposal } from '@/features/legacy/prefill/types';

/**
 * Rôles de tier à proposer (liste réelle de `TierRole`, qui n'a ni notaire ni fiduciaire) : contact personnel (proche,
 * notaire ou fiduciaire saisis comme contact), médecin, employeur (à prévenir).
 */
export const LEGACY_PEOPLE_ROLES: readonly TierRole[] = ['contactPersonnel', 'medecin', 'employeur'];
/** Rôles proposés seulement pour une personne (conseiller bancaire, agent d'assurance), pas pour l'établissement. */
export const LEGACY_ADVISOR_PERSON_ROLES: readonly TierRole[] = ['banque', 'assurance'];

/** Vrai pour un tier à proposer en « personnes et conseillers ». */
export function isLegacyAdvisorTier(tier: Pick<Tier, 'roles' | 'nature'>): boolean {
    const roles = tier.roles ?? [];
    if (roles.some((role) => LEGACY_PEOPLE_ROLES.includes(role))) return true;
    return tier.nature === 'person' && roles.some((role) => LEGACY_ADVISOR_PERSON_ROLES.includes(role));
}

export function mapTiers(tiers: readonly Tier[]): LegacyProposal[] {
    return compact(
        tiers.filter(isLegacyAdvisorTier).map((tier) =>
            legacyProposal('tier', tier.publicId, 'people', {
                name: tier.name,
                institution: tier.company?.legalName ?? tier.organization?.officialName ?? null,
                details: { phone: tier.phone, email: tier.email }
            })
        )
    );
}

/** Identifiant du profil de prévoyance (un seul par compte, sans identifiant public côté API). */
export const RETIREMENT_PROFILE_ENTITY_ID = 'profile';

/**
 * Profil de prévoyance enregistré (AVS, LPP, 3a), sous un libellé fixe fourni par l'écran.
 * @param profile Profil lu (`input` nul : aucun profil).
 * @param label Titre de l'élément proposé.
 */
export function mapRetirementProfile(profile: RetirementProfile | null | undefined, label: string): LegacyProposal[] {
    const input = profile?.input;
    if (!input) return [];
    return compact([
        legacyProposal('retirementProfile', RETIREMENT_PROFILE_ENTITY_ID, 'pension', {
            name: label,
            details: {
                avsMonthlyPension: input.avsMonthlyPension || null,
                lppCapital: input.lppCapital || null,
                lppAnnualPension: input.lppAnnualPension || null,
                pillar3aCapital: input.pillar3aCapital || null
            }
        })
    ]);
}
