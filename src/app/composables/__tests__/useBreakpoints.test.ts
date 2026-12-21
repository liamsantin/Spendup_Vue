import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';
import { createDisplay } from 'vuetify/lib/composables/display.js';
import { BREAKPOINT_THRESHOLDS, breakpointsFor, type BreakpointsState } from '@/app/composables/useBreakpoints';

/** Champs communs à `useDisplay` de Vuetify et à `useBreakpoints`. */
const FIELDS: (keyof BreakpointsState)[] = [
    'xs',
    'sm',
    'md',
    'lg',
    'xl',
    'xxl',
    'smAndUp',
    'mdAndUp',
    'lgAndUp',
    'xlAndUp',
    'smAndDown',
    'mdAndDown',
    'lgAndDown',
    'xlAndDown',
    'name',
    'width',
    'height',
    'mobile'
];

/** Largeurs de part et d'autre de chaque seuil, et les largeurs du banc visuel. */
const WIDTHS = [
    ...Object.values(BREAKPOINT_THRESHOLDS).flatMap((t) => [t - 1, t, t + 1]),
    320,
    599.5,
    767,
    768,
    959.5,
    1279.5,
    4000
].filter((w) => w >= 0);

function vuetifyState(width: number, height: number): Record<string, unknown> {
    const display = createDisplay(undefined, { clientWidth: width, clientHeight: height });
    return Object.fromEntries(FIELDS.map((key) => [key, (display as unknown as Record<string, { value: unknown }>)[key].value]));
}

describe('useBreakpoints : mêmes valeurs que useDisplay de Vuetify', () => {
    it.each(WIDTHS)('largeur %s px', (width) => {
        const ours = breakpointsFor(width, 700);
        expect(Object.fromEntries(FIELDS.map((key) => [key, ours[key]]))).toEqual(vuetifyState(width, 700));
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
        return import('@/app/composables/useBreakpoints');
    }

    function resize(width: number, height: number): void {
        window.innerWidth = width;
        window.innerHeight = height;
        window.dispatchEvent(new Event('resize'));
    }

    it('lit la fenêtre à la première utilisation et donne le même état à tous', async () => {
        window.innerWidth = 1280;
        window.innerHeight = 800;
        const { useBreakpoints } = await load();
        const first = useBreakpoints();
        expect(first.width.value).toBe(1280);
        expect(first.height.value).toBe(800);
        expect(first.smAndDown.value).toBe(false);
        expect(first.mdAndDown.value).toBe(false);
        expect(first.mobile.value).toBe(false);
        expect(useBreakpoints()).toBe(first);
    });

    it('change avant le rendu suivant, comme Vuetify (pas pendant l’événement resize)', async () => {
        window.innerWidth = 1280;
        window.innerHeight = 800;
        const { useBreakpoints } = await load();
        const { smAndDown, mdAndDown, width, name } = useBreakpoints();
        const scope = effectScope();
        const vuetify = scope.run(() => createDisplay())!;
        const same = () =>
            expect([width.value, smAndDown.value, mdAndDown.value, name.value]).toEqual([
                vuetify.width.value,
                vuetify.smAndDown.value,
                vuetify.mdAndDown.value,
                vuetify.name.value
            ]);

        resize(959, 640);
        expect(width.value).toBe(1280);
        same();
        await nextTick();
        expect(width.value).toBe(959);
        expect(smAndDown.value).toBe(true);
        expect(mdAndDown.value).toBe(true);
        expect(name.value).toBe('sm');
        same();

        resize(960, 640);
        same();
        await nextTick();
        expect(smAndDown.value).toBe(false);
        expect(mdAndDown.value).toBe(true);
        expect(name.value).toBe('md');
        same();
        scope.stop();
    });
});
