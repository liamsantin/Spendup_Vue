import { defineComponent, h, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps, useTextColor } from '@/components/shared/kit/styling';

/**
 * Sous-titre de liste (`v-list-subheader`), pièce interne maison (sortie de Vuetify, phase 4) : reprise de
 * `VListSubheader` de Vuetify 3.12.8 (licence MIT). Comme lui, seule une couleur du thème est appliquée (par classe).
 * Ses styles sont dans ceux de la liste.
 */
export default defineComponent({
    name: 'KitListSubheader',
    props: {
        color: String,
        inset: Boolean,
        sticky: Boolean,
        title: String,
        ...componentProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VListSubheader');
        const { textColorClasses } = useTextColor(() => props.color);
        provideSubDefaults();
        return () =>
            h(
                props.tag as string,
                {
                    class: [
                        'v-list-subheader',
                        { 'v-list-subheader--inset': props.inset, 'v-list-subheader--sticky': props.sticky },
                        textColorClasses.value,
                        props.class
                    ],
                    style: props.style
                },
                {
                    default: () => [
                        !!(slots.default || props.title) &&
                            h('div', { class: 'v-list-subheader__text' }, [slots.default?.() ?? props.title])
                    ]
                }
            );
    }
});
