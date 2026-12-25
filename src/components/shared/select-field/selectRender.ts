import AppAvatar from '@/components/shared/avatar/AppAvatar.vue';
import KitCheckboxBtn from '@/components/shared/checkbox/KitCheckboxBtn';
import KitChip, { KIT_CHIP_KEYS } from '@/components/shared/chip/KitChip';
import AppDivider from '@/components/shared/divider/AppDivider.vue';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import AppList from '@/components/shared/list/AppList.vue';
import AppListItem from '@/components/shared/list/AppListItem.vue';
import KitListSubheader from '@/components/shared/list/KitListSubheader';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';
import AppVirtualScroll from '@/components/shared/virtual-scroll/AppVirtualScroll.vue';
import { Comment, Fragment, h, isVNode, mergeProps, type Ref, type Slots, type VNode, type VNodeArrayChildren, type VNodeChild } from 'vue';
import type { IconValue } from '@/components/shared/icon/iconComponents';
import type { useInputIcon } from '@/components/shared/input/inputIcon';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { filterProps } from '@/components/shared/kit/inputHelpers';
import type { ListItem } from './listItems';
import type { ListRef, VirtualScrollRef } from './selectBehavior';

/**
 * Rendus communs de la liste de choix et de l'autocomplétion : contenu du menu, valeurs
 * choisies (texte ou puces) et flèche du champ. Reprise de `VSelect` et `VAutocomplete` de Vuetify 3.12.8 (licence MIT),
 * dont le rendu ne diffère que par le nom des classes (`name`).
 */
type Attrs = Record<string, unknown>;

interface MenuContentOptions {
    name: string;
    slots: Slots;
    props: { multiple?: boolean; hideSelected?: boolean; hideNoData?: boolean };
    /** Refs des trois zones du menu et du défilement virtuel. */
    refs: {
        header: Ref<HTMLElement | undefined>;
        list: Ref<ListRef | undefined>;
        footer: Ref<HTMLElement | undefined>;
        virtualScroll: Ref<VirtualScrollRef | undefined>;
    };
    items: ListItem[];
    noDataText: string;
    menuSlotProps: Attrs;
    sheetAttrs: Attrs;
    listAttrs: Attrs;
    itemAttrs?: (item: ListItem) => Attrs;
    /** Avatar et icône d'un élément (par défaut : ses props telles quelles). */
    mediaProps?: (item: ListItem) => { prependAvatar?: string; prependIcon?: IconValue };
    itemTitle: (item: ListItem) => VNodeChild;
    onSelect: (item: ListItem) => void;
}

export function renderMenuContent(o: MenuContentOptions): VNode {
    const { slots, props, items, refs } = o;
    const hasList = !!(!props.hideNoData || items.length || slots['prepend-item'] || slots['append-item'] || slots['no-data']);

    const renderItem = ({ item, index, itemRef }: { item: ListItem; index: number; itemRef: Ref }): VNodeChild => {
        if (item.type === 'divider') {
            return slots.divider?.({ props: item.raw, index }) ?? h(AppDivider, mergeProps(item.props, { key: `divider-${index}` }));
        }
        if (item.type === 'subheader') {
            return (
                slots.subheader?.({ props: item.raw, index }) ?? h(KitListSubheader, mergeProps(item.props, { key: `subheader-${index}` }))
            );
        }
        const itemProps = mergeProps(item.props, {
            ref: itemRef,
            key: item.value as PropertyKey,
            ...o.itemAttrs?.(item),
            onClick: () => o.onSelect(item),
            'aria-posinset': index + 1,
            'aria-setsize': items.length
        });
        const media = o.mediaProps?.(item) ?? item.props;
        return (
            slots.item?.({ item, index, props: itemProps }) ??
            h(AppListItem, mergeProps(itemProps, { role: 'option' }), {
                prepend: ({ isSelected }: { isSelected: boolean }) =>
                    h(Fragment, null, [
                        props.multiple && !props.hideSelected
                            ? h(KitCheckboxBtn, {
                                  key: item.value as PropertyKey,
                                  modelValue: isSelected,
                                  ripple: false,
                                  // Décor de l'option, qui porte déjà le choix : hors du clavier, des lecteurs d'écran et du clic.
                                  inert: true,
                                  onClick: (event: Event) => event.preventDefault()
                              } as Attrs)
                            : undefined,
                        media.prependAvatar && h(AppAvatar, { image: media.prependAvatar }),
                        media.prependIcon && h(AppIcon, { icon: media.prependIcon })
                    ] as VNodeArrayChildren),
                title: () => o.itemTitle(item)
            })
        );
    };

    return h(AppSheet, o.sheetAttrs, {
        default: () => [
            slots['menu-header'] && h('header', { ref: refs.header }, [slots['menu-header'](o.menuSlotProps)]),
            hasList &&
                h(
                    AppList,
                    mergeProps({ key: `${o.name.slice(2)}-list`, ref: refs.list, tabindex: '-1', selectable: !!items.length }, o.listAttrs),
                    {
                        default: () => [
                            slots['prepend-item']?.(),
                            !items.length &&
                                !props.hideNoData &&
                                (slots['no-data']?.() ?? h(AppListItem, { key: 'no-data', title: o.noDataText })),
                            h(
                                AppVirtualScroll,
                                { ref: refs.virtualScroll, renderless: true, items, itemKey: 'value' },
                                { default: renderItem }
                            ),
                            slots['append-item']?.()
                        ]
                    }
                ),
            slots['menu-footer'] && h('footer', { ref: refs.footer }, [slots['menu-footer'](o.menuSlotProps)])
        ]
    });
}

/** `null` si un slot ne rend rien (commentaires seulement). */
function ensureValidVNode(vnodes: VNodeArrayChildren): VNodeArrayChildren | null {
    return vnodes.some((child) => {
        if (!isVNode(child)) return true;
        if (child.type === Comment) return false;
        return child.type !== Fragment || !!ensureValidVNode(child.children as VNodeArrayChildren);
    })
        ? vnodes
        : null;
}

interface SelectionsOptions {
    name: string;
    slots: Slots;
    items: ListItem[];
    multiple?: boolean;
    hasChips: boolean;
    closableChips: boolean;
    onRemove: (item: ListItem) => void;
    /** Classe et style d'une valeur (celle que désigne le clavier). */
    itemAttrs?: (index: number) => Attrs;
}

/** Valeurs choisies, affichées dans le champ. */
export function renderSelections(o: SelectionsOptions): VNodeArrayChildren {
    const { slots, items, hasChips } = o;
    return items.map((item, index) => {
        function onChipClose(e: Event) {
            e.stopPropagation();
            e.preventDefault();
            o.onRemove(item);
        }
        const slotProps = mergeProps(filterProps(item.props, KIT_CHIP_KEYS), {
            'onClick:close': onChipClose,
            onKeydown(e: KeyboardEvent) {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                e.stopPropagation();
                onChipClose(e);
            },
            onMousedown(e: MouseEvent) {
                e.preventDefault();
                e.stopPropagation();
            },
            modelValue: true,
            'onUpdate:modelValue': undefined
        } as Attrs);
        const slot = hasChips ? slots.chip : slots.selection;
        const slotContent = slot ? ensureValidVNode(slot(hasChips ? { item, index, props: slotProps } : { item, index })) : undefined;
        if (slot && !slotContent) return undefined;
        const content = hasChips
            ? !slots.chip
                ? h(
                      KitChip,
                      mergeProps(
                          { key: 'chip', closable: o.closableChips, size: 'small', text: item.title, disabled: item.props.disabled },
                          slotProps
                      )
                  )
                : h(
                      KitDefaultsProvider,
                      { key: 'chip-defaults', defaults: { KitChip: { closable: o.closableChips, size: 'small', text: item.title } } },
                      { default: () => [slotContent] }
                  )
            : (slotContent ??
              h('span', { class: `${o.name}__selection-text` }, [
                  item.title,
                  o.multiple && index < items.length - 1 && h('span', { class: `${o.name}__selection-comma` }, [','])
              ]));
        return h('div', mergeProps({ key: item.value as PropertyKey, class: `${o.name}__selection` }, o.itemAttrs?.(index) ?? {}), [
            content
        ]);
    });
}

interface MenuIconOptions {
    name: string;
    slots: Slots;
    props: { menuIcon?: IconValue; appendInnerIcon?: IconValue };
    color?: string;
    iconAttrs?: Attrs;
    InputIcon: ReturnType<typeof useInputIcon>['InputIcon'];
}

/** Slot `append-inner` du champ : contenu de la page, flèche du menu, icône après. */
export function renderMenuIcon(o: MenuIconOptions, args: [{ iconColor: Ref<string | undefined> }, ...unknown[]]): VNode {
    return h(Fragment, null, [
        o.slots['append-inner']?.(...args),
        o.props.menuIcon
            ? h(
                  AppIcon,
                  mergeProps({ class: `${o.name}__menu-icon`, color: o.color, icon: o.props.menuIcon } as Attrs, o.iconAttrs ?? {}, {
                      'aria-hidden': true
                  })
              )
            : undefined,
        o.props.appendInnerIcon && h(o.InputIcon, { key: 'append-icon', name: 'appendInner', color: args[0].iconColor.value })
    ] as VNodeArrayChildren);
}
