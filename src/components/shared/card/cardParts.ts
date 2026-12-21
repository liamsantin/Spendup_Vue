import { defineComponent, Fragment, h, toDisplayString, type PropType } from 'vue';
import AppAvatar from '@/components/shared/avatar/AppAvatar.vue';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import { IconValueProp } from '@/components/shared/icon/iconComponents';
import { asProp, provideDefaults, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { componentProps, densityProps } from '@/components/shared/kit/styling';

/**
 * Parties de la carte maison (sortie de Vuetify, phase 3) : reprise de `VCardItem`, `VCardTitle`, `VCardSubtitle`,
 * `VCardText` et `VCardActions` de Vuetify 3.12.8 (licence MIT). Styles : `VCard.css`, chargé par `AppCard`.
 */

const tagProp = (tag = 'div') => ({ tag: { type: [String, Object, Function] as PropType<string | object>, default: tag } });

export const KitCardTitle = defineComponent({
    name: 'KitCardTitle',
    props: { ...tagProp(), ...componentProps, ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VCardTitle');
        provideSubDefaults();
        return () => h(props.tag as string, { class: ['v-card-title', props.class], style: props.style }, slots.default?.());
    }
});

export const KitCardSubtitle = defineComponent({
    name: 'KitCardSubtitle',
    props: { opacity: [Number, String], ...componentProps, ...tagProp(), ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VCardSubtitle');
        provideSubDefaults();
        return () =>
            h(
                props.tag as string,
                { class: ['v-card-subtitle', props.class], style: [{ '--v-card-subtitle-opacity': props.opacity }, props.style] },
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
            const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VCardText');
            provideSubDefaults();
            return () =>
                h(
                    props.tag as string,
                    { class: ['v-card-text', props.class], style: [{ '--v-card-text-opacity': props.opacity }, props.style] },
                    slots
                );
        }
    });

export const KitCardText = defineCardText('KitCardText');

export const KitCardActions = defineComponent({
    name: 'KitCardActions',
    props: { ...componentProps, ...tagProp(), ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VCardActions');
        provideDefaults({ VBtn: { slim: true, variant: 'text' } });
        provideSubDefaults();
        return () => h(props.tag as string, { class: ['v-card-actions', props.class], style: props.style }, slots);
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
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VCardItem');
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
                { class: ['v-card-item', props.class], style: props.style },
                {
                    default: () => [
                        hasPrepend &&
                            h('div', { key: 'prepend', class: 'v-card-item__prepend' }, [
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
                                                  VAvatar: { density: props.density, image: props.prependAvatar },
                                                  VIcon: { density: props.density, icon: props.prependIcon }
                                              }
                                          },
                                          slots.prepend
                                      )
                            ]),
                        h('div', { class: 'v-card-item__content' }, [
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
                            h('div', { key: 'append', class: 'v-card-item__append' }, [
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
                                                  VAvatar: { density: props.density, image: props.appendAvatar },
                                                  VIcon: { density: props.density, icon: props.appendIcon }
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
