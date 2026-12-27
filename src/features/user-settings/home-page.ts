import { BUDGETS_PATHS } from '@/features/budgets/paths';
import { ONBOARDING_PATH } from '@/features/onboarding/paths';
import { RECURRENCES_PATHS } from '@/features/recurring-payments/paths';
import { HOME_PAGES, type HomePage } from '@/features/user-settings/types';

/** Adresse de chaque page d'accueil possible (`homePage`). */
export const HOME_PAGE_PATHS: Record<HomePage, string> = {
    dashboard: '/app',
    calendar: '/app/calendrier',
    transactions: '/app/finances/transactions',
    accounts: '/app/finances/comptes',
    budgets: BUDGETS_PATHS.list,
    recurring: RECURRENCES_PATHS.echeances
};

/** Adresse de la page d'accueil réglée ; valeur inconnue : le tableau de bord. */
export function homePagePath(page: unknown): string {
    return (HOME_PAGES as readonly unknown[]).includes(page) ? HOME_PAGE_PATHS[page as HomePage] : HOME_PAGE_PATHS.dashboard;
}

/**
 * Page d'accueil de l'utilisateur connecté (réglages chargés au besoin) : l'accueil guidé la première fois, puis la page
 * réglée. Réglages indisponibles : le tableau de bord, la connexion n'est jamais bloquée.
 */
export async function resolveHomePagePath(): Promise<string> {
    try {
        const { useUserSettingsStore } = await import('@/features/user-settings/stores/user-settings-store');
        const store = useUserSettingsStore();
        await store.ensureLoaded();
        return store.current.onboardingSeen ? homePagePath(store.current.homePage) : ONBOARDING_PATH;
    } catch {
        return HOME_PAGE_PATHS.dashboard;
    }
}
