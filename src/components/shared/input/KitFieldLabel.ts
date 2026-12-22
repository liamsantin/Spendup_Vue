import { defineComponent, h } from 'vue';
import AppLabel from '@/components/shared/label/AppLabel.vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps } from '@/components/shared/kit/styling';

/**
 * Libellé d'un champ (`v-field-label`, flottant ou non), pièce interne maison (sortie de Vuetify, phase 4) : reprise de
 * `VFieldLabel` de Vuetify 3.12.8 (licence MIT).
 */
export default defineComponent({
    name: 'KitFieldLabel',
    props: { floating: Boolean, ...componentProps, ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VFieldLabel');
        provideSubDefaults();
        return () =>
            h(
                AppLabel,
                { class: ['v-field-label', { 'v-field-label--floating': props.floating }, props.class], style: props.style },
                slots
            );
    }
});
