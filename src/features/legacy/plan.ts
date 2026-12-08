import { AppError } from '@/utils/errors/app-error';

/** Erreur API d'une action réservée à une offre (403). */
export const LEGACY_PLAN_REQUIRED_CODE = 'PLAN_REQUIRED';
/** Fonction de l'offre qui permet de préparer le dossier (`SubscriptionCatalog.LegacyPrepare`). */
export const LEGACY_PREPARE_FEATURE = 'legacy.prepare';
/** Offre annoncée par défaut si l'API ne la précise pas. */
export const LEGACY_PLAN_CODE = 'solo';

export type LegacyPlanRequirement = { featureCode: string; requiredPlanCode: string };

/**
 * Offre manquante d'après une erreur `PLAN_REQUIRED` (création ou modification du dossier), sinon `null`.
 * Lecture, suppression et impression ne sont jamais soumises à l'offre (principe 10).
 */
export function legacyPlanRequirementFrom(error: unknown): LegacyPlanRequirement | null {
    const appError = AppError.fromUnknown(error);
    if (appError.code !== LEGACY_PLAN_REQUIRED_CODE) return null;
    const details = (appError.details ?? {}) as Partial<LegacyPlanRequirement>;
    return {
        featureCode: details.featureCode ?? LEGACY_PREPARE_FEATURE,
        requiredPlanCode: details.requiredPlanCode ?? LEGACY_PLAN_CODE
    };
}
