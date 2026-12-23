<script lang="ts">
/**
 * Barre d'outils (`app-toolbar`), maison : reprise de `VToolbar` et `VToolbarTitle` de
 * Vuetify 3.12.8 (licence MIT), même DOM, hauteur selon la densité, titre, extension, et défaut `AppButton`
 * (variante `text`) fourni au contenu. Usages : docs/components/composants-maison.md.
 */
import '@/scss/components/toolbar.css';
import AppImage from '@/components/shared/image/AppImage.vue';
import { computed, defineComponent, h, shallowRef } from 'vue';
import { asProp, provideDefaults, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { ExpandTransition } from '@/components/shared/kit/expandTransition';
import {
    componentProps,
    convertToUnit,
    tagProps,
    useBackgroundColor,
    useBorder,
    useElevation,
    useLocation,
    useRounded
} from '@/components/shared/kit/styling';
import { provideTheme, useRtl } from '@/components/shared/kit/theme';
import { toolbarProps } from './toolbarProps';

const KitToolbarTitle = defineComponent({
    name: 'KitToolbarTitle',
    props: { text: String, ...componentProps, ...tagProps(), ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitToolbarTitle');
        provideSubDefaults();
        return () => {
            const hasText = !!(slots.default || slots.text || props.text);
            return h(
                props.tag as string,
                { class: ['app-toolbar-title', props.class], style: props.style },
                {
                    default: () => [
                        hasText &&
                            h('div', { class: 'app-toolbar-title__placeholder' }, [
                                slots.text ? slots.text() : props.text,
                                slots.default?.()
                            ])
                    ]
                }
            );
        };
    }
});

export default defineComponent({
    name: 'AppToolbar',
    props: {
        ...toolbarProps,
        ...asProp
    },
    setup(rawProps, { slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppToolbar');
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.color);
        const { borderClasses } = useBorder(props, 'app-toolbar');
        const { elevationClasses } = useElevation(props);
        const { locationStyles } = useLocation(props);
        const { roundedClasses } = useRounded(props, 'app-toolbar');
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
        provideDefaults({ AppButton: { variant: 'text' } });
        expose({ contentHeight, extensionHeight });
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
                        'app-toolbar',
                        `app-toolbar--collapse-${props.collapsePosition}`,
                        {
                            'app-toolbar--absolute': props.absolute,
                            'app-toolbar--collapse': props.collapse,
                            'app-toolbar--flat': props.flat,
                            'app-toolbar--floating': props.floating,
                            [`app-toolbar--density-${props.density}`]: true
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
                            h('div', { key: 'image', class: 'app-toolbar__image' }, [
                                !slots.image
                                    ? h(AppImage, { key: 'image-img', cover: true, src: props.image })
                                    : h(
                                          KitDefaultsProvider,
                                          {
                                              key: 'image-defaults',
                                              disabled: !props.image,
                                              defaults: { AppImage: { cover: true, src: props.image } }
                                          },
                                          slots.image
                                      )
                            ]),
                        h(
                            KitDefaultsProvider,
                            { defaults: { KitTabs: { height: convertToUnit(contentHeight.value) } } },
                            {
                                default: () => [
                                    h('div', { class: 'app-toolbar__content', style: { height: convertToUnit(contentHeight.value) } }, [
                                        slots.prepend && h('div', { class: 'app-toolbar__prepend' }, [slots.prepend?.()]),
                                        hasTitle && h(KitToolbarTitle, { key: 'title', text: props.title }, { text: slots.title }),
                                        slots.default?.(),
                                        slots.append && h('div', { class: 'app-toolbar__append' }, [slots.append?.()])
                                    ])
                                ]
                            }
                        ),
                        h(
                            KitDefaultsProvider,
                            { defaults: { KitTabs: { height: convertToUnit(extensionHeight.value) } } },
                            {
                                default: () => [
                                    h(ExpandTransition, null, {
                                        default: () => [
                                            isExtended.value &&
                                                h(
                                                    'div',
                                                    {
                                                        class: 'app-toolbar__extension',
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
