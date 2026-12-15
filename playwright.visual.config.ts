import { defineConfig, devices, type Project } from '@playwright/test';
import type { BenchOptions } from './visual/support/bench';

/**
 * Banc visuel de la sortie de Vuetify : l'application doit rester identique au pixel près.
 * Lancement : `npm run test:visual`. Voir docs/runbooks/visual-bench.md.
 *
 * - Chaque passage construit le build de test `--mode visual` (jamais déployé) et le sert par `vite preview`.
 * - Passages en parallèle : un `VISUAL_PORT` différent par passage (4321, 4322…) ; build, résultats et rapport
 *   vont alors dans des dossiers suffixés par le port (`dist/visual-4321`…), sans se gêner.
 * - `VISUAL_REUSE_SERVER=1` : utilise un serveur déjà lancé sur ce port, sans reconstruire.
 * - Tolérance zéro : un pixel différent fait échouer le test.
 */
const PORT = Number(process.env.VISUAL_PORT ?? 4320);
const BASE_URL = `http://localhost:${PORT}`;
const REUSE = process.env.VISUAL_REUSE_SERVER === '1';
const RUN_SUFFIX = process.env.VISUAL_PORT ? `-${PORT}` : '';
const BUILD_DIR = `dist/visual${RUN_SUFFIX}`;
/** `VISUAL_SKIP_BUILD=1` : sert le build déjà présent (aucun fichier de `src/` modifié depuis). */
const BUILD = process.env.VISUAL_SKIP_BUILD === '1' ? '' : `npx vite build --mode visual --outDir ${BUILD_DIR} --emptyOutDir && `;

const desktop = devices['Desktop Chrome'];

/**
 * Pages : 4 combinaisons (décision de l'utilisateur, 2026-12-15) : 1280 clair et sombre, 768 clair, 320 sombre.
 * Chaque largeur est couverte, le sombre en grand et en petit écran ; un tiers de captures et de durée en moins
 * qu'avec clair et sombre partout.
 */
const PAGE_PROJECTS = [
    { name: 'w1280-light', viewport: { width: 1280, height: 800 }, hasTouch: false, theme: 'light' },
    { name: 'w1280-dark', viewport: { width: 1280, height: 800 }, hasTouch: false, theme: 'dark' },
    { name: 'w768-light', viewport: { width: 768, height: 1024 }, hasTouch: true, theme: 'light' },
    { name: 'w320-dark', viewport: { width: 320, height: 640 }, hasTouch: true, theme: 'dark' }
] as const;

/**
 * Tests marqués `@breakpoints` : de part et d'autre des points de rupture utilisés
 * (grille et classes Vuetify 600 / 960 / 1280 / 1920, `smAndDown` < 960, `mdAndDown` < 1280,
 * media queries de l'application à 767 / 768). 768 et 1280 sont déjà couverts ci-dessus.
 */
const BREAKPOINT_WIDTHS = [599, 600, 767, 959, 960, 1279, 1920] as const;

/**
 * Capture groupée (2026-12-15) : pendant l'écriture des scénarios, seuls 1280 clair et 320 sombre sont actifs.
 * Les autres combinaisons (1280 sombre, 768 clair) sont générées d'un coup par l'orchestrateur, avec `VISUAL_ALL_PROJECTS=1`.
 * Agent qui écrit des scénarios : si une commande les demande, saute cette étape et note-le (ce n'est pas une panne).
 * 768 sombre et 320 clair n'existent plus (décision du 2026-12-15, ci-dessus) : ne pas les générer.
 */
const ALL_PROJECTS = process.env.VISUAL_ALL_PROJECTS === '1';
const GROUPED_CAPTURE: ReadonlySet<string> = new Set(['w1280-dark', 'w768-light']);

const pageProjects: Project<BenchOptions>[] = PAGE_PROJECTS.filter((p) => ALL_PROJECTS || !GROUPED_CAPTURE.has(p.name)).map((p) => ({
    name: `pages-${p.name}`,
    testDir: './visual/pages',
    use: { ...desktop, viewport: p.viewport, hasTouch: p.hasTouch, benchTheme: p.theme, colorScheme: p.theme }
}));

const breakpointProjects: Project<BenchOptions>[] = BREAKPOINT_WIDTHS.map((width) => ({
    name: `pages-bp${width}`,
    testDir: './visual/pages',
    grep: /@breakpoints/,
    use: { ...desktop, viewport: { width, height: 900 }, hasTouch: width < 960, benchTheme: 'light' }
}));

export default defineConfig<BenchOptions>({
    testDir: './visual',
    testMatch: ['**/*.visual.ts', '**/*.spec.ts'],
    // Vidé au début de chaque passage : un dossier par port pour les passages en parallèle.
    outputDir: `./test-results/visual${RUN_SUFFIX}`,
    snapshotPathTemplate: 'visual/__reference__/{platform}/{projectName}/{testFilePath}/{arg}{ext}',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: 0,
    workers: process.env.VISUAL_WORKERS ? Number(process.env.VISUAL_WORKERS) : undefined,
    reporter: [['list'], ['html', { open: 'never', outputFolder: `playwright-report/visual${RUN_SUFFIX}` }]],
    timeout: 180_000,
    expect: {
        timeout: 20_000,
        toHaveScreenshot: { maxDiffPixels: 0, threshold: 0, animations: 'disabled', caret: 'hide', scale: 'css' },
        toMatchSnapshot: { maxDiffPixels: 0, threshold: 0 },
        // Comparaison par défaut (« contain ») : le format généré par Playwright omet le texte déjà porté
        // par le nom accessible, incompatible avec « deep-equal ». Les ajouts restent vus par les images.
        toMatchAriaSnapshot: { pathTemplate: 'visual/__reference__/aria/{projectName}/{testFilePath}/{arg}{ext}' }
    },
    use: {
        baseURL: BASE_URL,
        locale: 'fr-CH',
        timezoneId: 'Europe/Zurich',
        colorScheme: 'light',
        trace: 'retain-on-failure',
        screenshot: 'off'
    },
    projects: [
        ...pageProjects,
        ...breakpointProjects,
        {
            name: 'components',
            testDir: './visual/components',
            use: { ...desktop, viewport: { width: 1280, height: 800 } }
        },
        {
            name: 'components-w320',
            testDir: './visual/components',
            grep: /@mobile/,
            use: { ...desktop, viewport: { width: 320, height: 640 }, hasTouch: true }
        },
        {
            name: 'behavior-w1280',
            testDir: './visual/behavior',
            use: { ...desktop, viewport: { width: 1280, height: 800 } }
        },
        {
            name: 'behavior-w320',
            testDir: './visual/behavior',
            grep: /@mobile/,
            use: { ...desktop, viewport: { width: 320, height: 640 }, hasTouch: true }
        }
    ],
    webServer: REUSE
        ? undefined
        : {
              command: `${BUILD}npx vite preview --mode visual --outDir ${BUILD_DIR} --port ${PORT} --strictPort`,
              url: BASE_URL,
              reuseExistingServer: false,
              timeout: 300_000,
              stdout: 'ignore',
              stderr: 'pipe'
          }
});
