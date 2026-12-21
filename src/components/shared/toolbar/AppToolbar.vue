<script lang="ts">
/**
 * Barre d'outils (`v-toolbar`), maison (sortie de Vuetify, phase 3) : reprise de `VToolbar` et `VToolbarTitle` de
 * Vuetify 3.12.8 (licence MIT), mêmes classes, hauteur selon la densité, titre, extension, et défaut `VBtn`
 * (variante `text`) fourni au contenu. Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VToolbar/VToolbar.css';
import AppImage from '@/components/shared/image/AppImage.vue';
import { computed, defineComponent, h, shallowRef, type PropType } from 'vue';
import { asProp, provideDefaults, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { ExpandTransition } from '@/components/shared/kit/expandTransition';
import {
    borderProps,
    componentProps,
    convertToUnit,
    elevationProps,
    locationProps,
    roundedProps,
    useBackgroundColor,
    useBorder,
    useElevation,
    useLocation,
    useRounded
} from '@/components/shared/kit/styling';
import { provideTheme, themeProps, useRtl } from '@/components/shared/kit/theme';

type ToolbarDensity = null | 'prominent' | 'default' | 'comfortable' | 'compact';
const ALLOWED_DENSITIES = [null, 'prominent', 'default', 'comfortable', 'compact'];
const tagProp = (tag: string) => ({ tag: { type: [String, Object, Function] as PropType<string | object>, default: tag } });

const KitToolbarTitle = defineComponent({
    name: 'KitToolbarTitle',
    props: { text: String, ...componentProps, ...tagProp('div'), ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VToolbarTitle');
        provideSubDefaults();
        return () => {
            const hasText = !!(slots.default || slots.text || props.text);
            return h(
                props.tag as string,
                { class: ['v-toolbar-title', props.class], style: props.style },
                {
                    default: () => [
                        hasText &&
                            h('div', { class: 'v-toolbar-title__placeholder' }, [slots.text ? slots.text() : props.text, slots.default?.()])
                    ]
                }
            );
        };
    }
});

export default defineComponent({
    name: 'AppToolbar',
    props: {
        absolute: Boolean,
        collapse: Boolean,
        collapsePosition: { type: String, default: 'start' },
        color: String,
        density: {
            type: String as PropType<ToolbarDensity>,
            default: 'default',
            validator: (v: unknown) => ALLOWED_DENSITIES.includes(v as string)
        },
        extended: { type: Boolean, default: null },
        extensionHeight: { type: [Number, String], default: 48 },
        flat: Boolean,
        floating: Boolean,
        height: { type: [Number, String], default: 64 },
        image: String,
        title: String,
        ...borderProps,
        ...componentProps,
        ...elevationProps,
        ...locationProps(),
        ...roundedProps,
        ...tagProp('header'),
        ...themeProps,
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VToolbar');
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.color);
        const { borderClasses } = useBorder(props, 'v-toolbar');
        const { elevationClasses } = useElevation(props);
        const { locationStyles } = useLocation(props);
        const { roundedClasses } = useRounded(props, 'v-toolbar');
        const { themeClasses } = provideTheme(props);
        const { rtlClasses } = useRtl();
        const isExtended = shallowRef(props.extended === null ? !!slots.extension?.() : props.extended);
        const contentHeight = computed(() =>
            parseInt(
                String(
                    Number(props.height) +
                        (props.density === 'prominent' ? Number(props.height) : 0) -
                        (props.density === 'comfortable' ? 8 : 0) -
                        (props.density === 'compact' ? 16 : 0)
                ),
                10
            )
        );
        const extensionHeight = computed(() =>
            isExtended.value
                ? parseInt(
                      String(
                          Number(props.extensionHeight) +
                              (props.density === 'prominent' ? Number(props.extensionHeight) : 0) -
                              (props.density === 'comfortable' ? 4 : 0) -
                              (props.density === 'compact' ? 8 : 0)
                      ),
                      10
                  )
                : 0
        );
        provideDefaults({ VBtn: { variant: 'text' } });
        provideSubDefaults();

        return () => {
            const hasTitle = !!(props.title || slots.title);
            const hasImage = !!(slots.image || props.image);
            const extension = slots.extension?.();
            isExtended.value = props.extended === null ? !!extension : props.extended;
            return h(
                props.tag as string,
                {
                    class: [
                        'v-toolbar',
                        `v-toolbar--collapse-${props.collapsePosition}`,
                        {
                            'v-toolbar--absolute': props.absolute,
                            'v-toolbar--collapse': props.collapse,
                            'v-toolbar--flat': props.flat,
                            'v-toolbar--floating': props.floating,
                            [`v-toolbar--density-${props.density}`]: true
                        },
                        backgroundColorClasses.value,
                        borderClasses.value,
                        elevationClasses.value,
                        roundedClasses.value,
                        themeClasses.value,
                        rtlClasses.value,
                        props.class
                    ],
                    style: [backgroundColorStyles.value, locationStyles.value, props.style]
                },
                {
                    default: () => [
                        hasImage &&
                            h('div', { key: 'image', class: 'v-toolbar__image' }, [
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
                            KitDefaultsProvider,
                            { defaults: { VTabs: { height: convertToUnit(contentHeight.value) } } },
                            {
                                default: () => [
                                    h('div', { class: 'v-toolbar__content', style: { height: convertToUnit(contentHeight.value) } }, [
                                        slots.prepend && h('div', { class: 'v-toolbar__prepend' }, [slots.prepend?.()]),
                                        hasTitle && h(KitToolbarTitle, { key: 'title', text: props.title }, { text: slots.title }),
                                        slots.default?.(),
                                        slots.append && h('div', { class: 'v-toolbar__append' }, [slots.append?.()])
                                    ])
                                ]
                            }
                        ),
                        h(
                            KitDefaultsProvider,
                            { defaults: { VTabs: { height: convertToUnit(extensionHeight.value) } } },
                            {
                                default: () => [
                                    h(ExpandTransition, null, {
                                        default: () => [
                                            isExtended.value &&
                                                h(
                                                    'div',
                                                    {
                                                        class: 'v-toolbar__extension',
                                                        style: { height: convertToUnit(extensionHeight.value) }
                                                    },
                                                    [extension]
                                                )
                                        ]
                                    })
                                ]
                            }
                        )
                    ]
                }
            );
        };
    }
});
</script>
