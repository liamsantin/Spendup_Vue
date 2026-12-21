<script lang="ts">
/**
 * Conteneur de grille (`v-container`), maison (sortie de Vuetify, phase 3) : reprise de `VContainer` de Vuetify 3.12.8
 * (licence MIT), mêmes classes et styles. Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VGrid/VContainer.css';
import { defineComponent, h, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps, dimensionProps, useDimension } from '@/components/shared/kit/styling';
import { useRtl } from '@/components/shared/kit/theme';

export default defineComponent({
    name: 'AppContainer',
    props: {
        fluid: { type: Boolean, default: false },
        ...componentProps,
        ...dimensionProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VContainer');
        const { rtlClasses } = useRtl();
        const { dimensionStyles } = useDimension(props);
        provideSubDefaults();
        return () =>
            h(
                props.tag as string,
                {
                    class: ['v-container', { 'v-container--fluid': props.fluid }, rtlClasses.value, props.class],
                    style: [dimensionStyles.value, props.style]
                },
                slots
            );
    }
});
</script>
