import '@/scss/components/chip.css';
// Styles des éléments contenus : avatar (icône, image).
import AppAvatar from '@/components/shared/avatar/AppAvatar.vue';
import '@/scss/components/slide-group.css';
import { vRipple } from '@/components/shared/kit/ripple';
import {
    computed,
    defineComponent,
    Fragment,
    h,
    mergeProps,
    toDisplayString,
    toRef,
    vShow,
    watch,
    withDirectives,
    type PropType
} from 'vue';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import { IconValueProp } from '@/components/shared/icon/iconComponents';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { ExpandXTransition } from '@/components/shared/kit/expandTransition';
import { groupItemProps, useGroupItem } from '@/components/shared/kit/group';
import { forwardedKeys } from '@/components/shared/kit/inputHelpers';
import { routerProps, useLink } from '@/components/shared/kit/link';
import { useProxiedModel } from '@/components/shared/kit/observers';
import {
    borderProps,
    componentProps,
    densityProps,
    elevationProps,
    genOverlays,
    roundedProps,
    sizeProps,
    useBorder,
    useDensity,
    useElevation,
    useRounded,
    useSize,
    useVariant,
    variantProps,
    type Variant
} from '@/components/shared/kit/styling';
import { provideTheme, themeProps, useLocale } from '@/components/shared/kit/theme';

/**
 * Puce maison : reprise de `VChip` de Vuetify 3.12.8 (licence MIT), même DOM,
 * filtre (groupe de puces), média avant / après, bouton de fermeture et onde. Rendue par `AppChip` et les onglets.
 */

const CHIP_GROUP_SYMBOL = Symbol.for('app:kit-chip-group');
const SLIDE_GROUP_SYMBOL = Symbol.for('app:kit-slide-group');

type EventHandler = ((e: MouseEvent | KeyboardEvent) => void) | ((e: MouseEvent | KeyboardEvent) => void)[];

export const kitChipProps = {
    activeClass: String,
    appendAvatar: String,
    appendIcon: IconValueProp,
    baseColor: String,
    closable: Boolean,
    closeIcon: { type: IconValueProp, default: '$delete' },
    closeLabel: { type: String, default: '$ui.close' },
    draggable: Boolean,
    filter: Boolean,
    filterIcon: { type: IconValueProp, default: '$complete' },
    label: Boolean,
    link: { type: Boolean, default: undefined },
    pill: Boolean,
    prependAvatar: String,
    prependIcon: IconValueProp,
    ripple: { type: [Boolean, Object] as PropType<boolean | { class?: string }>, default: true },
    text: { type: [String, Number, Boolean], default: undefined },
    modelValue: { type: Boolean, default: true },
    onClick: [Function, Array] as PropType<EventHandler>,
    onClickOnce: [Function, Array] as PropType<EventHandler>,
    ...borderProps,
    ...componentProps,
    ...densityProps(),
    ...elevationProps,
    ...groupItemProps,
    ...roundedProps,
    ...routerProps,
    ...sizeProps(),
    tag: { type: [String, Object, Function] as PropType<string | object>, default: 'span' },
    ...themeProps,
    ...variantProps('tonal')
};

/** Props qu'un élément de liste donne à sa puce. */
export const KIT_CHIP_KEYS = forwardedKeys(kitChipProps);

export default defineComponent({
    name: 'KitChip',
    props: { ...kitChipProps, ...asProp },
    emits: ['click:close', 'update:modelValue', 'group:selected', 'click'],
    setup(rawProps, { attrs, emit, slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitChip');
        const { t } = useLocale();
        const { borderClasses } = useBorder(props, 'kit-chip');
        const { densityClasses } = useDensity(props, 'kit-chip');
        const { elevationClasses } = useElevation(props);
        const { roundedClasses } = useRounded(props, 'kit-chip');
        const { sizeClasses } = useSize(props, 'kit-chip');
        const { themeClasses } = provideTheme(props);
        const isActive = useProxiedModel<boolean>(props, 'modelValue');
        const group = useGroupItem(props, CHIP_GROUP_SYMBOL, false);
        const slideGroup = useGroupItem(props, SLIDE_GROUP_SYMBOL, false);
        const link = useLink(props, attrs);
        const isLink = toRef(() => props.link !== false && link.isLink.value);
        const isClickable = computed(() => !props.disabled && props.link !== false && (!!group || props.link || link.isClickable.value));
        const closeProps = toRef(() => ({
            'aria-label': t(props.closeLabel),
            disabled: props.disabled,
            onClick(e: MouseEvent) {
                e.preventDefault();
                e.stopPropagation();
                isActive.value = false;
                emit('click:close', e);
            }
        }));
        watch(isActive, (val) => {
            if (val) {
                group?.register();
                slideGroup?.register();
            } else {
                group?.unregister();
                slideGroup?.unregister();
            }
        });
        const { colorClasses, colorStyles, variantClasses } = useVariant(() => {
            const showColor = !group || group.isSelected.value;
            return {
                color: showColor ? (props.color ?? props.baseColor) : props.baseColor,
                variant: props.variant as Variant
            };
        }, 'kit-chip');

        function onClick(e: MouseEvent | KeyboardEvent) {
            emit('click', e);
            if (!isClickable.value) return;
            link.navigate.value?.(e as MouseEvent);
            group?.toggle();
        }

        function onKeyDown(e: KeyboardEvent) {
            // Touche sur la croix : c'est elle qui répond.
            if (e.target !== e.currentTarget) return;
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick(e);
            }
        }
        provideSubDefaults();

        return () => {
            const Tag = link.isLink.value ? 'a' : props.tag;
            const hasAppendMedia = !!(props.appendIcon || props.appendAvatar);
            const hasAppend = !!(hasAppendMedia || slots.append);
            const hasClose = !!(slots.close || props.closable);
            const hasFilter = !!(slots.filter || props.filter) && group;
            const hasPrependMedia = !!(props.prependIcon || props.prependAvatar);
            const hasPrepend = !!(hasPrependMedia || slots.prepend);
            return (
                isActive.value &&
                withDirectives(
                    h(
                        Tag as string,
                        mergeProps(link.linkProps, {
                            class: [
                                'kit-chip',
                                {
                                    'kit-chip--disabled': props.disabled,
                                    'kit-chip--label': props.label,
                                    'kit-chip--link': isClickable.value,
                                    'kit-chip--filter': hasFilter,
                                    'kit-chip--pill': props.pill,
                                    [`${props.activeClass}`]: props.activeClass && link.isActive?.value
                                },
                                themeClasses.value,
                                borderClasses.value,
                                colorClasses.value,
                                densityClasses.value,
                                elevationClasses.value,
                                roundedClasses.value,
                                sizeClasses.value,
                                variantClasses.value,
                                group?.selectedClass.value,
                                props.class
                            ],
                            style: [colorStyles.value, props.style],
                            disabled: props.disabled || undefined,
                            draggable: props.draggable,
                            tabindex: isClickable.value ? 0 : undefined,
                            onClick,
                            onKeydown: isClickable.value && !isLink.value && onKeyDown
                        }),
                        {
                            default: () => [
                                genOverlays(isClickable.value, 'kit-chip'),
                                hasFilter &&
                                    h(
                                        ExpandXTransition,
                                        { key: 'filter' },
                                        {
                                            default: () => [
                                                withDirectives(
                                                    h('div', { class: 'kit-chip__filter' }, [
                                                        !slots.filter
                                                            ? h(AppIcon, { key: 'filter-icon', icon: props.filterIcon })
                                                            : h(
                                                                  KitDefaultsProvider,
                                                                  {
                                                                      key: 'filter-defaults',
                                                                      disabled: !props.filterIcon,
                                                                      defaults: { AppIcon: { icon: props.filterIcon } }
                                                                  },
                                                                  slots.filter
                                                              )
                                                    ]),
                                                    [[vShow, group!.isSelected.value]]
                                                )
                                            ]
                                        }
                                    ),
                                hasPrepend &&
                                    h('div', { key: 'prepend', class: 'kit-chip__prepend' }, [
                                        !slots.prepend
                                            ? h(Fragment, null, [
                                                  props.prependIcon &&
                                                      h(AppIcon, { key: 'prepend-icon', icon: props.prependIcon, start: true }),
                                                  props.prependAvatar &&
                                                      h(AppAvatar, { key: 'prepend-avatar', image: props.prependAvatar, start: true })
                                              ])
                                            : h(
                                                  KitDefaultsProvider,
                                                  {
                                                      key: 'prepend-defaults',
                                                      disabled: !hasPrependMedia,
                                                      defaults: {
                                                          AppAvatar: { image: props.prependAvatar, start: true },
                                                          AppIcon: { icon: props.prependIcon, start: true }
                                                      }
                                                  },
                                                  slots.prepend
                                              )
                                    ]),
                                h('div', { class: 'kit-chip__content', 'data-no-activator': '' }, [
                                    slots.default?.({
                                        isSelected: group?.isSelected.value,
                                        selectedClass: group?.selectedClass.value,
                                        select: group?.select,
                                        toggle: group?.toggle,
                                        value: group?.value.value,
                                        disabled: props.disabled
                                    }) ?? toDisplayString(props.text)
                                ]),
                                hasAppend &&
                                    h('div', { key: 'append', class: 'kit-chip__append' }, [
                                        !slots.append
                                            ? h(Fragment, null, [
                                                  props.appendIcon && h(AppIcon, { key: 'append-icon', end: true, icon: props.appendIcon }),
                                                  props.appendAvatar &&
                                                      h(AppAvatar, { key: 'append-avatar', end: true, image: props.appendAvatar })
                                              ])
                                            : h(
                                                  KitDefaultsProvider,
                                                  {
                                                      key: 'append-defaults',
                                                      disabled: !hasAppendMedia,
                                                      defaults: {
                                                          AppAvatar: { end: true, image: props.appendAvatar },
                                                          AppIcon: { end: true, icon: props.appendIcon }
                                                      }
                                                  },
                                                  slots.append
                                              )
                                    ]),
                                hasClose &&
                                    h(
                                        'button',
                                        mergeProps(
                                            { key: 'close', class: 'kit-chip__close', type: 'button', 'data-testid': 'close-chip' },
                                            closeProps.value
                                        ),
                                        [
                                            !slots.close
                                                ? h(AppIcon, { key: 'close-icon', icon: props.closeIcon, size: 'x-small' })
                                                : h(
                                                      KitDefaultsProvider,
                                                      {
                                                          key: 'close-defaults',
                                                          defaults: { AppIcon: { icon: props.closeIcon, size: 'x-small' } }
                                                      },
                                                      slots.close
                                                  )
                                        ]
                                    )
                            ]
                        }
                    ),
                    [[vRipple, isClickable.value && props.ripple, null]]
                )
            );
        };
    }
});
