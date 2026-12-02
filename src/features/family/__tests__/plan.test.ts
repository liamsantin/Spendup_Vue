import { describe, expect, it } from 'vitest';
import { FAMILY_CREATE_FEATURE, FAMILY_PLAN_CODE, familyPlanNotice, planRequirementFrom } from '@/features/family/rules';
import { AppError } from '@/utils/errors/app-error';

describe('offre Famille (phase 7)', () => {
    it('lit l’offre requise dans une erreur PLAN_REQUIRED', () => {
        const error = new AppError('Créer un foyer demande l’offre Famille.', 403, 'PLAN_REQUIRED', {
            featureCode: 'family.create',
            requiredPlanCode: 'family'
        });
        expect(planRequirementFrom(error)).toEqual({ featureCode: 'family.create', requiredPlanCode: 'family' });
    });

    it('complète les détails absents et ignore les autres erreurs', () => {
        expect(planRequirementFrom(new AppError('x', 403, 'PLAN_REQUIRED'))).toEqual({
            featureCode: FAMILY_CREATE_FEATURE,
            requiredPlanCode: FAMILY_PLAN_CODE
        });
        expect(planRequirementFrom(new AppError('x', 400))).toBeNull();
        expect(planRequirementFrom('oups')).toBeNull();
    });

    it('ne signale l’offre que hors état ok', () => {
        const grace = { state: 'grace' as const, readOnlyFrom: '2026-12-15T00:00:00Z', dissolvesAt: '2027-01-14T00:00:00Z' };
        expect(familyPlanNotice({ plan: grace })).toBe(grace);
        expect(familyPlanNotice({ plan: { state: 'ok', readOnlyFrom: null, dissolvesAt: null } })).toBeNull();
        expect(familyPlanNotice({ plan: undefined })).toBeNull();
        expect(familyPlanNotice(null)).toBeNull();
    });
});
