import 'vuetify/lib/components/VMessages/VMessages.css';
import { computed, defineComponent, h, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { SlideYTransition } from '@/components/shared/kit/cssTransition';
import { wrapInArray } from '@/components/shared/kit/inputHelpers';
import { componentProps, useTextColor } from '@/components/shared/kit/styling';
import { MaybeTransition, transitionProps, type TransitionValue } from '@/components/shared/kit/transition';

/**
 * Messages d'un champ (`v-messages`), pièce interne maison (sortie de Vuetify, phase 4) : reprise de `VMessages` de
 * Vuetify 3.12.8 (licence MIT).
 */
export default defineComponent({
    name: 'KitMessages',
    props: {
        active: Boolean,
        color: String,
        messages: { type: [Array, String] as PropType<string | readonly string[]>, default: () => [] },
        ...componentProps,
        transition: {
            ...transitionProps().transition,
            default: { component: SlideYTransition, leaveAbsolute: true, group: true } as TransitionValue
        },
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VMessages');
        const messages = computed(() => wrapInArray(props.messages as string | string[]));
        const { textColorClasses, textColorStyles } = useTextColor(() => props.color);
        provideSubDefaults();
        return () =>
            h(
                MaybeTransition,
                {
                    transition: props.transition,
                    tag: 'div',
                    class: ['v-messages', textColorClasses.value, props.class],
                    style: [textColorStyles.value, props.style]
                },
                {
                    default: () => [
                        props.active &&
                            messages.value.map((message, i) =>
                                h('div', { class: 'v-messages__message', key: `${i}-${messages.value}` }, [
                                    slots.message ? slots.message({ message }) : message
                                ])
                            )
                    ]
                }
            );
    }
});
