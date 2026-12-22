/**
 * Mesures et animations des champs maison (sortie de Vuetify, phase 4) : reprise de `Box`, `nullifyTransforms`,
 * `animate` et `standardEasing` de Vuetify 3.12.8 (licence MIT). Sert au libellé flottant.
 */

export const standardEasing = 'cubic-bezier(0.4, 0, 0.2, 1)';

interface Rect {
    x: number;
    y: number;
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
