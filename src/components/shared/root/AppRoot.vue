<script lang="ts">
/**
 * Racine de l'application (`v-app`), maison (sortie de Vuetify, phase 6) : reprise de `VApp` de Vuetify 3.12.8 (licence
 * MIT) : thème, sens d'écriture et mise en page de la coquille. Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VApp/VApp.css';
import { defineComponent, h } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps } from '@/components/shared/kit/styling';
import { provideTheme, themeProps, useRtl } from '@/components/shared/kit/theme';
import { createLayout } from '@/components/shared/layout/layout';

export default defineComponent({
    name: 'AppRoot',
    props: { ...componentProps, ...themeProps, ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VApp');
        const { themeClasses } = provideTheme(props);
        const { layoutClasses, layoutRef } = createLayout({ fullHeight: true });
        const { rtlClasses } = useRtl();
        provideSubDefaults();
        return () =>
            h(
                'div',
                {
                    ref: layoutRef,
                    class: ['v-application', themeClasses.value, layoutClasses.value, rtlClasses.value, props.class],
                    style: [props.style]
                },
                [h('div', { class: 'v-application__wrap' }, [slots.default?.()])]
            );
    }
});
</script>
