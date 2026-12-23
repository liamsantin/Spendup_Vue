import { existsSync } from 'node:fs';

import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Locator, type Page } from '@playwright/test';

/**
 * Outils communs du banc visuel (rendu et comportement de l'application). Voir docs/runbooks/visual-bench.md.
 *
 * Conditions figées pour que deux passages donnent les mêmes pixels :
 * - horloge fixe (`BENCH_NOW`) : dates de la démo, « aujourd'hui », salutation selon l'heure ;
 *   `Date.now()` avance seulement d'un 4096e de milliseconde à chaque appel (voir le fixture `page`) ;
 * - hasard déterministe (`Math.random`, `crypto.randomUUID`) ;
 * - thème et langue imposés à la démo avant son chargement ;
 * - aucun appel réseau hors du serveur du banc (API réelle → 401, services tiers coupés) ;
 * - défilements instantanés (aucun défilement doux) ;
 * - animations coupées et curseur masqué au moment de la capture (config).
 */

export type BenchTheme = 'light' | 'dark';

export interface BenchOptions {
    /** Thème des pages de la démo (projets `pages-*-light` / `pages-*-dark`). */
    benchTheme: BenchTheme;
    /**
     * Jeux de données du banc qui remplacent des réponses que la démo donne déjà (200), par exemple une liste vide :
     * routes `BenchRoute` marquées `replaces: '<nom>'` (`src/features/demo/visual-bench/routes/<zone>.ts`).
     * Par défaut aucun : la démo répond. S'active pour un groupe de tests avec `test.use({ benchData: ['<nom>'] })`.
     */
    benchData: string[];
}

/** Instant figé du banc. Ne jamais le changer : toute la référence en dépend. */
export const BENCH_NOW = '2026-12-15T10:00:00+01:00';

export const LIGHT_THEMES = ['BLUE_THEME', 'AQUA_THEME', 'PURPLE_THEME', 'GREEN_THEME', 'CYAN_THEME', 'ORANGE_THEME'] as const;
export const DARK_THEMES = [
    'DARK_BLUE_THEME',
    'DARK_AQUA_THEME',
    'DARK_PURPLE_THEME',
    'DARK_GREEN_THEME',
    'DARK_CYAN_THEME',
    'DARK_ORANGE_THEME'
] as const;
export const ALL_THEMES = [...LIGHT_THEMES, ...DARK_THEMES] as const;
export type BenchThemeName = (typeof ALL_THEMES)[number];

const STORAGE_KEY = 'spendup-visual-bench';
const RANDOM_SEED = 20261215;
/** `VITE_API_BASE_URL` du `.env` : les pages hors démo (/auth) l'appellent. */
const API_ORIGIN = 'http://localhost:5124';

export const test = base.extend<BenchOptions & { pageErrors: string[] }>({
    benchTheme: ['light', { option: true }],
    benchData: [[], { option: true }],

    page: async ({ page, benchTheme, benchData, baseURL }, use) => {
        // Enregistrée avant le script ci-dessous, l'horloge de Playwright est en place quand il s'exécute.
        await page.clock.setFixedTime(new Date(BENCH_NOW));
        await page.addInitScript(
            ({ key, themeActive, data, seed, now }) => {
                // Horloge : `new Date()` reste figé sur BENCH_NOW, mais `Date.now()` doit avancer. Vue n'exécute un
                // gestionnaire d'événement que si l'événement est postérieur à son attachement (`e._vts`, lu sur
                // `Date.now()`) : avec une horloge immobile, seul le premier gestionnaire d'un événement tournait (clic
                // sur un champ date sans effet, menu resté ouvert…). Un 4096e de ms par appel (un pas exact à cette
                // échelle) : les dates affichées, arrondies à la ms, ne bougent pas.
                let calls = 0;
                Date.now = () => now + (calls += 1) / 4096;

                // Hasard déterministe (mulberry32), repris à chaque chargement de page.
                let state = seed >>> 0;
                Math.random = () => {
                    state = (state + 0x6d2b79f5) >>> 0;
                    let t = state;
                    t = Math.imul(t ^ (t >>> 15), t | 1);
                    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
                    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
                };
                let uuid = 0;
                if (globalThis.crypto) {
                    Object.defineProperty(globalThis.crypto, 'randomUUID', {
                        configurable: true,
                        value: () => `00000000-0000-4000-8000-${String((uuid += 1)).padStart(12, '0')}`
                    });
                }

                // Défilements instantanés : l'application défile en douceur à plusieurs endroits (onglets qui débordent,
                // routeur, scrollIntoView des listes, CSS `scroll-behavior: smooth`) ; une capture pendant le
                // mouvement varierait d'un passage à l'autre. L'état final reste celui de l'application.
                const instant = (args: unknown[]): unknown[] => {
                    const [options] = args;
                    if (args.length === 1 && options && typeof options === 'object' && (options as ScrollOptions).behavior === 'smooth') {
                        return [{ ...(options as ScrollOptions), behavior: 'instant' }];
                    }
                    return args;
                };
                const targets: Array<[object, string[]]> = [
                    [Element.prototype, ['scroll', 'scrollTo', 'scrollBy', 'scrollIntoView']],
                    [window, ['scroll', 'scrollTo', 'scrollBy']]
                ];
                for (const [target, names] of targets) {
                    for (const name of names) {
                        const original = (target as Record<string, unknown>)[name];
                        if (typeof original !== 'function') continue;
                        Object.defineProperty(target, name, {
                            configurable: true,
                            writable: true,
                            value(this: unknown, ...args: unknown[]) {
                                return (original as (...a: unknown[]) => unknown).apply(this, instant(args));
                            }
                        });
                    }
                }
                // Feuille construite (hors CSP) : neutralise `scroll-behavior: smooth`, y compris pour `el.scrollTop = …`.
                const sheet = new CSSStyleSheet();
                sheet.replaceSync('* { scroll-behavior: auto !important; }');
                document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

                try {
                    localStorage.setItem(key, JSON.stringify({ settings: { themeActive }, data }));
                } catch {
                    // stockage indisponible : la démo garde ses réglages par défaut
                }
            },
            { key: STORAGE_KEY, themeActive: benchTheme, data: benchData, seed: RANDOM_SEED, now: new Date(BENCH_NOW).getTime() }
        );
        const origin = baseURL ?? '';
        await page.route(
            (url) => !url.href.startsWith(origin),
            (route) => {
                if (route.request().url().startsWith(API_ORIGIN)) {
                    return route.fulfill({
                        status: 401,
                        contentType: 'application/json',
                        body: JSON.stringify({ message: 'Banc visuel : aucune API.' })
                    });
                }
                return route.abort();
            }
        );
        // Voile d'une modale qui se ferme : pendant son fondu, il intercepte encore le clic suivant. Playwright recommence
        // alors en faisant défiler la page, un nombre de fois variable (captures décalées, 2026-12-22).
        // Chaque action attend donc la fin du fondu.
        await page.addLocatorHandler(page.locator('.app-overlay__scrim.fade-transition-leave-active').first(), async () => {});
        await use(page);
    },

    /** Erreurs de la page : une exception non rattrapée fait échouer le test ; les erreurs console sont jointes au rapport. */
    pageErrors: [
        async ({ page }, use, testInfo) => {
            const uncaught: string[] = [];
            const consoleErrors: string[] = [];
            page.on('pageerror', (error) => uncaught.push(error.message));
            page.on('console', (message) => {
                if (message.type() === 'error' && !/frame-ancestors/.test(message.text())) consoleErrors.push(message.text());
            });
            await use(uncaught);
            if (consoleErrors.length) {
                await testInfo.attach('erreurs-console', { body: consoleErrors.join('\n'), contentType: 'text/plain' });
            }
            expect(uncaught, 'exception non rattrapée dans la page').toEqual([]);
        },
        { auto: true }
    ]
});

export { expect };

/** Nom de capture : kebab-case, `--` entre les parties (`comptes--menu-actions`). */
const NAME = /^[a-z0-9]+(?:-{1,2}[a-z0-9]+)*$/;

function checkName(name: string): void {
    if (!NAME.test(name)) throw new Error(`Nom de capture invalide « ${name} » : kebab-case, parties séparées par --.`);
}

/** Délai maximal d'attente du repos dans `settle` (au-delà : échec explicite, jamais une capture au hasard). */
const SETTLE_TIMEOUT_MS = 20_000;

/**
 * Attend une page posée, avant chaque capture :
 * - chargements finis (premier chargement), images visibles chargées et décodées (avatars apparus ensuite : onglet,
 *   recherche ; `networkidle` n'est atteint qu'une fois), polices prêtes ;
 * - repos : positions de défilement inchangées sur deux images (défilements animés en JavaScript), rail de
 *   perfect-scrollbar rangé (`.ps--scrolling-x|y`, environ 1 s après un défilement, sur une minuterie), effet d'onde
 *   fini (`.kit-ripple__animation`, après un clic) ;
 * - animations et transitions finies, puis deux images rendues.
 */
export async function settle(page: Page): Promise<void> {
    await page.waitForLoadState('networkidle');
    await page.evaluate(async (timeout) => {
        if (Date.now() === Date.now()) throw new Error('Horloge du banc inactive : Date.now() doit avancer à chaque appel (fixture page).');
        const started = performance.now();
        const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const inViewport = (el: Element) => {
            const rect = el.getBoundingClientRect();
            return rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth;
        };

        const images = Array.from(document.images).filter(
            (image) => (image.currentSrc || image.src) && (image.loading !== 'lazy' || inViewport(image))
        );
        let imagesTimer = 0;
        await Promise.race([
            Promise.all(images.map((image) => image.decode().catch(() => undefined))),
            new Promise((_, reject) => {
                imagesTimer = window.setTimeout(() => {
                    const pending = images.filter((image) => !image.complete).map((image) => image.currentSrc || image.src);
                    reject(new Error(`Images jamais chargées (${timeout} ms) : ${pending.join(', ')}`));
                }, timeout);
            })
        ]);
        window.clearTimeout(imagesTimer);
        await document.fonts.ready;

        const scrollSignature = () => {
            const parts: number[] = [];
            const all = document.querySelectorAll('*');
            for (let index = 0; index < all.length; index += 1) {
                const el = all[index];
                if (el.scrollTop || el.scrollLeft) parts.push(index, el.scrollTop, el.scrollLeft);
            }
            return parts.join(',');
        };
        let previous: string | null = null;
        for (;;) {
            const busy = [
                document.querySelector('.ps--scrolling-x, .ps--scrolling-y') ? 'rail perfect-scrollbar visible' : '',
                document.querySelector('.kit-ripple__animation') ? "effet d'onde en cours" : ''
            ].filter(Boolean);
            const current = scrollSignature();
            if (!busy.length && current === previous) break;
            if (performance.now() - started > timeout) {
                throw new Error(`Page jamais au repos (${timeout} ms) : ${busy.join(', ') || 'défilement en cours'}.`);
            }
            previous = current;
            await frame();
            await frame();
        }

        const finite = document.getAnimations().filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity);
        await Promise.all(finite.map((animation) => animation.finished.catch(() => undefined)));
        await frame();
        await frame();
    }, SETTLE_TIMEOUT_MS);
}

/**
 * Un menu est replacé après le chargement de son contenu, parfois jamais : au banc, `requestAnimationFrame` suit
 * l'horloge simulée de Playwright et non les images réelles (même blocage avec le menu de Vuetify, 2026-12-22). Deux
 * événements resize lui font recalculer sa largeur, puis sa place.
 */
export async function menuAtRest(page: Page): Promise<void> {
    for (let i = 0; i < 2; i += 1) {
        await page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await settle(page);
    }
}

/**
 * Amène un élément en haut à gauche de la zone qui défile. Pour les références prises juste après la fermeture d'une modale :
 * Playwright, gêné par le voile encore visible, y avait fait défiler la page avant de cliquer (voir `page` plus haut).
 */
export async function scrollToStart(locator: Locator): Promise<void> {
    await locator.evaluate((el) => el.scrollIntoView({ block: 'start', inline: 'start', behavior: 'instant' }));
}

/**
 * Attend qu'un élément reste immobile (même boîte sur 4 images de suite, animations en cours finies), avant un clic.
 * `settle` n'attend que les animations déjà commencées : une modale dont l'entrée démarre une image plus tard bouge
 * encore au clic. Playwright juge alors la cible instable et réessaie en la faisant défiler à chaque essai (bord bas,
 * centre, puis haut de son conteneur) : à 320 px, jusqu'à 125 px de défilement selon la charge (sonde du 2026-12-21).
 */
export async function untilStill(locator: Locator): Promise<void> {
    await locator.evaluate(async (el, timeout) => {
        const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const started = performance.now();
        let previous = '';
        let still = 0;
        while (still < 4) {
            const running = document
                .getAnimations()
                .filter((animation) => animation.playState === 'running' && animation.effect?.getComputedTiming().endTime !== Infinity);
            await Promise.all(running.map((animation) => animation.finished.catch(() => undefined)));
            await frame();
            const box = el.getBoundingClientRect();
            const current = `${box.x},${box.y},${box.width},${box.height}`;
            still = current === previous ? still + 1 : 0;
            previous = current;
            if (performance.now() - started > timeout) throw new Error(`Élément jamais immobile (${timeout} ms).`);
        }
    }, SETTLE_TIMEOUT_MS);
}

export interface SnapOptions {
    /** Éléments recouverts d'un aplat (à éviter : seulement pour un contenu réellement instable). */
    mask?: Locator[];
    /** Instantané ARIA (et relevé axe pour une page) en plus de l'image (défaut : oui). */
    aria?: boolean;
    /**
     * Pixels différents tolérés (défaut : 0). Seulement pour un bruit de dessin de Chrome établi par passages répétés
     * (mise en page identique au millième de pixel, image variable), jamais pour un contenu instable. Valeur mesurée,
     * justifiée en commentaire à l'appel et limitée au projet où l'écart a été mesuré.
     */
    maxDiffPixels?: number;
}

function screenshotOptions(options: SnapOptions): { mask?: Locator[]; maxDiffPixels?: number } {
    return options.maxDiffPixels ? { mask: options.mask, maxDiffPixels: options.maxDiffPixels } : { mask: options.mask };
}

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Projets où axe tourne : clair et sombre (contrastes), large et étroit (mise en page). */
const AXE_PROJECTS = new Set(['pages-w1280-light', 'pages-w1280-dark', 'pages-w320-dark', 'components', 'components-w320']);

/**
 * Violations axe (règle, gravité, nombre d'éléments) comparées à la référence : aucune nouvelle violation.
 * Les sélecteurs ne sont pas relevés (les classes seront renommées en phase 8).
 */
export async function expectAxe(page: Page, name: string, include?: string): Promise<void> {
    checkName(name);
    if (!AXE_PROJECTS.has(base.info().project.name)) return;
    let builder = new AxeBuilder({ page }).withTags(AXE_TAGS);
    if (include) builder = builder.include(include);
    const { violations } = await builder.analyze();
    const summary = violations
        .map((violation) => ({ id: violation.id, impact: violation.impact ?? null, nodes: violation.nodes.length }))
        .sort((a, b) => a.id.localeCompare(b.id));
    expect.soft(`${JSON.stringify(summary, null, 1)}\n`, `axe ${name}`).toMatchSnapshot(`${name}.axe.json`);
}

/**
 * Délai d'un instantané ARIA. Pour écrire une référence (`--update-snapshots=all`, ou référence absente en `missing`),
 * Playwright 1.66 compare la page à un modèle impossible jusqu'à expiration du délai d'expect (20 s) : 20 s perdues par
 * instantané. Le premier relevé n'est pas borné par ce délai (il va toujours à son terme) et la page est déjà au repos
 * (settle) : 1 s suffit. Une comparaison à une référence existante garde le délai normal.
 */
const ARIA_BASELINE_TIMEOUT_MS = 1_000;

function ariaOptions(name: string): { name: string; timeout?: number } {
    const file = `${name}.aria.yml`;
    const info = base.info();
    const mode = info.config.updateSnapshots;
    const writes = mode === 'all' || ((mode === 'missing' || mode === 'default') && !existsSync(info.snapshotPath(file, { kind: 'aria' })));
    return writes ? { name: file, timeout: ARIA_BASELINE_TIMEOUT_MS } : { name: file };
}

/**
 * Instantané ARIA de `locator`, sauf si son arbre accessible est vide (scène purement décorative) : Playwright écrirait
 * alors un fichier `.aria.yml` de 0 octet, qu'il tient ensuite pour absent à chaque rejeu (« A snapshot doesn't
 * exist… writing actual »). La capture et axe restent faits par l'appelant.
 */
async function expectAria(locator: Locator, name: string): Promise<void> {
    if ((await locator.ariaSnapshot()).trim() === '') return;
    await expect.soft(locator, `ARIA ${name}`).toMatchAriaSnapshot(ariaOptions(name));
}

/** Capture de l'écran visible + instantané ARIA de la page. Échec « soft » : les autres captures du test continuent. */
export async function snap(page: Page, name: string, options: SnapOptions = {}): Promise<void> {
    checkName(name);
    await settle(page);
    await expect.soft(page, `capture ${name}`).toHaveScreenshot(`${name}.png`, screenshotOptions(options));
    if (options.aria !== false) {
        await expectAria(page.locator('body'), name);
        await expectAxe(page, name);
    }
}

/** Capture d'un élément + son instantané ARIA. */
export async function snapElement(locator: Locator, name: string, options: SnapOptions = {}): Promise<void> {
    checkName(name);
    await settle(locator.page());
    await expect.soft(locator, `capture ${name}`).toHaveScreenshot(`${name}.png`, screenshotOptions(options));
    if (options.aria !== false) {
        await expectAria(locator, name);
    }
}

/**
 * Capture une page entière par écrans successifs : premier écran `<name>`, puis `<name>--defile-1`, `-2`…
 * Défile `container`, ou sinon le conteneur qui défile ayant la plus grande surface visible dans la fenêtre (ou la page) :
 * surface visible et non totale, car sous 960 px le rail de navigation fermé (hors écran) défile aussi.
 * La souris est d'abord ramenée en (0, 0) : aucun survol ne dépend du dernier clic ni de ce qui passe sous elle.
 * Le nombre d'écrans fait partie de la référence : une page plus longue ou plus courte échoue.
 */
export async function snapScrolled(page: Page, name: string, options: SnapOptions & { container?: Locator } = {}): Promise<void> {
    checkName(name);
    await page.mouse.move(0, 0);
    await settle(page);
    // Repère le conteneur par un attribut (sans effet sur le rendu ni sur l'arbre ARIA).
    if (options.container) {
        await options.container.evaluate((el) => el.setAttribute('data-bench-scroller', ''));
    } else {
        await page.evaluate(() => {
            const visibleArea = (el: Element): number => {
                if (el === document.scrollingElement) return window.innerWidth * window.innerHeight;
                if (getComputedStyle(el).visibility === 'hidden') return 0;
                const rect = el.getBoundingClientRect();
                const width = Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0);
                const height = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
                return width > 0 && height > 0 ? width * height : 0;
            };
            const candidates = [document.scrollingElement, ...Array.from(document.querySelectorAll('*'))].filter((el): el is Element => {
                if (!el) return false;
                if (el.scrollHeight <= el.clientHeight + 1 || el.clientHeight < 100) return false;
                if (visibleArea(el) === 0) return false;
                if (el === document.scrollingElement) return true;
                // perfect-scrollbar (`.ps`) fait défiler un conteneur en overflow: hidden.
                if (el.classList.contains('ps')) return true;
                const overflow = getComputedStyle(el).overflowY;
                return overflow === 'auto' || overflow === 'scroll';
            });
            candidates.sort((a, b) => visibleArea(b) - visibleArea(a));
            (candidates[0] ?? document.scrollingElement ?? document.documentElement).setAttribute('data-bench-scroller', '');
        });
    }
    const scroller = page.locator('[data-bench-scroller]').first();
    let screens = 0;
    try {
        let previous = -1;
        for (let index = 0; index < 40; index += 1) {
            const top = await scroller.evaluate((el, step) => {
                el.scrollTop = step * el.clientHeight;
                return el.scrollTop;
            }, index);
            if (top === previous) break;
            previous = top;
            screens += 1;
            await snap(page, index === 0 ? name : `${name}--defile-${index}`, { ...options, aria: index === 0 && options.aria !== false });
            const done = await scroller.evaluate((el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1);
            if (done) break;
        }
    } finally {
        await scroller.evaluate((el) => {
            el.scrollTop = 0;
            el.removeAttribute('data-bench-scroller');
        });
    }
    expect.soft(screens, `écrans de ${name}`).toBeGreaterThan(0);
}

/**
 * Ouvre une page de la démo (`/demo<path>`) et attend un repère visible avant de la poser :
 * - texte ou expression : le titre de niveau 1 de ce nom ; rien : le premier titre de niveau 1 ;
 * - `Locator` : cet élément, pour une page dont le titre est masqué à certaines largeurs (calendrier dès 768 px,
 *   fil d'échanges jusqu'à 899 px). Ex. `openDemo(page, '/calendrier', page.getByRole('navigation', { name: 'Vue du calendrier' }))`.
 */
export async function openDemo(page: Page, path: string, ready?: string | RegExp | Locator): Promise<void> {
    await page.goto(`/demo${path === '/' ? '' : path}`);
    const marker =
        ready === undefined || typeof ready === 'string' || ready instanceof RegExp
            ? page.getByRole('heading', { level: 1, ...(ready !== undefined ? { name: ready } : {}) })
            : ready;
    await expect(marker.first()).toBeVisible();
    await settle(page);
}

/** Ouvre une section du banc des composants (`/banc-visuel/<section>`), dans un thème et une langue. */
export async function openBench(
    page: Page,
    section: string,
    options: { theme?: BenchThemeName; lang?: 'fr' | 'en' | 'de-CH' | 'it-CH' } = {}
): Promise<void> {
    const theme = options.theme ?? 'BLUE_THEME';
    const lang = options.lang ?? 'fr';
    await page.goto(`/banc-visuel/${section}?theme=${theme}&lang=${lang}`);
    await expect(page.getByRole('heading', { level: 1, name: `Banc visuel — ${section}` })).toBeVisible();
    await settle(page);
}

/**
 * Défilement comme dans l'application : la section du banc défile dans `<main>`, jamais le document (AppShell : 100dvh,
 * overflow hidden). AppMenu place ses surcouches par rapport au document : sur un document défilé (le banc), un menu ouvert
 * plus bas que le premier écran serait placé hors de vue, AppSelect (≥ 960 px) ramènerait la page en haut avant de placer
 * sa liste, et le panneau du bas d'AppDropdownFilter resterait en bas du premier écran du document.
 * - `space: 'after'` : un écran vide après la section (les derniers cas peuvent venir en haut de l'écran) ;
 * - `space: 'before'` : un écran vide avant la section (n'importe quel cas peut venir en bas de l'écran : menus ouverts
 *   au-dessus de leur activateur). S'ajoute à un appel précédent : la règle de `<main>` est simplement répétée.
 * Attend ensuite que le document ne défile plus.
 */
export async function scrollLikeApp(page: Page, options: { space?: 'before' | 'after' } = {}): Promise<void> {
    const space = options.space ? ` .visual-bench__main::${options.space} { content: ""; display: block; height: 100vh; }` : '';
    await page.addStyleTag({ content: `.visual-bench__main { box-sizing: border-box; height: 100vh; overflow-y: auto; }${space}` });
    await expect
        .poll(() => page.evaluate(() => (document.scrollingElement?.scrollHeight ?? 0) <= window.innerHeight), {
            message: 'le document ne défile plus'
        })
        .toBe(true);
}

/** Scène d'un cas du banc des composants. */
export function benchStage(page: Page, id: string): Locator {
    return page.locator(`[data-bench="${id}"] .bench-case__stage`);
}

/** Valeur ou journal d'événements affiché sous un cas (`value` de `BenchCase`). */
export function benchOutput(page: Page, id: string): Locator {
    return page.locator(`[data-bench="${id}"] [data-bench-output]`);
}

/** Identifiants des cas de la section ouverte, dans l'ordre de la page. */
export async function benchCaseIds(page: Page): Promise<string[]> {
    return page.locator('[data-bench]').evaluateAll((els) => els.map((el) => el.getAttribute('data-bench') ?? ''));
}

/** Capture de la page entière (le banc des composants défile sur le document). */
export async function snapFullPage(page: Page, name: string): Promise<void> {
    checkName(name);
    await settle(page);
    await expect.soft(page, `capture ${name}`).toHaveScreenshot(`${name}.png`, { fullPage: true });
}

/**
 * Balayage standard d'une section du banc (au repos, sans interaction) :
 * - chaque cas en BLUE_THEME et DARK_BLUE_THEME : image + ARIA de la scène, styles calculés (BLUE_THEME) ;
 * - la section entière dans les 12 thèmes, puis en allemand (de-CH, BLUE_THEME).
 * Les états (survol, focus, ouvert, erreur…) se capturent en plus, dans des tests dédiés.
 */
export async function sweepSection(page: Page, section: string): Promise<void> {
    for (const theme of ['BLUE_THEME', 'DARK_BLUE_THEME'] as const) {
        await openBench(page, section, { theme });
        await expectAxe(page, theme === 'BLUE_THEME' ? 'section' : 'section--sombre');
        const ids = await benchCaseIds(page);
        expect(ids.length, `cas de ${section}`).toBeGreaterThan(0);
        for (const id of ids) {
            const stage = benchStage(page, id);
            await snapElement(stage, theme === 'BLUE_THEME' ? id : `${id}--sombre`);
            if (theme === 'BLUE_THEME') await expectStyles(stage, id);
        }
    }
    for (const theme of ALL_THEMES) {
        await openBench(page, section, { theme });
        await snapFullPage(page, `section--${theme.toLowerCase().replace(/_/g, '-')}`);
    }
    await openBench(page, section, { lang: 'de-CH' });
    await snapFullPage(page, 'section--de-ch');
}

/** Propriétés relevées par `expectStyles` (styles calculés). */
export const STYLE_PROPS = [
    'display',
    'position',
    'box-sizing',
    'width',
    'height',
    'min-width',
    'min-height',
    'max-width',
    'max-height',
    'margin-top',
    'margin-right',
    'margin-bottom',
    'margin-left',
    'padding-top',
    'padding-right',
    'padding-bottom',
    'padding-left',
    'border-top',
    'border-right',
    'border-bottom',
    'border-left',
    'border-radius',
    'outline',
    'outline-offset',
    'box-shadow',
    'background-color',
    'background-image',
    'color',
    'opacity',
    'font-family',
    'font-size',
    'font-weight',
    'font-style',
    'line-height',
    'letter-spacing',
    'text-transform',
    'text-decoration-line',
    'text-align',
    'white-space',
    'gap',
    'flex-direction',
    'align-items',
    'justify-content',
    'overflow-x',
    'overflow-y',
    'z-index',
    'transform',
    'transition',
    'animation-name',
    'animation-duration',
    'cursor',
    'visibility',
    'fill',
    'stroke'
] as const;

/**
 * Styles calculés d'un élément et de ses descendants (et `::before` / `::after`), comparés à la référence JSON.
 * Les classes ne sont pas relevées (elles seront renommées en phase 8) ; la balise et la position, si.
 * Animations infinies suspendues pendant le relevé (valeurs de base, hors effet d'animation), puis rendues dans leur
 * état : `toHaveScreenshot` relance (`play()`) toutes les animations infinies, même celles que le CSS met en pause
 * (traits de la barre de chargement cachée de chaque `KitField`), et leur effet dépendrait de l'instant du relevé.
 */
export async function expectStyles(locator: Locator, name: string): Promise<void> {
    checkName(name);
    await settle(locator.page());
    const data = await locator.evaluate(
        (root, props) => {
            const infinite = root
                .getAnimations({ subtree: true })
                .filter((animation) => animation.effect?.getComputedTiming().endTime === Infinity)
                .map((animation) => ({ animation, state: animation.playState, time: animation.currentTime }));
            infinite.forEach(({ animation }) => animation.cancel());
            const rows: Array<{ path: string; tag: string; pseudo?: string; styles: Record<string, string> }> = [];
            const read = (style: CSSStyleDeclaration) => Object.fromEntries(props.map((prop) => [prop, style.getPropertyValue(prop)]));
            const walk = (el: Element, path: string, depth: number) => {
                rows.push({ path, tag: el.tagName.toLowerCase(), styles: read(getComputedStyle(el)) });
                for (const pseudo of ['::before', '::after']) {
                    const style = getComputedStyle(el, pseudo);
                    if (style.content && style.content !== 'none' && style.content !== 'normal') {
                        rows.push({ path, tag: el.tagName.toLowerCase(), pseudo, styles: { content: style.content, ...read(style) } });
                    }
                }
                if (depth < 10) Array.from(el.children).forEach((child, i) => walk(child, `${path}/${i}`, depth + 1));
            };
            try {
                walk(root, '0', 0);
            } finally {
                for (const { animation, state, time } of infinite) {
                    if (state === 'idle') continue;
                    if (state === 'paused') animation.pause();
                    else animation.play();
                    animation.currentTime = time;
                }
            }
            return rows;
        },
        STYLE_PROPS as unknown as string[]
    );
    // Animation déclarée dans un style `scoped` : Vue suffixe son nom par l'identifiant du fichier, qui change dès que le
    // fichier change (constaté en phase 3 sur `AppAlert`). Ce suffixe n'a pas d'effet visible : il n'est pas relevé.
    for (const row of data) {
        const animation = row.styles['animation-name'];
        if (animation) row.styles['animation-name'] = animation.replace(/-[0-9a-f]{8}(?=,|$)/g, '');
    }
    expect.soft(`${JSON.stringify(data, null, 1)}\n`, `styles ${name}`).toMatchSnapshot(`${name}.styles.json`);
}

export type ForcedState = 'hover' | 'focus' | 'focus-visible' | 'focus-within' | 'active';

/**
 * Force un état CSS (survol, focus clavier, appui) sur un élément via le protocole de Chromium,
 * sans bouger la souris ni le focus. Renvoie la fonction qui rend l'état normal.
 */
export async function forceState(locator: Locator, states: ForcedState[]): Promise<() => Promise<void>> {
    const page = locator.page();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const marker = `bench-force-${states.join('-')}`;
    await locator.evaluate((el, value) => el.setAttribute('data-bench-force', value), marker);
    const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-bench-force="${marker}"]` });
    await locator.evaluate((el) => el.removeAttribute('data-bench-force'));
    await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: states });
    return async () => {
        await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
        await cdp.detach();
    };
}
