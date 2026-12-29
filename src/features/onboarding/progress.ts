import { ONBOARDING_STEPS, type OnboardingProgress, type OnboardingStep } from '@/features/onboarding/types';

/** Ce que l'application sait déjà de l'utilisateur. */
export type OnboardingFacts = {
    countryId: number | null | undefined;
    accountCount: number;
    categoryCount: number;
    transactionCount: number;
    budgetCount: number;
};

export function onboardingProgress(facts: OnboardingFacts): OnboardingProgress {
    return {
        region: facts.countryId != null,
        account: facts.accountCount > 0,
        categories: facts.categoryCount > 0,
        transactions: facts.transactionCount > 0,
        budget: facts.budgetCount > 0
    };
}

export function onboardingDoneCount(progress: OnboardingProgress): number {
    return ONBOARDING_STEPS.filter((step) => progress[step]).length;
}

/** Première étape à faire ; toutes faites : aucune. */
export function firstPendingStep(progress: OnboardingProgress): OnboardingStep | null {
    return ONBOARDING_STEPS.find((step) => !progress[step]) ?? null;
}

/** Prochaine étape à faire après `step` ; plus rien ensuite : aucune. */
export function pendingStepAfter(step: OnboardingStep, progress: OnboardingProgress): OnboardingStep | null {
    return ONBOARDING_STEPS.slice(ONBOARDING_STEPS.indexOf(step) + 1).find((next) => !progress[next]) ?? null;
}
