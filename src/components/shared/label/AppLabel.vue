<script lang="ts">
/**
 * Libellé (`app-label`), maison : reprise de `VLabel` de Vuetify 3.12.8 (licence MIT),
 * même balise `<label>`. Usages : docs/components/composants-maison.md.
 */
import '@/scss/components/label.css';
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
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppLabel');
        provideSubDefaults();
        return () =>
            h(
                'label',
                {
                    class: ['app-label', { 'app-label--clickable': !!props.onClick }, props.class],
                    style: props.style,
                    onClick: props.onClick
                },
                [props.text, slots.default?.()]
            );
    }
});
</script>
