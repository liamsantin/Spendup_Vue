<script lang="ts">
/**
 * Avatar (`v-avatar`), maison (sortie de Vuetify, phase 3) : reprise de `VAvatar` de Vuetify 3.12.8 (licence MIT),
 * mêmes classes, image ou icône de remplacement, défauts `VImg` / `VIcon` fournis au contenu. Usages :
 * docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VAvatar/VAvatar.css';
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
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VAvatar');
        const { themeClasses } = provideTheme(props);
        const { borderClasses } = useBorder(props, 'v-avatar');
        const { colorClasses, colorStyles, variantClasses } = useVariant(props, 'v-avatar');
        const { densityClasses } = useDensity(props, 'v-avatar');
        const { roundedClasses } = useRounded(props, 'v-avatar');
        const { sizeClasses, sizeStyles } = useSize(props, 'v-avatar');
        provideSubDefaults();
        return () =>
            h(
                props.tag as string,
                {
                    class: [
                        'v-avatar',
                        { 'v-avatar--start': props.start, 'v-avatar--end': props.end },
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
                                      defaults: { VImg: { cover: true, src: props.image }, VIcon: { icon: props.icon } }
                                  },
                                  { default: () => [slots.default!()] }
                              ),
                        genOverlays(false, 'v-avatar')
                    ]
                }
            );
    }
});
</script>
