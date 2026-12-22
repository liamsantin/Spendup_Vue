import KitSelectionControl, {
    KIT_SELECTION_CONTROL_KEYS,
    selectionControlProps
} from '@/components/shared/selection-control/KitSelectionControl';
import { defineComponent, h, mergeProps } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { filterProps } from '@/components/shared/kit/inputHelpers';

/**
 * Bouton radio (`v-radio`), pièce interne maison (sortie de Vuetify, phase 4) : reprise de `VRadio` de Vuetify 3.12.8
 * (licence MIT). Dans les pages : `AppRadioButton`.
 */
export default defineComponent({
    name: 'KitRadio',
    props: { ...selectionControlProps({ falseIcon: '$radioOff', trueIcon: '$radioOn' }), ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VRadio');
        provideSubDefaults();
        return () =>
            h(
                KitSelectionControl,
                mergeProps(filterProps(props, KIT_SELECTION_CONTROL_KEYS), {
                    class: ['v-radio', props.class],
                    style: props.style,
                    type: 'radio'
                } as Record<string, unknown>),
                slots
            );
    }
});
