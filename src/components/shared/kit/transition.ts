import { h, mergeProps, Transition, TransitionGroup, type FunctionalComponent, type PropType } from 'vue';

/**
 * Transitions des composants maison (sortie de Vuetify, phase 3) : reprise de `MaybeTransition` et de la prop
 * `transition` de Vuetify 3.12.8 (licence MIT). Un nom (`fade-transition`…) donne une `<Transition>` de Vue de ce
 * nom (classes de Vuetify, chargées avec ses styles) ; un objet passe ses props telles quelles.
 */

export type TransitionValue = string | boolean | null | ({ component?: unknown } & Record<string, unknown>);

export const transitionProps = (transition: string | null = 'fade-transition') => ({
    transition: {
        type: null as unknown as PropType<TransitionValue>,
        default: transition,
        validator: (val: unknown) => val !== true
    }
});

function isObject(obj: unknown): obj is Record<string, unknown> {
    return obj !== null && typeof obj === 'object' && !Array.isArray(obj);
}

function onlyDefinedProps(props: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    // `disabled` à faux est écarté aussi : il finirait en attribut sur l'élément animé.
    for (const key in props) if (key === 'disabled' ? props[key] : props[key] !== undefined) out[key] = props[key];
    return out;
}

export const MaybeTransition: FunctionalComponent<{
    transition?: TransitionValue;
    disabled?: boolean;
    group?: boolean;
    [key: string]: unknown;
}> = (props, { slots }) => {
    const { transition, disabled, group, ...rest } = props;
    const { component = group ? TransitionGroup : Transition, ...customProps } = isObject(transition) ? transition : {};
    const transitionProps = isObject(transition)
        ? mergeProps(customProps, onlyDefinedProps({ disabled, group }), rest)
        : mergeProps({ name: disabled || !transition ? '' : (transition as string) }, rest);
    return h(component as typeof Transition, transitionProps, slots);
};
