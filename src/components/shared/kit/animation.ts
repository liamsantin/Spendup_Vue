/**
 * Mesures et animations (sortie de Vuetify, phases 4 et 5) : reprise de `util/box`, `nullifyTransforms`, `animate` et
 * `standardEasing` de Vuetify 3.12.8 (licence MIT). Sert au libellé flottant et aux surcouches.
 */

export const standardEasing = 'cubic-bezier(0.4, 0, 0.2, 1)';

export interface Point {
    x: number;
    y: number;
}

interface Rect extends Point {
    width: number;
    height: number;
}

export class Box implements Rect {
    x: number;
    y: number;
    width: number;
    height: number;
    constructor(args: Element | Rect) {
        const pageScale = (document.body as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
        const isElement = args instanceof Element;
        const factor = isElement ? 1 + (1 - pageScale) / pageScale : 1;
        const { x, y, width, height } = isElement ? args.getBoundingClientRect() : args;
        this.x = x * factor;
        this.y = y * factor;
        this.width = width * factor;
        this.height = height * factor;
    }
    get top(): number {
        return this.y;
    }
    get bottom(): number {
        return this.y + this.height;
    }
    get left(): number {
        return this.x;
    }
    get right(): number {
        return this.x + this.width;
    }
}

/** Dépassement de `a` hors de `b`, de chaque côté. */
export function getOverflow(a: Box, b: Box) {
    return {
        x: { before: Math.max(0, b.left - a.left), after: Math.max(0, a.right - b.right) },
        y: { before: Math.max(0, b.top - a.top), after: Math.max(0, a.bottom - b.bottom) }
    };
}

/** Boîte d'un élément ou d'un point de l'écran. */
export function getTargetBox(target: HTMLElement | [x: number, y: number]): Box {
    if (!Array.isArray(target)) return new Box(target);
    const pageScale = (document.body as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
    const factor = 1 + (1 - pageScale) / pageScale;
    return new Box({ x: target[0] * factor, y: target[1] * factor, width: 0, height: 0 });
}

/** Boîte d'un élément qui défile ; pour la page, la partie visible (zoom tactile compris). */
export function getElementBox(el: HTMLElement): Box {
    if (el !== document.documentElement) return new Box(el);
    const viewport = window.visualViewport;
    if (!viewport) return new Box({ x: 0, y: 0, width: el.clientWidth, height: el.clientHeight });
    const pageScale = (document.body as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
    return new Box({
        x: viewport.scale > 1 ? 0 : viewport.offsetLeft,
        y: viewport.scale > 1 ? 0 : viewport.offsetTop,
        width: (viewport.width * viewport.scale) / pageScale,
        height: (viewport.height * viewport.scale) / pageScale
    });
}

/** Boîte d'un élément sans sa transformation CSS (https://stackoverflow.com/a/57876601). */
export function nullifyTransforms(el: HTMLElement): Box {
    const rect = new Box(el);
    const style = getComputedStyle(el);
    const tx = style.transform;
    if (!tx) return new Box(rect);
    let ta: string[];
    let sx: number;
    let sy: number;
    let dx: number;
    let dy: number;
    if (tx.startsWith('matrix3d(')) {
        ta = tx.slice(9, -1).split(/, /);
        sx = Number(ta[0]);
        sy = Number(ta[5]);
        dx = Number(ta[12]);
        dy = Number(ta[13]);
    } else if (tx.startsWith('matrix(')) {
        ta = tx.slice(7, -1).split(/, /);
        sx = Number(ta[0]);
        sy = Number(ta[3]);
        dx = Number(ta[4]);
        dy = Number(ta[5]);
    } else {
        return new Box(rect);
    }
    const to = style.transformOrigin;
    const x = rect.x - dx - (1 - sx) * parseFloat(to);
    const y = rect.y - dy - (1 - sy) * parseFloat(to.slice(to.indexOf(' ') + 1));
    const width = sx ? rect.width / sx : el.offsetWidth + 1;
    const height = sy ? rect.height / sy : el.offsetHeight + 1;
    return new Box({ x, y, width, height });
}

export function animate(
    el: Element,
    keyframes: Keyframe[] | PropertyIndexedKeyframes,
    options?: number | KeyframeAnimationOptions
): { finished: Promise<unknown> } {
    if (typeof el.animate === 'undefined') return { finished: Promise.resolve() };
    let animation: Animation;
    try {
        animation = el.animate(keyframes, options);
    } catch {
        return { finished: Promise.resolve() };
    }
    if (typeof animation.finished === 'undefined') {
        (animation as { finished: Promise<unknown> }).finished = new Promise((resolve) => {
            animation.onfinish = () => {
                resolve(animation);
            };
        });
    }
    return animation;
}
