<script lang="ts">
/**
 * Mise en page imbriquée (`v-layout`), maison (sortie de Vuetify, phase 6) : reprise de `VLayout` de Vuetify 3.12.8
 * (licence MIT). Place les `AppTopBar` et `AppNavigationDrawer` qu'elle contient.
 */
import 'vuetify/lib/components/VLayout/VLayout.css';
import { defineComponent, h } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps, dimensionProps, useDimension } from '@/components/shared/kit/styling';
import { createLayout } from './layout';

export default defineComponent({
    name: 'AppLayout',
    props: { ...componentProps, ...dimensionProps, fullHeight: Boolean, ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VLayout');
        const { layoutClasses, layoutStyles, layoutRef } = createLayout(props);
        const { dimensionStyles } = useDimension(props);
        provideSubDefaults();
        return () =>
            h(
                'div',
                {
                    ref: layoutRef,
                    class: [layoutClasses.value, props.class],
                    style: [dimensionStyles.value, layoutStyles.value, props.style]
                },
                [slots.default?.()]
            );
    }
});
</script>
