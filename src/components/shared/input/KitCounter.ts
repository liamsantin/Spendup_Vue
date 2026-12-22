import 'vuetify/lib/components/VCounter/VCounter.css';
import { defineComponent, h, toRef, vShow, withDirectives } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { SlideYTransition } from '@/components/shared/kit/cssTransition';
import { componentProps } from '@/components/shared/kit/styling';
import { MaybeTransition, transitionProps, type TransitionValue } from '@/components/shared/kit/transition';

/**
 * Compteur de caractères d'un champ (`v-counter`), pièce interne maison (sortie de Vuetify, phase 4) : reprise de
 * `VCounter` de Vuetify 3.12.8 (licence MIT).
 */
export default defineComponent({
    name: 'KitCounter',
    props: {
        active: Boolean,
        disabled: Boolean,
        max: [Number, String],
        value: { type: [Number, String], default: 0 },
        ...componentProps,
        transition: { ...transitionProps().transition, default: { component: SlideYTransition } as TransitionValue },
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VCounter');
        const counter = toRef(() => (props.max ? `${props.value} / ${props.max}` : String(props.value)));
        provideSubDefaults();
        return () =>
            h(
                MaybeTransition,
                { transition: props.transition },
                {
                    default: () => [
                        withDirectives(
                            h(
                                'div',
                                {
                                    class: [
                                        'v-counter',
                                        {
                                            'text-error':
                                                props.max &&
                                                !props.disabled &&
                                                parseFloat(props.value as string) > parseFloat(props.max as string)
                                        },
                                        props.class
                                    ],
                                    style: props.style
                                },
                                [
                                    slots.default
                                        ? slots.default({ counter: counter.value, max: props.max, value: props.value })
                                        : counter.value
                                ]
                            ),
                            [[vShow, props.active]]
                        )
                    ]
                }
            );
    }
});
