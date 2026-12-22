import { defineComponent, h, Transition, type PropType } from 'vue';
import { animate, Box, nullifyTransforms, standardEasing } from './animation';
import { PREFERS_REDUCED_MOTION } from './observers';

/**
 * Transition des menus et dialogues : reprise de `VDialogTransition` de Vuetify 3.12.8 (licence MIT). La surcouche
 * grandit depuis l'élément qui l'ouvre (`target`) et y retourne en se fermant.
 */
type Target = HTMLElement | [x: number, y: number];
interface Dimensions {
    x: number;
    y: number;
    sx: number;
    sy: number;
    speed: number;
}

const deceleratedEasing = 'cubic-bezier(0.0, 0, 0.2, 1)';
const acceleratedEasing = 'cubic-bezier(0.4, 0, 1, 1)';
const saved = new WeakMap<Element, Dimensions>();
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

function getTargetBox(target: Target): Box {
    if (!Array.isArray(target)) return new Box(target);
    const pageScale = (document.body as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
    const factor = 1 + (1 - pageScale) / pageScale;
    return new Box({ x: target[0] * factor, y: target[1] * factor, width: 0, height: 0 });
}

/** Contenu animé en fondu (carte, feuille, liste). */
function getChildren(el: Element): Element[] | undefined {
    const els = el.querySelector(':scope > .v-card, :scope > .v-sheet, :scope > .v-list')?.children;
    return els && [...els];
}

function getDimensions(target: Target, el: HTMLElement): Dimensions {
    const targetBox = getTargetBox(target);
    const elBox = nullifyTransforms(el);
    const style = getComputedStyle(el);
    const [originX = 0, originY = 0] = style.transformOrigin.split(' ').map((v) => parseFloat(v));
    const [anchorSide, anchorOffset] = style.getPropertyValue('--v-overlay-anchor-origin').split(' ');
    let offsetX = targetBox.x + targetBox.width / 2;
    if (anchorSide === 'left' || anchorOffset === 'left') offsetX -= targetBox.width / 2;
    else if (anchorSide === 'right' || anchorOffset === 'right') offsetX += targetBox.width / 2;
    let offsetY = targetBox.y + targetBox.height / 2;
    if (anchorSide === 'top' || anchorOffset === 'top') offsetY -= targetBox.height / 2;
    else if (anchorSide === 'bottom' || anchorOffset === 'bottom') offsetY += targetBox.height / 2;
    const tsx = targetBox.width / elBox.width;
    const tsy = targetBox.height / elBox.height;
    const maxs = Math.max(1, tsx, tsy);
    // Une surcouche de plus de 12 % de l'écran s'anime jusqu'à 1,5 fois plus lentement.
    const asa = (elBox.width * elBox.height) / (window.innerWidth * window.innerHeight);
    return {
        x: offsetX - (originX + elBox.x),
        y: offsetY - (originY + elBox.y),
        sx: tsx / maxs || 0,
        sy: tsy / maxs || 0,
        speed: asa > 0.12 ? Math.min(1.5, (asa - 0.12) * 10 + 1) : 1
    };
}

export const DialogTransition = defineComponent({
    name: 'DialogTransition',
    props: { target: [Object, Array] as PropType<Target> },
    setup(props, { slots }) {
        const functions = {
            onBeforeEnter(element: Element) {
                const el = element as HTMLElement;
                el.style.pointerEvents = 'none';
                el.style.visibility = 'hidden';
            },
            async onEnter(element: Element, done: () => void) {
                const el = element as HTMLElement;
                await nextFrame();
                await nextFrame();
                el.style.visibility = '';
                const dimensions = getDimensions(props.target!, el);
                const { x, y, sx, sy, speed } = dimensions;
                saved.set(el, dimensions);
                if (PREFERS_REDUCED_MOTION()) {
                    animate(el, [{ opacity: 0 }, {}], { duration: 125 * speed, easing: deceleratedEasing }).finished.then(() => done());
                    return;
                }
                const animation = animate(el, [{ transform: `translate(${x}px, ${y}px) scale(${sx}, ${sy})`, opacity: 0 }, {}], {
                    duration: 225 * speed,
                    easing: deceleratedEasing
                });
                getChildren(el)?.forEach((child) => {
                    animate(child, [{ opacity: 0 }, { opacity: 0, offset: 0.33 }, {}], {
                        duration: 225 * 2 * speed,
                        easing: standardEasing
                    });
                });
                animation.finished.then(() => done());
            },
            onAfterEnter(el: Element) {
                (el as HTMLElement).style.removeProperty('pointer-events');
            },
            onBeforeLeave(el: Element) {
                (el as HTMLElement).style.pointerEvents = 'none';
            },
            async onLeave(element: Element, done: () => void) {
                const el = element as HTMLElement;
                await nextFrame();
                const target = props.target!;
                const isMeasurable = !saved.has(el) || Array.isArray(target) || !!target.offsetParent || target.getClientRects().length > 0;
                const { x, y, sx, sy, speed } = isMeasurable ? getDimensions(target, el) : saved.get(el)!;
                if (PREFERS_REDUCED_MOTION()) {
                    animate(el, [{}, { opacity: 0 }], { duration: 85 * speed, easing: acceleratedEasing }).finished.then(() => done());
                    return;
                }
                const animation = animate(el, [{}, { transform: `translate(${x}px, ${y}px) scale(${sx}, ${sy})`, opacity: 0 }], {
                    duration: 125 * speed,
                    easing: acceleratedEasing
                });
                animation.finished.then(() => done());
                getChildren(el)?.forEach((child) => {
                    animate(child, [{}, { opacity: 0, offset: 0.2 }, { opacity: 0 }], {
                        duration: 125 * 2 * speed,
                        easing: standardEasing
                    });
                });
            },
            onAfterLeave(el: Element) {
                (el as HTMLElement).style.removeProperty('pointer-events');
            }
        };
        return () =>
            props.target
                ? h(Transition, { name: 'dialog-transition', ...functions, css: false }, slots)
                : h(Transition, { name: 'dialog-transition' }, slots);
    }
});
