import { defineConfig, devices } from '@playwright/test';

/**
 * Tests de bout en bout sur le build « demo » (aucune API ni base, données stables).
 * Lancement : `npm run test:e2e`. Voir docs/runbooks/e2e-tests.md.
 */
const PORT = Number(process.env.E2E_PORT ?? 4310);
const BASE_URL = `http://localhost:${PORT}`;
const isCi = !!process.env.CI;

export default defineConfig({
    testDir: './e2e',
    outputDir: './test-results/e2e',
    fullyParallel: true,
    forbidOnly: isCi,
    retries: isCi ? 1 : 0,
    workers: isCi ? 2 : undefined,
    reporter: isCi ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report' }]] : [['list']],
    timeout: 30_000,
    expect: { timeout: 10_000 },
    use: {
        baseURL: BASE_URL,
        locale: 'fr-CH',
        timezoneId: 'Europe/Zurich',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure'
    },
    projects: [
        { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
        { name: 'mobile-320', use: { ...devices['Desktop Chrome'], viewport: { width: 320, height: 640 }, hasTouch: true } }
    ],
    webServer: {
        // Build démo puis `vite preview` (en-têtes et CSP de production).
        command: `npm run build:demo && npx vite preview --mode demo --port ${PORT} --strictPort`,
        url: BASE_URL,
        // Jamais de serveur déjà lancé : il servirait un ancien build. Port occupé → erreur explicite.
        reuseExistingServer: false,
        timeout: 240_000,
        stdout: 'ignore',
        stderr: 'pipe'
    }
});
