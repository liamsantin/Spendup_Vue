import { Fragment, h, shallowRef, watchEffect, type PropType, type Ref, type VNodeChild } from 'vue';
import { wrapInArray } from '@/components/shared/kit/inputHelpers';
import { getPropertyFromItem } from '@/components/shared/kit/itemProperty';
import { foldSearchText } from '@/utils/helpers/text-search';
import type { ListItem } from './listItems';

/**
 * Filtre d'une liste de choix ou d'une autocomplétion : reprise de `filter` de Vuetify
 * 3.12.8 (licence MIT) — recherche sans tenir compte des majuscules ni des accents, passages trouvés mis en évidence,
 * séparateurs et sous-titres gardés seulement s'il reste un élément après eux.
 */
type FilterMatch = boolean | number | [number, number] | [number, number][];
type FilterFunction = (value: string, query: string, item?: ListItem) => FilterMatch;
type Ranges = [number, number][] | undefined;
type Matches = Record<string, Ranges>;
type FilterMode = 'some' | 'every' | 'union' | 'intersection';

export const listFilterProps = {
    customFilter: Function as PropType<FilterFunction>,
    customKeyFilter: Object as PropType<Record<string, FilterFunction>>,
    filterKeys: { type: [Array, String] as PropType<string | string[]>, default: () => ['title'] },
    filterMode: { type: String as PropType<FilterMode>, default: 'intersection' },
    noFilter: Boolean
};

/** Sans majuscules ni accents, lettre par lettre : la longueur reste la même, les passages trouvés gardent leur place. */
function foldInPlace(text: string): string {
    return Array.from(text, (char) => {
        const folded = foldSearchText(char);
        return folded.length === char.length ? folded : char;
    }).join('');
}

const defaultFilter: FilterFunction = (value, query) => {
    if (value == null || query == null) return -1;
    if (!query.length) return 0;
    const text = foldInPlace(value.toString());
    const search = foldInPlace(query.toString());
    const result: [number, number][] = [];
    let idx = text.indexOf(search);
    while (~idx) {
        result.push([idx, idx + search.length]);
        idx = text.indexOf(search, idx + search.length);
    }
    return result.length ? result : -1;
};

function normaliseMatch(match: FilterMatch, query: string): Ranges {
    if (match == null || typeof match === 'boolean' || match === -1) return undefined;
    if (typeof match === 'number') return [[match, match + query.length]];
    if (Array.isArray(match[0])) return match as [number, number][];
    return [match as [number, number]];
}

interface FilterOptions {
    customFilter?: FilterFunction;
    customKeyFilter?: Record<string, FilterFunction>;
    filterKeys?: string | string[];
    filterMode?: FilterMode;
    noFilter?: boolean;
}

/** Correspondances d'un élément, ou `null` s'il est écarté. */
function matchItem(item: ListItem, query: string, options: FilterOptions): Matches | null {
    const customCount = Object.keys(options.customKeyFilter ?? {}).length;
    if ((!query && !customCount) || options.noFilter) return {};
    const filter = options.customFilter ?? defaultFilter;
    const keys = options.filterKeys ? wrapInArray(options.filterKeys) : Object.keys(item);
    const customMatches: Matches = {};
    const defaultMatches: Matches = {};
    for (const key of keys) {
        const value = getPropertyFromItem(item, key) as string;
        const keyFilter = options.customKeyFilter?.[key];
        const match = (keyFilter ?? filter)(value, query, item);
        if (match !== -1 && match !== false) {
            (keyFilter ? customMatches : defaultMatches)[key] = normaliseMatch(match, query);
        } else if (options.filterMode === 'every') {
            return null;
        }
    }
    const hasDefault = Object.keys(defaultMatches).length > 0;
    const customFound = Object.keys(customMatches).length;
    if (!hasDefault && !customFound) return null;
    if (options.filterMode === 'union' && customFound !== customCount && !hasDefault) return null;
    const hasOnlyCustomFilters = keys.length === customCount;
    if (
        options.filterMode === 'intersection' &&
        (customFound !== customCount || (!hasDefault && customCount > 0 && !hasOnlyCustomFilters))
    ) {
        return null;
    }
    return { ...defaultMatches, ...customMatches };
}

export function useFilter(props: FilterOptions, items: Readonly<Ref<ListItem[]>>, query: () => unknown) {
    const filteredItems = shallowRef<ListItem[]>([]);
    const filteredMatches = shallowRef(new Map<unknown, Matches>());
    watchEffect(() => {
        const raw = query();
        const search = typeof raw !== 'string' && typeof raw !== 'number' ? '' : String(raw);
        const isFiltering = (!!search || Object.keys(props.customKeyFilter ?? {}).length > 0) && !props.noFilter;
        const found: ListItem[] = [];
        const foundMatches = new Map<unknown, Matches>();
        // Séparateur et sous-titre en attente d'un élément trouvé après eux.
        let headings: ListItem[] = [];
        const keep = (item: ListItem, matches: Matches) => {
            found.push(item);
            foundMatches.set(item.value, matches);
        };
        for (const item of items.value) {
            if (isFiltering && item.type !== 'item') {
                if (headings.at(-1)?.type !== 'divider' || item.type !== 'subheader') headings = [];
                headings.push(item);
                continue;
            }
            const matches = matchItem(item, search, props);
            if (!matches) continue;
            headings.forEach((heading) => keep(heading, {}));
            headings = [];
            keep(item, matches);
        }
        filteredItems.value = found;
        filteredMatches.value = foundMatches;
    });
    return { filteredItems, getMatches: (item: ListItem) => filteredMatches.value.get(item.value) };
}

/** Texte découpé en passages trouvés (`__mask`) et non trouvés (`__unmask`). */
export function highlightResult(name: string, text: string, matches: Ranges): VNodeChild {
    if (matches == null || !matches.length) return text;
    return matches.map((match, i) => {
        const start = i === 0 ? 0 : matches[i - 1]![1];
        const result = [
            h('span', { class: `${name}__unmask` }, [text.slice(start, match[0])]),
            h('span', { class: `${name}__mask` }, [text.slice(match[0], match[1])])
        ];
        if (i === matches.length - 1) result.push(h('span', { class: `${name}__unmask` }, [text.slice(match[1])]));
        return h(Fragment, null, [result]);
    });
}
