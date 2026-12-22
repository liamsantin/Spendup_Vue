import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { BREAKPOINT_THRESHOLDS, breakpointsFor, type BreakpointName } from '@/app/composables/useBreakpoints';

const NAMES = Object.keys(BREAKPOINT_THRESHOLDS) as BreakpointName[];
const STEPS = ['sm', 'md', 'lg', 'xl'] as const;

/** Largeurs de part et d'autre de chaque seuil, avec le palier attendu. */
const WIDTHS: [number, BreakpointName][] = [
    [0, 'xs'],
    [320, 'xs'],
    [599.5, 'xs'],
    [600, 'sm'],
    [768, 'sm'],
    [959.5, 'sm'],
    [960, 'md'],
    [1279.5, 'md'],
    [1280, 'lg'],
    [1919, 'lg'],
    [1920, 'xl'],
    [2559, 'xl'],
    [2560, 'xxl'],
    [4000, 'xxl']
];

describe('useBreakpoints : paliers', () => {
    it.each(WIDTHS)('largeur %s px : %s', (width, name) => {
        const state = breakpointsFor(width, 700);
        const rank = NAMES.indexOf(name);
        expect(state).toMatchObject({ name, width, height: 700, mobile: rank < NAMES.indexOf('lg') });
        expect(NAMES.filter((step) => state[step])).toEqual([name]);
        expect(STEPS.filter((step) => state[`${step}AndUp`])).toEqual(STEPS.filter((step) => NAMES.indexOf(step) <= rank));
        expect(STEPS.filter((step) => state[`${step}AndDown`])).toEqual(STEPS.filter((step) => NAMES.indexOf(step) >= rank));
    });
});

describe('useBreakpoints : état commun suivi au redimensionnement', () => {
    const initialWidth = window.innerWidth;
    const initialHeight = window.innerHeight;

    afterEach(() => {
        window.innerWidth = initialWidth;
        window.innerHeight = initialHeight;
    });

    async function load() {
        vi.resetModules();
        window.innerWidth = 1280;
        window.innerHeight = 800;
        return import('@/app/composables/useBreakpoints');
    }

    function resize(width: number, height: number): void {
        window.innerWidth = width;
        window.innerHeight = height;
        window.dispatchEvent(new Event('resize'));
    }

    it('lit la fenêtre à la première utilisation et donne le même état à tous', async () => {
        const { useBreakpoints } = await load();
        const first = useBreakpoints();
        expect(first.width.value).toBe(1280);
        expect(first.height.value).toBe(800);
        expect(first.smAndDown.value).toBe(false);
        expect(first.mdAndDown.value).toBe(false);
        expect(first.mobile.value).toBe(false);
        expect(useBreakpoints()).toBe(first);
    });

    it('change avant le rendu suivant, pas pendant l’événement resize', async () => {
        const { useBreakpoints } = await load();
        const { smAndDown, mdAndDown, width, name } = useBreakpoints();

        resize(959, 640);
        expect(width.value).toBe(1280);
        await nextTick();
        expect(width.value).toBe(959);
        expect(smAndDown.value).toBe(true);
        expect(mdAndDown.value).toBe(true);
        expect(name.value).toBe('sm');

        resize(960, 640);
        await nextTick();
        expect(smAndDown.value).toBe(false);
        expect(mdAndDown.value).toBe(true);
        expect(name.value).toBe('md');
    });
});
