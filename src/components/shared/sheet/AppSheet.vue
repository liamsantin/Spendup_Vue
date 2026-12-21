<script lang="ts">
/**
 * Surface (`v-sheet`), maison (sortie de Vuetify, phase 3) : reprise de `VSheet` de Vuetify 3.12.8 (licence MIT),
 * mêmes classes (thème, couleur, bordure, élévation, position, arrondi) et styles. Usages :
 * docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VSheet/VSheet.css';
import { defineComponent, h, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import {
    borderProps,
    componentProps,
    dimensionProps,
    elevationProps,
    locationProps,
    positionProps,
    roundedProps,
    useBackgroundColor,
    useBorder,
    useDimension,
    useElevation,
    useLocation,
    usePosition,
    useRounded
} from '@/components/shared/kit/styling';
import { provideTheme, themeProps } from '@/components/shared/kit/theme';

export default defineComponent({
    name: 'AppSheet',
    props: {
        color: String,
        ...borderProps,
        ...componentProps,
        ...dimensionProps,
        ...elevationProps,
        ...locationProps(),
        ...positionProps,
        ...roundedProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...themeProps,
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VSheet');
        const { themeClasses } = provideTheme(props);
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.color);
        const { borderClasses } = useBorder(props, 'v-sheet');
        const { dimensionStyles } = useDimension(props);
        const { elevationClasses } = useElevation(props);
        const { locationStyles } = useLocation(props);
        const { positionClasses } = usePosition(props, 'v-sheet');
        const { roundedClasses } = useRounded(props, 'v-sheet');
        provideSubDefaults();
        return () =>
            h(
                props.tag as string,
                {
                    class: [
                        'v-sheet',
                        themeClasses.value,
                        backgroundColorClasses.value,
                        borderClasses.value,
                        elevationClasses.value,
                        positionClasses.value,
                        roundedClasses.value,
                        props.class
                    ],
                    style: [backgroundColorStyles.value, dimensionStyles.value, locationStyles.value, props.style]
                },
                slots
            );
    }
});
</script>
