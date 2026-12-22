/**
 * Placement des surcouches maison (sortie de Vuetify, phase 5) comparé au calcul de Vuetify sur plus d'un millier de cas :
 * côtés, alignements, décalages, bords de l'écran, contenus trop grands, sens d'écriture. jsdom ne met rien en page :
 * les boîtes sont fictives (`data-boite`), dans un écran de 1024 × 768. Disparaît avec Vuetify (phase 7).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref, shallowRef } from 'vue';
import { useLocationStrategies as useVuetifyStrategies } from 'vuetify/lib/components/VOverlay/locationStrategies.js';
import { useLocationStrategies } from '@/components/shared/overlay/placement';

type Strategies = typeof useLocationStrategies;
type Rect = readonly [x: number, y: number, width: number, height: number];

interface PlacementCase {
    target: HTMLElement | [number, number];
    size: readonly [number, number];
    rtl?: boolean;
    [prop: string]: unknown;
}

const POSITIONS: Rect[] = [
    [10, 8, 120, 40],
    [880, 8, 120, 40],
    [452, 360, 120, 40],
    [0, 700, 200, 60],
    [900, 720, 100, 40],
    [-40, 300, 60, 20]
];
const SIZES = [
    [180, 90],
    [520, 300],
    [1400, 900]
] as const;
const ORIGINS = ['auto', 'overlap', 'top start', 'bottom end', 'center center'];
const LOCATIONS = [
    ...['top', 'bottom', 'start', 'end', 'center', 'top start', 'top end', 'bottom start', 'bottom end', 'bottom center'],
    ...['start top', 'end bottom', 'left', 'right center']
];

function box([x, y, width, height]: Rect): HTMLElement {
    const el = document.createElement('div');
    el.dataset.boite = [x, y, width, height].join(',');
    document.body.append(el);
    return el;
}

beforeEach(() => {
    const px = (value: string) => parseFloat(value) || 0;
    // Le contenu suit la position et les tailles maximales qu'on lui a données, comme dans un navigateur.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
        const { style, dataset } = this as HTMLElement;
        const [x, y, width, height] = (dataset.boite ?? '0,0,1024,768').split(',').map(Number) as [number, number, number, number];
        const w = Math.min(width, px(style.maxWidth) || Infinity);
        const h = Math.min(height, px(style.maxHeight) || Infinity);
        return new DOMRect(x + (style.right ? 1024 - w - px(style.right) : px(style.left)), y + px(style.top), w, h);
    });
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) {
        return this === document.body ? null : document.body;
    });
    vi.stubGlobal(
        'visualViewport',
        Object.assign(new EventTarget(), { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0, pageLeft: 0, pageTop: 0, scale: 1 })
    );
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            unobserve() {}
            disconnect() {}
        }
    );
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

/** Styles calculés pour chaque cas, puis recalculés une fois le contenu posé (nouvelle taille de fenêtre). */
async function place(use: Strategies, cases: PlacementCase[]): Promise<string[]> {
    const scope = effectScope();
    const placed = cases.map(({ target, size, rtl = false, ...props }) => {
        const contentEl = box([0, 0, ...size]);
        const defaults = {
            locationStrategy: 'connected' as const,
            location: 'bottom',
            origin: 'auto',
            stickToTarget: false,
            viewportMargin: 12
        };
        const data = { isRtl: ref(rtl), contentEl: shallowRef(contentEl), target: shallowRef(target), isActive: ref(true) };
        return { contentEl, styles: scope.run(() => use({ ...defaults, ...props }, data))!.contentStyles };
    });
    const read = () => placed.map(({ styles }) => JSON.stringify(styles.value));
    await nextTick();
    // Contenu trop haut : deux autres calculs, sur les images suivantes.
    for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
    const first = read();
    placed.forEach(({ contentEl, styles }) => Object.assign(contentEl.style, styles.value));
    window.dispatchEvent(new Event('resize'));
    const second = read();
    scope.stop();
    placed.forEach(({ contentEl }) => contentEl.remove());
    return [...first, ...second];
}

async function expectSamePlacement(cases: PlacementCase[], distinct: number): Promise<void> {
    const raw = await place(useVuetifyStrategies as unknown as Strategies, cases);
    // Les cas donnent bien des positions différentes, sinon l'égalité ne prouverait rien.
    expect(new Set(raw).size).toBeGreaterThan(distinct);
    expect(await place(useLocationStrategies, cases)).toEqual(raw);
}

/** Un cas par position de cible et par taille de contenu. */
const everywhere = (props: Record<string, unknown>): PlacementCase[] =>
    POSITIONS.map(box).flatMap((target) => SIZES.map((size) => ({ target, size, ...props })));

describe('placement des surcouches : même résultat que Vuetify', () => {
    it.each(LOCATIONS)(
        'location="%s"',
        async (location) => {
            await expectSamePlacement(
                ORIGINS.flatMap((origin) => everywhere({ location, origin, offset: '6 3' })),
                30
            );
        },
        30_000
    );

    it.each<[string, Record<string, unknown>]>([
        ['de droite à gauche', { location: 'start top', offset: [4, 2], rtl: true }],
        ['de droite à gauche, sous la cible', { location: 'bottom end', offset: 8, rtl: true }],
        [
            'marge et tailles imposées',
            { location: 'bottom end', viewportMargin: 40, minWidth: 300, maxWidth: '400', minHeight: 60, maxHeight: 200 }
        ],
        ['largeur minimale plus grande que la cible', { location: 'bottom', minWidth: '260', offset: '4' }],
        ['collé à sa cible', { location: 'end', stickToTarget: true, offset: 10 }],
        ['sans décalage', { location: 'top end' }]
    ])('%s', async (_name, props) => {
        await expectSamePlacement(everywhere(props), 8);
    });

    it('autour d’un point de l’écran', async () => {
        const points: Array<[number, number]> = [
            [5, 5],
            [1000, 700],
            [500, 300]
        ];
        await expectSamePlacement(
            points.flatMap((target) => SIZES.map((size) => ({ target, size, location: 'bottom start' }))),
            5
        );
    });

    it('après défilement de la page bloquée', async () => {
        document.documentElement.style.setProperty('--v-body-scroll-x', '-20px');
        document.documentElement.style.setProperty('--v-body-scroll-y', '-300px');
        try {
            await expectSamePlacement(everywhere({ location: 'bottom end', offset: 4 }), 8);
        } finally {
            document.documentElement.removeAttribute('style');
        }
    });
});
