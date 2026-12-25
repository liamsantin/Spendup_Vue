/**
 * Placement des surcouches : côtés, alignements, décalages, bords de l'écran, contenus trop grands, sens d'écriture.
 * jsdom ne met rien en page : les boîtes sont fictives (`data-boite`), dans un écran de 1024 × 768.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref, shallowRef } from 'vue';
import { useLocationStrategies } from '@/components/shared/overlay/placement';

type Rect = readonly [x: number, y: number, width: number, height: number];
type Size = readonly [width: number, height: number];

interface PlacementCase {
    target: HTMLElement | [number, number];
    size: Size;
    rtl?: boolean;
    [prop: string]: unknown;
}

/** Cibles dans chaque coin, au milieu, et à demi sortie de l'écran. */
const POSITIONS: Rect[] = [
    [10, 8, 120, 40],
    [880, 8, 120, 40],
    [452, 360, 120, 40],
    [0, 700, 200, 60],
    [900, 720, 100, 40],
    [-40, 300, 60, 20]
];
const SMALL: Size = [180, 90];
const SIZES: Size[] = [SMALL, [520, 300], [1400, 900]];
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

/** Une ligne par cas : cible, contenu, puis styles posés, et leur recalcul au redimensionnement de la fenêtre s'il change. */
async function expectPlacement(cases: PlacementCase[]): Promise<void> {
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
        const { contentStyles } = scope.run(() => useLocationStrategies({ ...defaults, ...props }, data))!;
        return { name: `${target instanceof HTMLElement ? target.dataset.boite : target} ← ${size.join('×')}`, contentEl, contentStyles };
    });
    const read = () =>
        placed.map(({ contentStyles }) =>
            Object.entries(contentStyles.value)
                .filter(([, value]) => value !== undefined && value !== '')
                .map(([name, value]) => `${name.replace('--app-overlay-anchor-origin', 'ancre')}: ${value}`)
                .join('; ')
        );
    await nextTick();
    // Contenu trop haut : deux autres calculs, sur les images suivantes.
    for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
    const first = read();
    placed.forEach(({ contentEl, contentStyles }) => Object.assign(contentEl.style, contentStyles.value));
    window.dispatchEvent(new Event('resize'));
    const second = read();
    scope.stop();
    const rows = placed.map(({ name }, i) => `${name} | ${first[i]}${second[i] === first[i] ? '' : ` | ${second[i]}`}`);
    expect(rows.join('\n')).toMatchSnapshot();
}

/** Un cas par position de cible, pour chaque taille de contenu. */
const everywhere = (props: Record<string, unknown>, sizes: Size[] = [SMALL]): PlacementCase[] =>
    POSITIONS.map(box).flatMap((target) => sizes.map((size) => ({ target, size, ...props })));

describe('placement des surcouches', () => {
    it.each(LOCATIONS)('location="%s"', async (location) => {
        await expectPlacement(everywhere({ location, offset: '6 3' }));
    });

    it.each(['overlap', 'top start', 'bottom end', 'center center'])('origin="%s"', async (origin) => {
        await expectPlacement(everywhere({ location: 'bottom', origin, offset: '6 3' }));
    });

    it.each<[string, Record<string, unknown>]>([
        ['grands contenus', { location: 'bottom start' }],
        ['de droite à gauche', { location: 'start top', offset: [4, 2], rtl: true }],
        [
            'marge et tailles imposées',
            { location: 'bottom end', viewportMargin: 40, minWidth: 300, maxWidth: '400', minHeight: 60, maxHeight: 200 }
        ],
        ['largeur minimale plus grande que la cible', { location: 'bottom', minWidth: '260', offset: '4' }],
        ['collé à sa cible', { location: 'end', stickToTarget: true, offset: 10 }]
    ])('%s', async (_name, props) => {
        await expectPlacement(everywhere(props, SIZES));
    });

    it('autour d’un point de l’écran', async () => {
        const points: Array<[number, number]> = [
            [5, 5],
            [1000, 700],
            [500, 300]
        ];
        await expectPlacement(points.flatMap((target) => SIZES.map((size) => ({ target, size, location: 'bottom start' }))));
    });

    it('après défilement de la page bloquée', async () => {
        document.documentElement.style.setProperty('--app-body-scroll-x', '-20px');
        document.documentElement.style.setProperty('--app-body-scroll-y', '-300px');
        try {
            await expectPlacement(everywhere({ location: 'bottom end', offset: 4 }));
        } finally {
            document.documentElement.removeAttribute('style');
        }
    });

    it('replace un menu dont les options arrivent pendant le calcul', async () => {
        const observers: Array<(entries: Array<{ target: Element }>) => void> = [];
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(callback: (entries: Array<{ target: Element }>) => void) {
                    observers.push(callback);
                }
                observe() {}
                unobserve() {}
                disconnect() {}
            }
        );
        const contentEl = box([0, 0, 180, 40]);
        const scope = effectScope();
        const { contentStyles } = scope.run(() =>
            useLocationStrategies(
                { locationStrategy: 'connected', location: 'bottom', origin: 'auto', stickToTarget: false, viewportMargin: 12 },
                {
                    isRtl: ref(false),
                    contentEl: shallowRef(contentEl),
                    target: shallowRef(box([452, 600, 120, 40])),
                    isActive: ref(true)
                }
            )
        )!;
        await nextTick();
        expect(contentStyles.value).toMatchObject({ '--app-overlay-anchor-origin': 'bottom left', top: '640px' });

        // La liste grandit avant l'image suivante : le navigateur ne le signale qu'une fois.
        contentEl.dataset.boite = '0,0,180,400';
        observers.forEach((notify) => notify([{ target: contentEl }]));
        for (let i = 0; i < 2; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
        expect(contentStyles.value).toMatchObject({ '--app-overlay-anchor-origin': 'top left', top: '200px' });
        scope.stop();
    });
});
