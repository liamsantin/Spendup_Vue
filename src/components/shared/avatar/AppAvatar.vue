<script lang="ts">
/**
 * Avatar (`app-avatar`), maison : reprise de `VAvatar` de Vuetify 3.12.8 (licence MIT),
 * même DOM, image ou icône de remplacement, défauts `AppImage` / `AppIcon` fournis au contenu. Usages :
 * docs/components/composants-maison.md.
 */
import '@/scss/components/avatar.css';
import { defineComponent, h, type PropType } from 'vue';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import { IconValueProp } from '@/components/shared/icon/iconComponents';
import AppImage from '@/components/shared/image/AppImage.vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import {
    borderProps,
    componentProps,
    densityProps,
    genOverlays,
    roundedProps,
    sizeProps,
    useBorder,
    useDensity,
    useRounded,
    useSize,
    useVariant,
    variantProps
} from '@/components/shared/kit/styling';
import { provideTheme, themeProps } from '@/components/shared/kit/theme';

export default defineComponent({
    name: 'AppAvatar',
    props: {
        start: Boolean,
        end: Boolean,
        icon: IconValueProp,
        image: String,
        text: String,
        ...borderProps,
        ...componentProps,
        ...densityProps(),
        ...roundedProps,
        ...sizeProps(),
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...themeProps,
        ...variantProps('flat'),
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppAvatar');
        const { themeClasses } = provideTheme(props);
        const { borderClasses } = useBorder(props, 'app-avatar');
        const { colorClasses, colorStyles, variantClasses } = useVariant(props, 'app-avatar');
        const { densityClasses } = useDensity(props, 'app-avatar');
        const { roundedClasses } = useRounded(props, 'app-avatar');
        const { sizeClasses, sizeStyles } = useSize(props, 'app-avatar');
        provideSubDefaults();
        return () =>
            h(
                props.tag as string,
                {
                    class: [
                        'app-avatar',
                        { 'app-avatar--start': props.start, 'app-avatar--end': props.end },
                        themeClasses.value,
                        borderClasses.value,
                        colorClasses.value,
                        densityClasses.value,
                        roundedClasses.value,
                        sizeClasses.value,
                        variantClasses.value,
                        props.class
                    ],
                    style: [colorStyles.value, sizeStyles.value, props.style]
                },
                {
                    default: () => [
                        !slots.default
                            ? props.image
                                ? h(AppImage, { key: 'image', src: props.image, alt: '', cover: true })
                                : props.icon
                                  ? h(AppIcon, { key: 'icon', icon: props.icon })
                                  : props.text
                            : h(
                                  KitDefaultsProvider,
                                  {
                                      key: 'content-defaults',
                                      defaults: { AppImage: { cover: true, src: props.image }, AppIcon: { icon: props.icon } }
                                  },
                                  { default: () => [slots.default!()] }
                              ),
                        genOverlays(false, 'app-avatar')
                    ]
                }
            );
    }
});
</script>
