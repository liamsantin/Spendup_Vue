import { defineComponent, h, Transition, TransitionGroup } from 'vue';
import { PREFERS_REDUCED_MOTION } from './observers';

/**
 * Transitions de dépliage des composants maison (sortie de Vuetify, phase 3) : reprise de
 * `createJavascriptTransition` et de `ExpandTransitionGenerator` de Vuetify 3.12.8 (licence MIT) —
 * `expand-transition` (hauteur) et `expand-x-transition` (largeur), mêmes styles posés pendant l'animation.
 */

type ExpandElement = HTMLElement & {
    _parent?: (Node & ParentNode) | null;
    _initialStyle?: { transition: string; overflow: string; width: string; height: string } | null;
};

function expandTransitionGenerator(expandedParentClass = '', type: 'x' | 'y' | 'both' = 'y') {
    const isX = ['x', 'both'].includes(type);
    const isY = ['y', 'both'].includes(type);

    function resetStyles(el: ExpandElement) {
        if (!el._initialStyle) return;
        const { width: w, height: hgt } = el._initialStyle;
        el.style.overflow = el._initialStyle.overflow;
        if (w != null && isX) el.style.width = w;
        if (hgt != null && isY) el.style.height = hgt;
        delete el._initialStyle;
    }

    function onAfterLeave(el: ExpandElement) {
        if (expandedParentClass && el._parent) (el._parent as HTMLElement).classList.remove(expandedParentClass);
        resetStyles(el);
    }

    return {
        onBeforeEnter(el: ExpandElement) {
            el._parent = el.parentNode;
            el._initialStyle = {
                transition: el.style.transition,
                overflow: el.style.overflow,
                width: el.style.width,
                height: el.style.height
            };
        },
        onEnter(el: ExpandElement) {
            const initialStyle = el._initialStyle;
            if (!initialStyle) return;
            el.style.setProperty('transition', 'none', 'important');
            // Comme Vuetify : masquer le débord pour compter les marges fusionnées dans la hauteur.
            el.style.overflow = 'hidden';
            const offsetWidth = `${el.offsetWidth}px`;
            const offsetHeight = `${el.offsetHeight}px`;
            if (isX) el.style.width = '0';
            if (isY) el.style.height = '0';
            void el.offsetHeight; // reflow forcé
            el.style.transition = initialStyle.transition;
            if (expandedParentClass && el._parent) (el._parent as HTMLElement).classList.add(expandedParentClass);
            requestAnimationFrame(() => {
                if (isX) el.style.width = offsetWidth;
                if (isY) el.style.height = offsetHeight;
            });
        },
        onAfterEnter: resetStyles,
        onEnterCancelled: resetStyles,
        onLeave(el: ExpandElement) {
            el._initialStyle = { transition: '', overflow: el.style.overflow, width: el.style.width, height: el.style.height };
            el.style.overflow = 'hidden';
            if (isX) el.style.width = `${el.offsetWidth}px`;
            if (isY) el.style.height = `${el.offsetHeight}px`;
            void el.offsetHeight; // reflow forcé
            requestAnimationFrame(() => {
                if (isX) el.style.width = '0';
                if (isY) el.style.height = '0';
            });
        },
        onAfterLeave,
        onLeaveCancelled: onAfterLeave
    };
}

function createJavascriptTransition(name: string, functions: ReturnType<typeof expandTransitionGenerator>, mode = 'in-out') {
    return defineComponent({
        name,
        props: {
            mode: { type: String, default: mode },
            disabled: { type: Boolean, default: PREFERS_REDUCED_MOTION() },
            group: Boolean,
            hideOnLeave: Boolean
        },
        setup(props, { slots }) {
            const tag = props.group ? TransitionGroup : Transition;
            return () =>
                h(
                    tag as typeof Transition,
                    {
                        name: props.disabled ? '' : name,
                        css: !props.disabled,
                        ...(props.disabled
                            ? {}
                            : {
                                  ...functions,
                                  onLeave: (el: Element) => {
                                      if (props.hideOnLeave) (el as HTMLElement).style.setProperty('display', 'none', 'important');
                                      else functions.onLeave?.(el as ExpandElement);
                                  }
                              })
                    } as Record<string, unknown>,
                    slots.default
                );
        }
    });
}

export const ExpandTransition = createJavascriptTransition('expand-transition', expandTransitionGenerator());
export const ExpandXTransition = createJavascriptTransition('expand-x-transition', expandTransitionGenerator('', 'x'));
