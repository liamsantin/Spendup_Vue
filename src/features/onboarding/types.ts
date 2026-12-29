/** Étapes de l'accueil guidé, dans l'ordre d'affichage. Les catégories passent avant l'import : il les reconnaît alors. */
export const ONBOARDING_STEPS = ['region', 'account', 'categories', 'transactions', 'budget'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** Étape faite ou non, d'après les données de l'utilisateur (rien n'est enregistré à part). */
export type OnboardingProgress = Record<OnboardingStep, boolean>;
