<script lang="ts">
/**
 * Libellé (`v-label`), maison (sortie de Vuetify, phase 3) : reprise de `VLabel` de Vuetify 3.12.8 (licence MIT),
 * même balise `<label>` et mêmes classes. Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VLabel/VLabel.css';
import { defineComponent, h, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps } from '@/components/shared/kit/styling';
import { themeProps } from '@/components/shared/kit/theme';

export default defineComponent({
    name: 'AppLabel',
    props: {
        text: String,
        onClick: [Function, Array] as PropType<((e: MouseEvent) => void) | ((e: MouseEvent) => void)[]>,
        ...componentProps,
        ...themeProps,
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VLabel');
        provideSubDefaults();
        return () =>
            h(
                'label',
                {
                    class: ['v-label', { 'v-label--clickable': !!props.onClick }, props.class],
                    style: props.style,
                    onClick: props.onClick
                },
                [props.text, slots.default?.()]
            );
    }
});
</script>
