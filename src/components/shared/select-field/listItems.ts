import { computed, shallowRef, watchEffect, type PropType } from 'vue';
import type { IconValue } from '@/components/shared/icon/iconComponents';
import { deepEqual } from '@/components/shared/kit/deepEqual';
import { omit } from '@/components/shared/kit/inputHelpers';
import { getPropertyFromItem, itemProperty, type ItemProperty } from '@/components/shared/kit/itemProperty';

/**
 * Éléments d'une liste de choix ou d'une autocomplétion (sortie de Vuetify, phase 4) : reprise de `list-items` de
 * Vuetify 3.12.8 (licence MIT) — titre, valeur et props lus dans les données, séparateurs et sous-titres, valeur du
 * champ retrouvée parmi les éléments. Les éléments imbriqués (`item-children`) n'ont pas de rendu dans ces deux champs.
 */
export interface ListItem {
    type: 'item' | 'divider' | 'subheader';
    title: string;
    value: unknown;
    props: { title: unknown; value: unknown; disabled?: boolean; prependAvatar?: string; prependIcon?: IconValue } & Record<
        string,
        unknown
    >;
    raw: unknown;
}

export type ValueComparator = (a: unknown, b: unknown) => boolean;

export const listItemsProps = {
    items: { type: Array as PropType<readonly unknown[]>, default: () => [] },
    itemTitle: itemProperty('title'),
    itemValue: itemProperty('value'),
    itemChildren: itemProperty(false, true),
    itemProps: itemProperty('props', true),
    itemType: itemProperty('type', true),
    returnObject: Boolean,
    valueComparator: Function as PropType<ValueComparator>
};

type ItemKeys = Record<'itemTitle' | 'itemValue' | 'itemProps' | 'itemType', ItemProperty>;

const itemTypes = new Set<unknown>(['item', 'divider', 'subheader']);

function transformItem(props: ItemKeys, item: unknown): ListItem {
    const title = getPropertyFromItem(item, props.itemTitle, item);
    const value = getPropertyFromItem(item, props.itemValue, title);
    let itemProps: unknown;
    if (props.itemProps === true) {
        if (typeof item === 'object' && item != null && !Array.isArray(item)) {
            itemProps = 'children' in item ? omit(item as Record<string, unknown>, ['children']) : item;
        }
    } else {
        itemProps = getPropertyFromItem(item, props.itemProps);
    }
    const type = getPropertyFromItem(item, props.itemType, 'item');
    const merged = { title, value, ...(itemProps as Record<string, unknown> | undefined) };
    return {
        type: (itemTypes.has(type) ? type : 'item') as ListItem['type'],
        title: String(merged.title ?? ''),
        value: merged.value,
        props: merged,
        raw: item
    };
}

function isKeyable(value: unknown): boolean {
    return value === null || ['string', 'number', 'boolean', 'bigint'].includes(typeof value);
}

export function useItems(props: ItemKeys & { items: readonly unknown[]; returnObject?: boolean; valueComparator?: ValueComparator }) {
    // Copie des réglages : pas d'accès réactif à chaque élément.
    const itemKeys = (): ItemKeys => ({
        itemTitle: props.itemTitle,
        itemValue: props.itemValue,
        itemProps: props.itemProps,
        itemType: props.itemType
    });
    const items = computed(() => {
        const keys = itemKeys();
        return props.items.map((item) => transformItem(keys, item));
    });
    const hasNullItem = computed(() => items.value.some((item) => item.value === null));
    const itemsMap = shallowRef(new Map<unknown, ListItem[]>());
    const keylessItems = shallowRef<ListItem[]>([]);
    watchEffect(() => {
        const map = new Map<unknown, ListItem[]>();
        const keyless: ListItem[] = [];
        for (const item of items.value) {
            if (!isKeyable(item.value)) {
                keyless.push(item);
                continue;
            }
            const values = map.get(item.value);
            if (values) values.push(item);
            else map.set(item.value, [item]);
        }
        itemsMap.value = map;
        keylessItems.value = keyless;
    });

    function transformIn(value: readonly unknown[]): ListItem[] {
        const map = itemsMap.value;
        const keys = itemKeys();
        const comparator = props.valueComparator;
        const found: ListItem[] = [];
        for (const v of value) {
            // `null` n'est un choix que si la liste le propose.
            if (!hasNullItem.value && v === null) continue;
            if (props.returnObject && typeof v === 'string') {
                found.push(transformItem(keys, v));
                continue;
            }
            const fastItems = map.get(v);
            if (comparator || !fastItems) {
                const isEqual = comparator ?? deepEqual;
                const match = (comparator ? items.value : keylessItems.value).find((item) => isEqual(v, item.value));
                // Valeur absente de la liste : affichée telle quelle.
                found.push(match ?? transformItem(keys, v));
                continue;
            }
            found.push(...fastItems);
        }
        return found;
    }
    function transformOut(value: readonly ListItem[]): unknown[] {
        return value.map((item) => (props.returnObject ? item.raw : item.value));
    }
    return { items, transformIn, transformOut };
}
