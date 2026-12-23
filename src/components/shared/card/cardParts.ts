import { defineComponent, Fragment, h, toDisplayString, type PropType } from 'vue';
import AppAvatar from '@/components/shared/avatar/AppAvatar.vue';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import { IconValueProp } from '@/components/shared/icon/iconComponents';
import { asProp, provideDefaults, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { componentProps, densityProps } from '@/components/shared/kit/styling';

/**
 * Parties de la carte maison : reprise de `VCardItem`, `VCardTitle`, `VCardSubtitle`,
 * `VCardText` et `VCardActions` de Vuetify 3.12.8 (licence MIT). Styles : `card.css`, chargé par `AppCard`.
 */

const tagProp = (tag = 'div') => ({ tag: { type: [String, Object, Function] as PropType<string | object>, default: tag } });

export const KitCardTitle = defineComponent({
    name: 'KitCardTitle',
    props: { ...tagProp(), ...componentProps, ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitCardTitle');
        provideSubDefaults();
        return () => h(props.tag as string, { class: ['app-card-title', props.class], style: props.style }, slots.default?.());
    }
});

export const KitCardSubtitle = defineComponent({
    name: 'KitCardSubtitle',
    props: { opacity: [Number, String], ...componentProps, ...tagProp(), ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitCardSubtitle');
        provideSubDefaults();
        return () =>
            h(
                props.tag as string,
                { class: ['app-card-subtitle', props.class], style: [{ '--app-card-subtitle-opacity': props.opacity }, props.style] },
                slots
            );
    }
});

/** Texte de carte : `KitCardText` dans la carte, `AppCardText` pour les pages (même composant). */
export const defineCardText = (name: string) =>
    defineComponent({
        name,
        props: { opacity: [Number, String], ...componentProps, ...tagProp(), ...asProp },
        setup(rawProps, { slots }) {
            const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppCardText');
            provideSubDefaults();
            return () =>
                h(
                    props.tag as string,
                    { class: ['app-card-text', props.class], style: [{ '--app-card-text-opacity': props.opacity }, props.style] },
                    slots
                );
        }
    });

export const KitCardText = defineCardText('KitCardText');

export const KitCardActions = defineComponent({
    name: 'KitCardActions',
    props: { ...componentProps, ...tagProp(), ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitCardActions');
        provideDefaults({ AppButton: { slim: true, variant: 'text' } });
        provideSubDefaults();
        return () => h(props.tag as string, { class: ['app-card-actions', props.class], style: props.style }, slots);
    }
});

export const KitCardItem = defineComponent({
    name: 'KitCardItem',
    props: {
        appendAvatar: String,
        appendIcon: IconValueProp,
        prependAvatar: String,
        prependIcon: IconValueProp,
        subtitle: { type: [String, Number, Boolean], default: undefined },
        title: { type: [String, Number, Boolean], default: undefined },
        ...componentProps,
        ...densityProps(),
        ...tagProp(),
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitCardItem');
        provideSubDefaults();
        return () => {
            const hasPrependMedia = !!(props.prependAvatar || props.prependIcon);
            const hasPrepend = !!(hasPrependMedia || slots.prepend);
            const hasAppendMedia = !!(props.appendAvatar || props.appendIcon);
            const hasAppend = !!(hasAppendMedia || slots.append);
            const hasTitle = !!(props.title != null || slots.title);
            const hasSubtitle = !!(props.subtitle != null || slots.subtitle);
            return h(
                props.tag as string,
                { class: ['app-card-item', props.class], style: props.style },
                {
                    default: () => [
                        hasPrepend &&
                            h('div', { key: 'prepend', class: 'app-card-item__prepend' }, [
                                !slots.prepend
                                    ? h(Fragment, null, [
                                          props.prependAvatar &&
                                              h(AppAvatar, { key: 'prepend-avatar', density: props.density, image: props.prependAvatar }),
                                          props.prependIcon &&
                                              h(AppIcon, { key: 'prepend-icon', density: props.density, icon: props.prependIcon })
                                      ])
                                    : h(
                                          KitDefaultsProvider,
                                          {
                                              key: 'prepend-defaults',
                                              disabled: !hasPrependMedia,
                                              defaults: {
                                                  AppAvatar: { density: props.density, image: props.prependAvatar },
                                                  AppIcon: { density: props.density, icon: props.prependIcon }
                                              }
                                          },
                                          slots.prepend
                                      )
                            ]),
                        h('div', { class: 'app-card-item__content' }, [
                            hasTitle &&
                                h(KitCardTitle, { key: 'title' }, { default: () => [slots.title?.() ?? toDisplayString(props.title)] }),
                            hasSubtitle &&
                                h(
                                    KitCardSubtitle,
                                    { key: 'subtitle' },
                                    { default: () => [slots.subtitle?.() ?? toDisplayString(props.subtitle)] }
                                ),
                            slots.default?.()
                        ]),
                        hasAppend &&
                            h('div', { key: 'append', class: 'app-card-item__append' }, [
                                !slots.append
                                    ? h(Fragment, null, [
                                          props.appendIcon &&
                                              h(AppIcon, { key: 'append-icon', density: props.density, icon: props.appendIcon }),
                                          props.appendAvatar &&
                                              h(AppAvatar, { key: 'append-avatar', density: props.density, image: props.appendAvatar })
                                      ])
                                    : h(
                                          KitDefaultsProvider,
                                          {
                                              key: 'append-defaults',
                                              disabled: !hasAppendMedia,
                                              defaults: {
                                                  AppAvatar: { density: props.density, image: props.appendAvatar },
                                                  AppIcon: { density: props.density, icon: props.appendIcon }
                                              }
                                          },
                                          slots.append
                                      )
                            ])
                    ]
                }
            );
        };
    }
});
