import { ONBOARDING_STEPS, type OnboardingStep } from '@/features/onboarding/types';

export const ONBOARDING_PATH = '/app/bienvenue';

/** Accueil guidé ouvert sur une étape. */
export function onboardingStepPath(step: OnboardingStep): string {
    return `${ONBOARDING_PATH}?etape=${step}`;
}

export function isOnboardingStep(value: unknown): value is OnboardingStep {
    return (ONBOARDING_STEPS as readonly unknown[]).includes(value);
}
