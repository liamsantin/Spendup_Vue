import { computed, nextTick, onScopeDispose, ref, watch, type PropType, type Ref } from 'vue';
import { Box, getElementBox, getOverflow, getTargetBox, nullifyTransforms, type Point } from '@/components/shared/kit/animation';
import { deepEqual } from '@/components/shared/kit/deepEqual';
import { clamp, useToggleScope } from '@/components/shared/kit/observers';
import { getScrollParents } from '@/components/shared/kit/scrollParent';
import { convertToUnit, parseAnchor } from '@/components/shared/kit/styling';
import type { OverlayTarget } from './activator';

/**
 * Placement des surcouches : reprise de `locationStrategies`, `util/anchor` et `util/point`
 * de Vuetify 3.12.8 (licence MIT), même algorithme pour se poser au même pixel.
 * - `static` (dialogues) : placé par le CSS.
 * - `connected` (menus, infobulles) : contre l'élément qui ouvre (`location`, `origin`, `offset`), retourné puis décalé
 *   s'il dépasse de l'écran, et réduit à la place disponible.
 */
export type LocationStrategy = 'static' | 'connected';

export const locationStrategyProps = {
    locationStrategy: {
        type: String as PropType<LocationStrategy>,
        default: 'static',
        validator: (val: unknown) => val === 'static' || val === 'connected'
    },
    location: { type: String, default: 'bottom' },
    origin: { type: String, default: 'auto' },
    offset: [Number, String, Array] as PropType<number | string | number[]>,
    stickToTarget: Boolean,
    viewportMargin: { type: [Number, String], default: 12 }
};

type DimensionKey = 'minWidth' | 'minHeight' | 'maxWidth' | 'maxHeight';

interface LocationProps extends Partial<Record<DimensionKey, number | string>> {
    locationStrategy: LocationStrategy;
    location: string;
    origin: string;
    offset?: number | string | number[];
    stickToTarget: boolean;
    viewportMargin: number | string;
}

interface LocationData {
    isRtl: Readonly<Ref<boolean>>;
    contentEl: Readonly<Ref<HTMLElement | undefined>>;
    target: Readonly<Ref<OverlayTarget | undefined>>;
    isActive: Readonly<Ref<boolean>>;
}

export type ContentStyles = Record<string, string | number | undefined>;

export function useLocationStrategies(props: LocationProps, data: LocationData) {
    const contentStyles = ref<ContentStyles>({});
    const updateLocation = ref<() => void>();
    const update = (): void => updateLocation.value?.();
    useToggleScope(
        () => data.isActive.value,
        (reset) => {
            watch(() => props.locationStrategy, reset);
            onScopeDispose(() => {
                window.removeEventListener('resize', update);
                window.visualViewport?.removeEventListener('resize', update);
                window.visualViewport?.removeEventListener('scroll', update);
                updateLocation.value = undefined;
            });
            window.addEventListener('resize', update, { passive: true });
            window.visualViewport?.addEventListener('resize', update, { passive: true });
            window.visualViewport?.addEventListener('scroll', update, { passive: true });
            updateLocation.value = props.locationStrategy === 'connected' ? connectLocation(data, props, contentStyles) : undefined;
        }
    );
    return { contentStyles, updateLocation };
}

// --- Ancres -----------------------------------------------------------------------------------------------------------

interface Anchor {
    side: string;
    align: string;
}
interface Placement {
    anchor: Anchor;
    origin: Anchor;
}

const opposite: Record<string, string> = { center: 'center', top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
const flipSide = ({ side, align }: Anchor): Anchor => ({ side: opposite[side]!, align });
const flipAlign = ({ side, align }: Anchor): Anchor => ({ side, align: opposite[align]! });
const flipCorner = ({ side, align }: Anchor): Anchor => ({ side: align, align: side });
const getAxis = (anchor: Anchor): 'x' | 'y' => (anchor.side === 'top' || anchor.side === 'bottom' ? 'y' : 'x');

/** Fraction de la largeur ou de la hauteur où tombe une ancre. */
const ratio: Record<string, number> = { left: 0, top: 0, center: 0.5, right: 1, bottom: 1 };

/** Point de l'écran d'une ancre sur une boîte. */
function anchorToPoint({ side, align }: Anchor, box: Box): Point {
    const [x, y] =
        side === 'top' || side === 'bottom' ? [align, side] : side === 'left' || side === 'right' ? [side, align] : ['center', 'center'];
    return { x: box.width * ratio[x]! + box.x, y: box.height * ratio[y]! + box.y };
}

/** Écart ajouté dans la direction d'un côté. */
function shift(point: Point, direction: string, distance: number): void {
    if (direction === 'top') point.y -= distance;
    else if (direction === 'bottom') point.y += distance;
    else if (direction === 'left') point.x -= distance;
    else if (direction === 'right') point.x += distance;
}

function isFixedPosition(start: HTMLElement | undefined): boolean {
    let el = start as Element | null | undefined;
    while (el) {
        if (window.getComputedStyle(el).position === 'fixed') return true;
        el = (el as HTMLElement).offsetParent;
    }
    return false;
}

const pixelRound = (val: number): number => Math.round(val * devicePixelRatio) / devicePixelRatio;
const pixelCeil = (val: number): number => Math.ceil(val * devicePixelRatio) / devicePixelRatio;

// --- Mesures ----------------------------------------------------------------------------------------------------------

/** Boîte du contenu, sans sa transformation ni la position déjà posée. */
function getIntrinsicSize(el: HTMLElement, isRtl: boolean): Box {
    const contentBox = nullifyTransforms(el);
    if (isRtl) contentBox.x += parseFloat(el.style.right || '0');
    else contentBox.x -= parseFloat(el.style.left || '0');
    contentBox.y -= parseFloat(el.style.top || '0');
    return contentBox;
}

/**
 * Hauteur que demande le contenu, sans la limite posée par le calcul précédent : des options arrivées après l'ouverture
 * peuvent demander à être placées de l'autre côté.
 */
function getGrownSize(el: HTMLElement, isRtl: boolean, maxHeight: number | string | undefined): Box {
    const limited = el.style.maxHeight;
    el.style.maxHeight = convertToUnit(maxHeight) ?? '';
    const box = getIntrinsicSize(el, isRtl);
    el.style.maxHeight = limited;
    return box;
}

/** Partie visible commune à tous les parents qui défilent. */
function getViewport(scrollParents: HTMLElement[]): Box {
    return scrollParents.map(getElementBox).reduce((box, scrollBox) => {
        const x = Math.max(box.left, scrollBox.left);
        const y = Math.max(box.top, scrollBox.top);
        return new Box({ x, y, width: Math.min(box.right, scrollBox.right) - x, height: Math.min(box.bottom, scrollBox.bottom) - y });
    });
}

// --- Placement « connected » ------------------------------------------------------------------------------------------

function connectLocation(data: LocationData, props: LocationProps, contentStyles: Ref<ContentStyles>): () => void {
    const isFixed = Array.isArray(data.target.value) || isFixedPosition(data.target.value);
    if (isFixed) Object.assign(contentStyles.value, { position: 'fixed', top: 0, [data.isRtl.value ? 'right' : 'left']: 0 });

    const preferred = computed<Placement>(() => {
        const anchor = parseAnchor(props.location, data.isRtl.value);
        const origin =
            props.origin === 'overlap' ? anchor : props.origin === 'auto' ? flipSide(anchor) : parseAnchor(props.origin, data.isRtl.value);
        // Certaines combinaisons donnent une origine impossible.
        return anchor.side === origin.side && anchor.align === flipAlign(origin).align
            ? { anchor: flipCorner(anchor), origin: flipCorner(origin) }
            : { anchor, origin };
    });
    const limit = (key: DimensionKey): number => {
        const val = parseFloat(String(props[key]));
        return isNaN(val) ? Infinity : val;
    };
    const offset = computed<number[]>(() => {
        if (Array.isArray(props.offset)) return props.offset;
        if (typeof props.offset === 'string') {
            const parts = props.offset.split(' ').map(parseFloat);
            if (parts.length < 2) parts.push(0);
            return parts;
        }
        return typeof props.offset === 'number' ? [props.offset, 0] : [0, 0];
    });

    let observe = false;
    /** Contenu redimensionné pendant un calcul (options arrivées aussitôt) : signalé une seule fois, donc repris juste après. */
    let missed = false;
    let lastFrame = -1;
    /** Quatre derniers retournements, pour repérer une boucle de redimensionnement. */
    let flips: { x: boolean; y: boolean }[] = [];
    const onResize = (isContentResized: boolean): void => {
        requestAnimationFrame((newTime) => {
            if (newTime !== lastFrame) flips = [];
            requestAnimationFrame((newNewTime) => {
                lastFrame = newNewTime;
            });
        });
        if (flips.length === 4 && deepEqual(flips[3], flips[1]) && !deepEqual(flips[3], flips[2])) return;
        const result = updateLocation(isContentResized);
        if (result) flips = [...flips, result.flipped].slice(-4);
    };
    const observer = new ResizeObserver((entries) => {
        const isContentResized = entries.some(({ target }) => target === data.contentEl.value);
        if (observe) onResize(isContentResized);
        else missed ||= isContentResized;
    });
    let targetBox = new Box({ x: 0, y: 0, width: 0, height: 0 });
    watch(
        data.target,
        (newTarget, oldTarget) => {
            if (oldTarget && !Array.isArray(oldTarget)) observer.unobserve(oldTarget);
            if (!Array.isArray(newTarget)) {
                if (newTarget) observer.observe(newTarget);
            } else if (!deepEqual(newTarget, oldTarget)) {
                updateLocation();
            }
        },
        { immediate: true }
    );
    watch(
        data.contentEl,
        (newContentEl, oldContentEl) => {
            if (oldContentEl) observer.unobserve(oldContentEl);
            if (newContentEl) observer.observe(newContentEl);
        },
        { immediate: true }
    );
    onScopeDispose(() => {
        observer.disconnect();
        missed = false;
    });

    function updateLocation(isContentResized = false) {
        observe = false;
        requestAnimationFrame(() => {
            observe = true;
            if (!missed) return;
            missed = false;
            onResize(true);
        });
        const target = data.target.value;
        const contentEl = data.contentEl.value;
        if (!target || !contentEl) return undefined;
        // Élément caché : garder sa dernière position connue.
        if (Array.isArray(target) || target.offsetParent || target.getClientRects().length) targetBox = getTargetBox(target);

        const contentBox = isContentResized
            ? getGrownSize(contentEl, data.isRtl.value, props.maxHeight)
            : getIntrinsicSize(contentEl, data.isRtl.value);
        const scrollParents = getScrollParents(contentEl);
        const margin = Number(props.viewportMargin);
        if (!scrollParents.length) {
            const page = document.documentElement;
            scrollParents.push(page);
            if (!(contentEl.style.top && contentEl.style.left)) {
                contentBox.x -= parseFloat(page.style.getPropertyValue('--app-body-scroll-x') || '0');
                contentBox.y -= parseFloat(page.style.getPropertyValue('--app-body-scroll-y') || '0');
            }
        }
        const viewport = getViewport(scrollParents);
        if (props.stickToTarget) {
            viewport.x += Math.min(margin, targetBox.x);
            viewport.y += Math.min(margin, targetBox.y);
            viewport.width = Math.max(viewport.width - margin * 2, targetBox.x + targetBox.width - margin);
            viewport.height = Math.max(viewport.height - margin * 2, targetBox.y + targetBox.height - margin);
        } else {
            viewport.x += margin;
            viewport.y += margin;
            viewport.width -= margin * 2;
            viewport.height -= margin * 2;
        }
        // Contenu plus grand que l'écran : il y sera réduit (`maxWidth`, `maxHeight` ci-dessous), sa position se calcule sur cette taille.
        contentBox.width = Math.min(contentBox.width, viewport.width);
        contentBox.height = Math.min(contentBox.height, viewport.height);
        const [minWidth, minHeight, maxWidth, maxHeight] = [limit('minWidth'), limit('minHeight'), limit('maxWidth'), limit('maxHeight')];

        function checkOverflow({ anchor, origin }: Placement) {
            const box = new Box(contentBox);
            const targetPoint = anchorToPoint(anchor, targetBox);
            const contentPoint = anchorToPoint(origin, box);
            const move = { x: targetPoint.x - contentPoint.x, y: targetPoint.y - contentPoint.y };
            shift(move, anchor.side, offset.value[0]!);
            shift(move, anchor.align, offset.value[1]!);
            box.x += move.x;
            box.y += move.y;
            box.width = Math.min(box.width, maxWidth);
            box.height = Math.min(box.height, maxHeight);
            return { overflows: getOverflow(box, viewport), ...move };
        }

        let placement = preferred.value;
        let x = 0;
        let y = 0;
        const move = (dx: number, dy: number): void => {
            x += dx;
            y += dy;
            contentBox.x += dx;
            contentBox.y += dy;
        };
        const flipped = { x: false, y: false };
        for (let resets = 0; ; resets++) {
            if (resets > 11) {
                console.error('[App] Placement de surcouche : boucle sans fin');
                break;
            }
            const { x: dx, y: dy, overflows } = checkOverflow(placement);
            move(dx, dy);

            // Retourner du côté où il y a plus de place.
            const axis = getAxis(placement.anchor);
            let reset = false;
            for (const key of ['x', 'y'] as const) {
                const overflow = overflows[key];
                if (!(overflow.before || overflow.after) || flipped[key]) continue;
                const flip = key === axis ? flipSide : flipAlign;
                const newPlacement = { anchor: flip(placement.anchor), origin: flip(placement.origin) };
                const newOverflow = checkOverflow(newPlacement).overflows[key];
                if (
                    (newOverflow.before <= overflow.before && newOverflow.after <= overflow.after) ||
                    newOverflow.before + newOverflow.after < (overflow.before + overflow.after) / 2
                ) {
                    placement = newPlacement;
                    reset = flipped[key] = true;
                }
            }
            if (reset) continue;

            // Décaler pour rester à l'écran.
            if (overflows.x.before) move(overflows.x.before, 0);
            if (overflows.x.after) move(-overflows.x.after, 0);
            if (overflows.y.before) move(0, overflows.y.before);
            if (overflows.y.after) move(0, -overflows.y.after);
            break;
        }

        // Réduire à la place disponible.
        const rest = getOverflow(contentBox, viewport);
        const available = {
            x: viewport.width - rest.x.before - rest.x.after,
            y: viewport.height - rest.y.before - rest.y.after
        };
        move(rest.x.before, rest.y.before);

        Object.assign(contentStyles.value, {
            '--app-overlay-anchor-origin': `${placement.anchor.side} ${placement.anchor.align}`,
            transformOrigin: `${placement.origin.side} ${placement.origin.align}`,
            top: convertToUnit(pixelRound(y)),
            left: data.isRtl.value ? undefined : convertToUnit(pixelRound(x)),
            right: data.isRtl.value ? convertToUnit(pixelRound(-x)) : undefined,
            minWidth: convertToUnit(getAxis(placement.anchor) === 'y' ? Math.min(minWidth, targetBox.width) : minWidth),
            maxWidth: convertToUnit(pixelCeil(clamp(available.x, minWidth === Infinity ? 0 : minWidth, maxWidth))),
            maxHeight: convertToUnit(pixelCeil(clamp(available.y, minHeight === Infinity ? 0 : minHeight, maxHeight)))
        });
        return { available, contentBox, flipped };
    }

    watch(
        () => [preferred.value, props.offset, props.minWidth, props.minHeight, props.maxWidth, props.maxHeight],
        () => updateLocation()
    );
    nextTick(() => {
        const result = updateLocation();
        // Contenu plus haut que la place : deux autres calculs pour une position stable.
        if (!result || result.contentBox.height <= result.available.y) return;
        requestAnimationFrame(() => {
            updateLocation();
            requestAnimationFrame(() => updateLocation());
        });
    });

    return () => void updateLocation();
}
