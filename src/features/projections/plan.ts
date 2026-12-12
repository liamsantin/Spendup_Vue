import { AppError } from '@/utils/errors/app-error';

/** Erreur API d'une action réservée à une offre (403). */
export const PROJECTION_PLAN_REQUIRED_CODE = 'PLAN_REQUIRED';
/** Fonction de l'offre qui ouvre les Outils, dont les projections (`SubscriptionCatalog.Tools`). */
export const PROJECTION_TOOLS_FEATURE = 'tools';
/** Offre annoncée par défaut si l'API ne la précise pas. */
export const PROJECTION_PLAN_CODE = 'solo';

export type ProjectionPlanRequirement = { featureCode: string; requiredPlanCode: string };

/**
 * Offre manquante d'après une erreur `PLAN_REQUIRED` (création ou duplication, D10), sinon `null`. Lire, modifier et
 * supprimer une projection ne sont jamais soumis à l'offre ; rien n'est contrôlé tant que l'abonnement est inactif.
 */
export function projectionPlanRequirementFrom(error: unknown): ProjectionPlanRequirement | null {
    const appError = AppError.fromUnknown(error);
    if (appError.code !== PROJECTION_PLAN_REQUIRED_CODE) return null;
    const details = (appError.details ?? {}) as Partial<ProjectionPlanRequirement>;
    return {
        featureCode: details.featureCode ?? PROJECTION_TOOLS_FEATURE,
        requiredPlanCode: details.requiredPlanCode ?? PROJECTION_PLAN_CODE
    };
}
