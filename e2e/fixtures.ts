import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

/** Avertissement du navigateur attendu : la CSP en `<meta>` ignore `frame-ancestors` (porté par l'en-tête HTTP). */
const IGNORED_CONSOLE_ERRORS = [/frame-ancestors' is ignored when delivered via a <meta> element/];

/** Mêmes règles que `src/test/axe.ts` (WCAG 2.2 A/AA), contraste compris : il se calcule dans un vrai navigateur. */
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

type Fixtures = {
    /** Erreurs JS et console relevées pendant le test ; le test échoue s'il en reste à la fin. */
    pageErrors: string[];
    /** Audit axe-core de la page (ou d'une partie) ; échoue avec la liste des violations. */
    checkA11y: (include?: string) => Promise<void>;
};

export const test = base.extend<Fixtures>({
    pageErrors: [
        async ({ page }, use) => {
            const errors: string[] = [];
            page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
            page.on('console', (message) => {
                if (message.type() !== 'error') return;
                const text = message.text();
                if (IGNORED_CONSOLE_ERRORS.some((pattern) => pattern.test(text))) return;
                errors.push(`console: ${text}`);
            });
            await use(errors);
            expect(errors, 'erreurs JS ou console pendant le parcours').toEqual([]);
        },
        { auto: true }
    ],
    checkA11y: async ({ page }, use) => {
        await use(async (include?: string) => {
            await waitForAnimations(page);
            let builder = new AxeBuilder({ page }).withTags(AXE_TAGS);
            if (include) builder = builder.include(include);
            const { violations } = await builder.analyze();
            const summary = violations.map(
                (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => `${n.target.join(' ')} — ${n.failureSummary ?? ''}`).join(' | ')}`
            );
            expect(summary, `violations axe sur ${page.url()}`).toEqual([]);
        });
    }
});

export { expect };

/**
 * Attend la fin des animations et transitions finies (ouverture des modales, fondus) : pendant un fondu,
 * axe mesurerait le contraste sur un texte encore à moitié transparent. Les animations sans fin (chargement)
 * sont ignorées.
 */
async function waitForAnimations(page: Page): Promise<void> {
    await page.evaluate(() =>
        Promise.all(
            document
                .getAnimations()
                .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
                .map((animation) => animation.finished.catch(() => undefined))
        )
    );
}

/** Ouvre une page de la démo et attend son titre principal. */
export async function openDemoPage(page: Page, path: string, heading: string | RegExp): Promise<void> {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
}

/**
 * Navigation interne sans recharger la page : un rechargement remet la démo à zéro
 * (les données créées pendant le parcours seraient perdues). L'entrée d'historique est poussée sans état :
 * vue-router reconstruit alors le sien pour la nouvelle adresse (retour arrière cohérent).
 */
export async function navigateInApp(page: Page, path: string, heading: string | RegExp): Promise<void> {
    await page.evaluate((target) => {
        window.history.pushState(null, '', target);
        window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    }, path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
}
