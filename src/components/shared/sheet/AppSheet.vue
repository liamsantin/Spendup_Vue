<script lang="ts">
/**
 * Surface (`app-sheet`), maison : reprise de `VSheet` de Vuetify 3.12.8 (licence MIT),
 * classes (thème, couleur, bordure, élévation, position, arrondi) et styles. Usages :
 * docs/components/composants-maison.md.
 */
import '@/scss/components/sheet.css';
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
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppSheet');
        const { themeClasses } = provideTheme(props);
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.color);
        const { borderClasses } = useBorder(props, 'app-sheet');
        const { dimensionStyles } = useDimension(props);
        const { elevationClasses } = useElevation(props);
        const { locationStyles } = useLocation(props);
        const { positionClasses } = usePosition(props, 'app-sheet');
        const { roundedClasses } = useRounded(props, 'app-sheet');
        provideSubDefaults();
        return () =>
            h(
                props.tag as string,
                {
                    class: [
                        'app-sheet',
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
