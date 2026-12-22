import { defineComponent, h, Transition, TransitionGroup } from 'vue';

/**
 * Transitions CSS des composants maison (sortie de Vuetify, phase 4) : reprise de `createCssTransition` de Vuetify 3.12.8
 * (licence MIT). Le nom donne les classes (`slide-y-transition-*`…), chargées avec les styles de base.
 */

type LeavingElement = HTMLElement & { _transitionInitialStyles?: Record<'position' | 'top' | 'left' | 'width' | 'height', string> };

function createCssTransition(name: string, origin?: string, mode?: string) {
    return defineComponent({
        name,
        props: {
            disabled: Boolean,
            group: Boolean,
            hideOnLeave: Boolean,
            leaveAbsolute: Boolean,
            mode: { type: String, default: mode },
            origin: { type: String, default: origin }
        },
        setup(props, { slots }) {
            const functions = {
                onBeforeEnter(el: Element) {
                    if (props.origin) (el as HTMLElement).style.transformOrigin = props.origin;
                },
                onLeave(element: Element) {
                    const el = element as LeavingElement;
                    if (props.leaveAbsolute) {
                        const { offsetTop, offsetLeft, offsetWidth, offsetHeight } = el;
                        const { position, top, left, width, height } = el.style;
                        el._transitionInitialStyles = { position, top, left, width, height };
                        el.style.position = 'absolute';
                        el.style.top = `${offsetTop}px`;
                        el.style.left = `${offsetLeft}px`;
                        el.style.width = `${offsetWidth}px`;
                        el.style.height = `${offsetHeight}px`;
                    }
                    if (props.hideOnLeave) el.style.setProperty('display', 'none', 'important');
                },
                onAfterLeave(element: Element) {
                    const el = element as LeavingElement;
                    if (!props.leaveAbsolute || !el?._transitionInitialStyles) return;
                    const { position, top, left, width, height } = el._transitionInitialStyles;
                    delete el._transitionInitialStyles;
                    el.style.position = position || '';
                    el.style.top = top || '';
                    el.style.left = left || '';
                    el.style.width = width || '';
                    el.style.height = height || '';
                }
            };
            return () => {
                const tag = props.group ? TransitionGroup : Transition;
                return h(
                    tag as typeof Transition,
                    {
                        name: props.disabled ? '' : name,
                        css: !props.disabled,
                        ...(props.group ? undefined : { mode: props.mode }),
                        ...(props.disabled ? {} : functions)
                    } as Record<string, unknown>,
                    slots.default
                );
            };
        }
    });
}

export const FadeTransition = createCssTransition('fade-transition');
export const SlideYTransition = createCssTransition('slide-y-transition');
export const ScaleTransition = createCssTransition('scale-transition');
