<script lang="ts">
/**
 * Carte (`v-card`), maison (sortie de Vuetify, phase 3) : reprise de `VCard` de Vuetify 3.12.8 (licence MIT), mêmes
 * classes, image, chargement, en-tête, texte, actions, voiles et onde. Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VCard/VCard.css';
// Ordre des styles de Vuetify : carte, avatar, icône, image, progression, onde.
import { KitCardActions, KitCardItem, KitCardText } from './cardParts';
import { defineComponent, h, mergeProps, shallowRef, watch, withDirectives, type PropType } from 'vue';
import { IconValueProp } from '@/components/shared/icon/iconComponents';
import AppImage from '@/components/shared/image/AppImage.vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { routerProps, useLink } from '@/components/shared/kit/link';
import { LoaderSlot, loaderProps, useLoader } from '@/components/shared/kit/loader';
import { vRipple } from '@/components/shared/kit/ripple';
import {
    borderProps,
    componentProps,
    convertToUnit,
    densityProps,
    dimensionProps,
    elevationProps,
    genOverlays,
    locationProps,
    positionProps,
    roundedProps,
    useBorder,
    useDensity,
    useDimension,
    useElevation,
    useLocation,
    usePosition,
    useRounded,
    useVariant,
    variantProps
} from '@/components/shared/kit/styling';
import { provideTheme, themeProps } from '@/components/shared/kit/theme';

export default defineComponent({
    name: 'AppCard',
    props: {
        appendAvatar: String,
        appendIcon: IconValueProp,
        disabled: Boolean,
        flat: Boolean,
        hover: Boolean,
        image: String,
        link: { type: Boolean, default: undefined },
        prependAvatar: String,
        prependIcon: IconValueProp,
        ripple: { type: [Boolean, Object] as PropType<boolean | { class?: string }>, default: true },
        subtitle: { type: [String, Number, Boolean], default: undefined },
        text: { type: [String, Number, Boolean], default: undefined },
        title: { type: [String, Number, Boolean], default: undefined },
        ...borderProps,
        ...componentProps,
        ...densityProps(),
        ...dimensionProps,
        ...elevationProps,
        ...loaderProps,
        ...locationProps(),
        ...positionProps,
        ...roundedProps,
        ...routerProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...themeProps,
        ...variantProps('elevated'),
        ...asProp
    },
    setup(rawProps, { attrs, slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VCard');
        const { themeClasses } = provideTheme(props);
        const { borderClasses } = useBorder(props, 'v-card');
        const { colorClasses, colorStyles, variantClasses } = useVariant(props, 'v-card');
        const { densityClasses } = useDensity(props, 'v-card');
        const { dimensionStyles } = useDimension(props);
        const { elevationClasses } = useElevation(props);
        const { loaderClasses } = useLoader(props, 'v-card');
        const { locationStyles } = useLocation(props);
        const { positionClasses } = usePosition(props, 'v-card');
        const { roundedClasses } = useRounded(props, 'v-card');
        const link = useLink(props, attrs);
        const loadingColor = shallowRef<string>();
        watch(
            () => props.loading,
            (val, old) => {
                loadingColor.value = !val && typeof old === 'string' ? old : typeof val === 'boolean' ? undefined : val;
            },
            { immediate: true }
        );
        provideSubDefaults();

        return () => {
            const isLink = props.link !== false && link.isLink.value;
            const isClickable = !props.disabled && props.link !== false && (props.link || link.isClickable.value);
            const Tag = isLink ? 'a' : props.tag;
            const hasTitle = !!(slots.title || props.title != null);
            const hasSubtitle = !!(slots.subtitle || props.subtitle != null);
            const hasHeader = hasTitle || hasSubtitle;
            const hasAppend = !!(slots.append || props.appendAvatar || props.appendIcon);
            const hasPrepend = !!(slots.prepend || props.prependAvatar || props.prependIcon);
            const hasImage = !!(slots.image || props.image);
            const hasCardItem = hasHeader || hasPrepend || hasAppend;
            const hasText = !!(slots.text || props.text != null);
            return withDirectives(
                h(
                    Tag as string,
                    mergeProps(link.linkProps, {
                        class: [
                            'v-card',
                            {
                                'v-card--disabled': props.disabled,
                                'v-card--flat': props.flat,
                                'v-card--hover': props.hover && !(props.disabled || props.flat),
                                'v-card--link': isClickable
                            },
                            themeClasses.value,
                            borderClasses.value,
                            colorClasses.value,
                            densityClasses.value,
                            elevationClasses.value,
                            loaderClasses.value,
                            positionClasses.value,
                            roundedClasses.value,
                            variantClasses.value,
                            props.class
                        ],
                        style: [
                            colorStyles.value,
                            dimensionStyles.value,
                            locationStyles.value,
                            { '--v-card-height': convertToUnit(props.height) },
                            props.style
                        ],
                        onClick: isClickable && link.navigate.value,
                        tabindex: props.disabled ? -1 : undefined
                    }),
                    {
                        default: () => [
                            hasImage &&
                                h('div', { key: 'image', class: 'v-card__image' }, [
                                    !slots.image
                                        ? h(AppImage, { key: 'image-img', cover: true, src: props.image })
                                        : h(
                                              KitDefaultsProvider,
                                              {
                                                  key: 'image-defaults',
                                                  disabled: !props.image,
                                                  defaults: { VImg: { cover: true, src: props.image } }
                                              },
                                              slots.image
                                          )
                                ]),
                            h(
                                LoaderSlot,
                                { name: 'v-card', active: !!props.loading, color: loadingColor.value },
                                { default: slots.loader }
                            ),
                            hasCardItem &&
                                h(
                                    KitCardItem,
                                    {
                                        key: 'item',
                                        prependAvatar: props.prependAvatar,
                                        prependIcon: props.prependIcon,
                                        title: props.title,
                                        subtitle: props.subtitle,
                                        appendAvatar: props.appendAvatar,
                                        appendIcon: props.appendIcon
                                    },
                                    {
                                        default: slots.item,
                                        prepend: slots.prepend,
                                        title: slots.title,
                                        subtitle: slots.subtitle,
                                        append: slots.append
                                    }
                                ),
                            hasText && h(KitCardText, { key: 'text' }, { default: () => [slots.text?.() ?? props.text] }),
                            slots.default?.(),
                            slots.actions && h(KitCardActions, null, { default: slots.actions }),
                            genOverlays(!!isClickable, 'v-card')
                        ]
                    }
                ),
                [[vRipple, isClickable && props.ripple]]
            );
        };
    }
});
</script>
