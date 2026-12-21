import {
    computed,
    getCurrentInstance,
    inject,
    nextTick,
    onBeforeMount,
    onBeforeUnmount,
    provide,
    ref,
    shallowRef,
    toRaw,
    toRef,
    toValue,
    watch,
    type MaybeRefOrGetter,
    type PropType,
    type Ref
} from 'vue';
import { useProxiedModel } from './observers';

/**
 * Arborescence d'une liste (ouverture, sélection, activation) pour les composants maison (sortie de Vuetify, phase 3) :
 * reprise de `composables/nested` de Vuetify 3.12.8 (licence MIT) — `useNested`, `useNestedItem`, stratégies
 * d'ouverture, de sélection et d'activation. Même clé d'injection que Vuetify (`Symbol.for('vuetify:nested')`) : un
 * élément maison s'inscrit dans une liste de Vuetify, et inversement.
 */

type Id = unknown;
type SelectedValue = 'on' | 'off' | 'indeterminate';
type Children = Map<Id, Id[]>;
type Parents = Map<Id, Id>;

function wrapInArray<T>(v: T | T[] | null | undefined): T[] {
    return v == null ? [] : Array.isArray(v) ? v : [v];
}

/** `throttle` de Vuetify (premier appel immédiat, dernier différé). */
function throttle(fn: () => void, delay: number) {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let lastExec = 0;
    let throttling = false;
    let start = 0;
    function clear() {
        clearTimeout(timeoutId);
        throttling = false;
        start = 0;
    }
    return () => {
        clearTimeout(timeoutId);
        const now = Date.now();
        if (!start) start = now;
        const elapsed = now - Math.max(start, lastExec);
        function invoke() {
            lastExec = Date.now();
            timeoutId = setTimeout(clear, delay);
            fn();
        }
        if (!throttling) {
            throttling = true;
            invoke();
        } else if (elapsed >= delay) {
            invoke();
        } else {
            timeoutId = setTimeout(invoke, delay - elapsed);
        }
    };
}

// --- Stratégies d'activation ------------------------------------------------------------------------------------------

interface ActiveStrategy {
    activate: (data: { id: Id; value: boolean; activated: Set<Id>; children: Children; parents: Parents; event?: Event }) => Set<Id>;
    in: (v: unknown, children: Children, parents: Parents) => Set<Id>;
    out: (v: Set<Id>, children: Children, parents: Parents) => unknown;
}

const independentActiveStrategy = (mandatory?: boolean): ActiveStrategy => {
    const strategy: ActiveStrategy = {
        activate: ({ id, value, activated }) => {
            id = toRaw(id);
            if (mandatory && !value && activated.size === 1 && activated.has(id)) return activated;
            if (value) activated.add(id);
            else activated.delete(id);
            return activated;
        },
        in: (v, children, parents) => {
            let set = new Set<Id>();
            if (v != null) {
                for (const id of wrapInArray(v)) {
                    set = strategy.activate({ id, value: true, activated: new Set(set), children, parents });
                }
            }
            return set;
        },
        out: (v) => Array.from(v)
    };
    return strategy;
};

const independentSingleActiveStrategy = (mandatory?: boolean): ActiveStrategy => {
    const parentStrategy = independentActiveStrategy(mandatory);
    return {
        activate: ({ activated, id, ...rest }) => {
            id = toRaw(id);
            const singleSelected = activated.has(id) ? new Set([id]) : new Set<Id>();
            return parentStrategy.activate({ ...rest, id, activated: singleSelected });
        },
        in: (v, children, parents) => {
            let set = new Set<Id>();
            if (v != null) {
                const arr = wrapInArray(v);
                if (arr.length) set = parentStrategy.in(arr.slice(0, 1), children, parents);
            }
            return set;
        },
        out: (v, children, parents) => parentStrategy.out(v, children, parents)
    };
};

const leafActive = (parentStrategy: ActiveStrategy): ActiveStrategy => ({
    activate: ({ id, activated, children, ...rest }) => {
        id = toRaw(id);
        if (children.has(id)) return activated;
        return parentStrategy.activate({ id, activated, children, ...rest });
    },
    in: parentStrategy.in,
    out: parentStrategy.out
});
const leafActiveStrategy = (mandatory?: boolean) => leafActive(independentActiveStrategy(mandatory));
const leafSingleActiveStrategy = (mandatory?: boolean) => leafActive(independentSingleActiveStrategy(mandatory));

// --- Stratégies de sélection ------------------------------------------------------------------------------------------

interface SelectStrategy {
    select: (data: {
        id: Id;
        value: boolean;
        selected: Map<Id, SelectedValue>;
        children: Children;
        parents: Parents;
        disabled: Set<Id>;
        event?: Event;
    }) => Map<Id, SelectedValue>;
    in: (v: readonly unknown[] | undefined, children: Children, parents: Parents, disabled: Set<Id>) => Map<Id, SelectedValue>;
    out: (v: Map<Id, SelectedValue>, children: Children, parents: Parents) => Id[];
}

function onValues(selected: Map<Id, SelectedValue>): Id[] {
    const arr: Id[] = [];
    for (const [key, value] of selected.entries()) if (value === 'on') arr.push(key);
    return arr;
}

const independentSelectStrategy = (mandatory?: boolean): SelectStrategy => {
    const strategy: SelectStrategy = {
        select: ({ id, value, selected }) => {
            id = toRaw(id);
            if (mandatory && !value) {
                const on = onValues(selected);
                if (on.length === 1 && on[0] === id) return selected;
            }
            selected.set(id, value ? 'on' : 'off');
            return selected;
        },
        in: (v, children, parents, disabled) => {
            const map = new Map<Id, SelectedValue>();
            for (const id of v || []) strategy.select({ id, value: true, selected: map, children, parents, disabled });
            return map;
        },
        out: (v) => onValues(v)
    };
    return strategy;
};

const independentSingleSelectStrategy = (mandatory?: boolean): SelectStrategy => {
    const parentStrategy = independentSelectStrategy(mandatory);
    return {
        select: ({ selected, id, ...rest }) => {
            id = toRaw(id);
            const singleSelected = selected.has(id) ? new Map([[id, selected.get(id)!]]) : new Map<Id, SelectedValue>();
            return parentStrategy.select({ ...rest, id, selected: singleSelected });
        },
        in: (v, children, parents, disabled) => {
            if (v?.length) return parentStrategy.in(v.slice(0, 1), children, parents, disabled);
            return new Map();
        },
        out: (v, children, parents) => parentStrategy.out(v, children, parents)
    };
};

const leafSelect = (parentStrategy: SelectStrategy): SelectStrategy => ({
    select: ({ id, selected, children, ...rest }) => {
        id = toRaw(id);
        if (children.has(id)) return selected;
        return parentStrategy.select({ id, selected, children, ...rest });
    },
    in: parentStrategy.in,
    out: parentStrategy.out
});
const leafSelectStrategy = (mandatory?: boolean) => leafSelect(independentSelectStrategy(mandatory));
const leafSingleSelectStrategy = (mandatory?: boolean) => leafSelect(independentSingleSelectStrategy(mandatory));

const classicSelectStrategy = (mandatory?: boolean): SelectStrategy => {
    const strategy: SelectStrategy = {
        select: ({ id, value, selected, children, parents, disabled }) => {
            id = toRaw(id);
            const original = new Map(selected);
            const items = [id];
            while (items.length) {
                const item = items.shift();
                if (!disabled.has(item)) selected.set(toRaw(item), value ? 'on' : 'off');
                if (children.has(item)) items.push(...children.get(item)!);
            }
            let parent = toRaw(parents.get(id));
            while (parent) {
                let everySelected = true;
                let noneSelected = true;
                for (const child of children.get(parent)!) {
                    const cid = toRaw(child);
                    if (disabled.has(cid)) continue;
                    if (selected.get(cid) !== 'on') everySelected = false;
                    if (selected.has(cid) && selected.get(cid) !== 'off') noneSelected = false;
                    if (!everySelected && !noneSelected) break;
                }
                selected.set(parent, everySelected ? 'on' : noneSelected ? 'off' : 'indeterminate');
                parent = toRaw(parents.get(parent));
            }
            if (mandatory && !value && onValues(selected).length === 0) return original;
            return selected;
        },
        in: (v, children, parents) => {
            let map = new Map<Id, SelectedValue>();
            for (const id of v || []) {
                map = strategy.select({ id, value: true, selected: map, children, parents, disabled: new Set() });
            }
            return map;
        },
        out: (v, children) => {
            const arr: Id[] = [];
            for (const [key, value] of v.entries()) if (value === 'on' && !children.has(key)) arr.push(key);
            return arr;
        }
    };
    return strategy;
};

const trunkSelectStrategy = (mandatory?: boolean): SelectStrategy => {
    const parentStrategy = classicSelectStrategy(mandatory);
    return {
        select: parentStrategy.select,
        in: parentStrategy.in,
        out: (v, _children, parents) => {
            const arr: Id[] = [];
            for (const [key, value] of v.entries()) {
                if (value === 'on') {
                    if (parents.has(key) && v.get(parents.get(key)) === 'on') continue;
                    arr.push(key);
                }
            }
            return arr;
        }
    };
};

const branchSelectStrategy = (mandatory?: boolean): SelectStrategy => {
    const parentStrategy = classicSelectStrategy(mandatory);
    const strategy: SelectStrategy = {
        select: parentStrategy.select,
        in: (v, children, parents, disabled) => {
            let map = new Map<Id, SelectedValue>();
            for (const id of v || []) {
                if (children.has(id)) continue;
                map = strategy.select({ id, value: true, selected: map, children, parents, disabled });
            }
            return map;
        },
        out: (v) => {
            const arr: Id[] = [];
            for (const [key, value] of v.entries()) if (value === 'on' || value === 'indeterminate') arr.push(key);
            return arr;
        }
    };
    return strategy;
};

// --- Stratégies d'ouverture -------------------------------------------------------------------------------------------

interface OpenStrategy {
    open: (data: { id: Id; value: boolean; opened: Set<Id>; children: Children; parents: Parents; event?: Event }) => Set<Id>;
    select: (data: {
        id: Id;
        value: boolean;
        selected: Map<Id, SelectedValue>;
        opened: Set<Id>;
        children: Children;
        parents: Parents;
        event?: Event;
    }) => Set<Id> | null;
}

const singleOpenStrategy: OpenStrategy = {
    open: ({ id, value, opened, parents }) => {
        if (value) {
            const newOpened = new Set<Id>();
            newOpened.add(id);
            let parent = parents.get(id);
            while (parent != null) {
                newOpened.add(parent);
                parent = parents.get(parent);
            }
            return newOpened;
        }
        opened.delete(id);
        return opened;
    },
    select: () => null
};

const multipleOpenStrategy: OpenStrategy = {
    open: ({ id, value, opened, parents }) => {
        if (value) {
            let parent = parents.get(id);
            opened.add(id);
            while (parent != null && parent !== id) {
                opened.add(parent);
                parent = parents.get(parent);
            }
            return opened;
        }
        opened.delete(id);
        return opened;
    },
    select: () => null
};

const listOpenStrategy: OpenStrategy = {
    open: multipleOpenStrategy.open,
    select: ({ id, value, opened, parents }) => {
        if (!value) return opened;
        const path: Id[] = [];
        let parent = parents.get(id);
        while (parent != null) {
            path.push(parent);
            parent = parents.get(parent);
        }
        return new Set(path);
    }
};

// --- useNested --------------------------------------------------------------------------------------------------------

export const NESTED_KEY = Symbol.for('vuetify:nested');

export interface NestedRoot {
    itemsRegistration: Readonly<Ref<string>>;
    register: (id: Id, parentId: Id, isDisabled: boolean | undefined, isGroup?: boolean) => void;
    unregister: (id: Id) => void;
    updateDisabled: (id: Id, isDisabled: boolean | undefined) => void;
    children: Ref<Children>;
    parents: Ref<Parents>;
    disabled: Ref<Set<Id>>;
    open: (id: Id, value: boolean, event?: Event) => void;
    openOnSelect: (id: Id, value: boolean, event?: Event) => void;
    activate: (id: Id, value: boolean, event?: Event) => void;
    select: (id: Id, value: boolean, event?: Event) => void;
    activatable: Readonly<Ref<boolean>>;
    scrollToActive: Readonly<Ref<boolean>>;
    selectable: Readonly<Ref<boolean>>;
    opened: Ref<Set<Id>>;
    activated: Ref<Set<Id>>;
    selected: Ref<Map<Id, SelectedValue>>;
    selectedValues: Readonly<Ref<Id[]>>;
    getPath: (id: Id) => Id[];
}

export interface NestedProvide {
    id: Readonly<Ref<Id>>;
    isGroupActivator?: boolean;
    root: NestedRoot;
}

export const emptyNested: NestedProvide = {
    id: shallowRef(),
    root: {
        itemsRegistration: ref('render'),
        register: () => null,
        unregister: () => null,
        updateDisabled: () => null,
        children: ref(new Map()),
        parents: ref(new Map()),
        disabled: ref(new Set()),
        open: () => null,
        openOnSelect: () => null,
        activate: () => null,
        select: () => null,
        activatable: ref(false),
        scrollToActive: ref(false),
        selectable: ref(false),
        opened: ref(new Set()),
        activated: ref(new Set()),
        selected: ref(new Map()),
        selectedValues: ref([]),
        getPath: () => []
    }
};

type StrategyProp<T> = string | T | ((mandatory: boolean) => T);

export const nestedProps = (defaults: { selectStrategy?: string; openStrategy?: string } = {}) => ({
    activatable: Boolean,
    selectable: Boolean,
    activeStrategy: [String, Function, Object] as PropType<StrategyProp<ActiveStrategy>>,
    selectStrategy: { type: [String, Function, Object] as PropType<StrategyProp<SelectStrategy>>, default: defaults.selectStrategy },
    openStrategy: { type: [String, Object] as PropType<string | OpenStrategy>, default: defaults.openStrategy },
    opened: null,
    activated: null,
    selected: null,
    mandatory: Boolean,
    itemsRegistration: { type: String, default: 'render' }
});

interface NestedProps {
    activatable?: boolean;
    selectable?: boolean;
    activeStrategy?: StrategyProp<ActiveStrategy>;
    selectStrategy?: StrategyProp<SelectStrategy>;
    openStrategy?: string | OpenStrategy;
    opened?: unknown;
    activated?: unknown;
    selected?: unknown;
    mandatory?: boolean;
    itemsRegistration?: string;
}

interface NestedListItem {
    value: Id;
    raw: unknown;
    props: { disabled?: boolean };
    children?: NestedListItem[];
}

export function useNested(
    props: NestedProps,
    options: { items: Ref<NestedListItem[]>; returnObject: MaybeRefOrGetter<boolean>; scrollToActive: MaybeRefOrGetter<boolean> }
): NestedRoot {
    const { items, returnObject, scrollToActive } = options;
    let isUnmounted = false;
    const children = shallowRef<Children>(new Map());
    const parents = shallowRef<Parents>(new Map());
    const disabled = shallowRef(new Set<Id>());
    const opened = useProxiedModel<Set<Id>, unknown>(
        props as Record<string, unknown>,
        'opened',
        props.opened,
        (v) => new Set(Array.isArray(v) ? v.map((i) => toRaw(i)) : (v as Iterable<Id> | undefined)),
        (v) => [...v.values()]
    );
    const activeStrategy = computed<ActiveStrategy>(() => {
        const s = props.activeStrategy;
        if (typeof s === 'object') return s;
        if (typeof s === 'function') return s(!!props.mandatory);
        switch (s) {
            case 'leaf':
                return leafActiveStrategy(props.mandatory);
            case 'single-leaf':
                return leafSingleActiveStrategy(props.mandatory);
            case 'independent':
                return independentActiveStrategy(props.mandatory);
            case 'single-independent':
            default:
                return independentSingleActiveStrategy(props.mandatory);
        }
    });
    const selectStrategy = computed<SelectStrategy>(() => {
        const s = props.selectStrategy;
        if (typeof s === 'object') return s;
        if (typeof s === 'function') return s(!!props.mandatory);
        switch (s) {
            case 'single-leaf':
                return leafSingleSelectStrategy(props.mandatory);
            case 'leaf':
                return leafSelectStrategy(props.mandatory);
            case 'independent':
                return independentSelectStrategy(props.mandatory);
            case 'single-independent':
                return independentSingleSelectStrategy(props.mandatory);
            case 'trunk':
                return trunkSelectStrategy(props.mandatory);
            case 'branch':
                return branchSelectStrategy(props.mandatory);
            case 'classic':
            default:
                return classicSelectStrategy(props.mandatory);
        }
    });
    const openStrategy = computed<OpenStrategy>(() => {
        const s = props.openStrategy;
        if (typeof s === 'object') return s;
        switch (s) {
            case 'list':
                return listOpenStrategy;
            case 'single':
                return singleOpenStrategy;
            case 'multiple':
            default:
                return multipleOpenStrategy;
        }
    });
    const activated = useProxiedModel<Set<Id>, unknown>(
        props as Record<string, unknown>,
        'activated',
        props.activated,
        (v) => activeStrategy.value.in(v, children.value, parents.value),
        (v) => activeStrategy.value.out(v, children.value, parents.value)
    );
    const selected = useProxiedModel<Map<Id, SelectedValue>, unknown>(
        props as Record<string, unknown>,
        'selected',
        props.selected,
        (v) => selectStrategy.value.in(v as unknown[] | undefined, children.value, parents.value, disabled.value),
        (v) => selectStrategy.value.out(v, children.value, parents.value)
    );
    onBeforeUnmount(() => {
        isUnmounted = true;
    });

    function getPath(id: Id): Id[] {
        const path: Id[] = [];
        let parent = toRaw(id);
        while (parent !== undefined) {
            path.unshift(parent);
            parent = parents.value.get(parent);
        }
        return path;
    }

    const vm = getCurrentInstance()!;
    const nodeIds = new Set<Id>();
    const itemsUpdatePropagation = throttle(() => {
        nextTick(() => {
            children.value = new Map(children.value);
            parents.value = new Map(parents.value);
        });
    }, 100);

    watch(
        () => [items.value, toValue(returnObject)],
        () => {
            if (props.itemsRegistration === 'props') updateInternalMaps();
        },
        { immediate: true }
    );

    function updateInternalMaps() {
        const newParents: Parents = new Map();
        const newChildren: Children = new Map();
        const newDisabled = new Set<Id>();
        const getValue = toValue(returnObject) ? (item: NestedListItem) => toRaw(item.raw) : (item: NestedListItem) => item.value;
        const stack = [...items.value];
        let i = 0;
        while (i < stack.length) {
            const item = stack[i++]!;
            const itemValue = getValue(item);
            if (item.children) {
                const childValues: Id[] = [];
                for (const child of item.children) {
                    const childValue = getValue(child);
                    newParents.set(childValue, itemValue);
                    childValues.push(childValue);
                    stack.push(child);
                }
                newChildren.set(itemValue, childValues);
            }
            if (item.props.disabled) newDisabled.add(itemValue);
        }
        children.value = newChildren;
        parents.value = newParents;
        disabled.value = newDisabled;
    }

    const nested: NestedProvide = {
        id: shallowRef(),
        root: {
            opened,
            activatable: toRef(() => !!props.activatable),
            scrollToActive: toRef(() => !!toValue(scrollToActive)),
            selectable: toRef(() => !!props.selectable),
            activated,
            selected,
            selectedValues: computed(() => {
                const arr: Id[] = [];
                for (const [key, value] of selected.value.entries()) if (value === 'on') arr.push(key);
                return arr;
            }),
            itemsRegistration: toRef(() => props.itemsRegistration ?? 'render'),
            register: (id, parentId, isDisabled, isGroup) => {
                if (nodeIds.has(id)) {
                    const path = getPath(id).map(String).join(' -> ');
                    const newPath = getPath(parentId).concat(id).map(String).join(' -> ');
                    console.error(`[App] Multiple nodes with the same ID\n\t${path}\n\t${newPath}`);
                    return;
                }
                nodeIds.add(id);
                if (parentId && id !== parentId) parents.value.set(id, parentId);
                if (isDisabled) disabled.value.add(id);
                if (isGroup) children.value.set(id, []);
                if (parentId != null) children.value.set(parentId, [...(children.value.get(parentId) || []), id]);
                itemsUpdatePropagation();
            },
            unregister: (id) => {
                if (isUnmounted) return;
                nodeIds.delete(id);
                children.value.delete(id);
                disabled.value.delete(id);
                const parent = parents.value.get(id);
                if (parent) {
                    const list = children.value.get(parent) ?? [];
                    children.value.set(
                        parent,
                        list.filter((child) => child !== id)
                    );
                }
                parents.value.delete(id);
                itemsUpdatePropagation();
            },
            updateDisabled: (id, isDisabled) => {
                if (isDisabled) disabled.value.add(id);
                else disabled.value.delete(id);
            },
            open: (id, value, event) => {
                vm.emit('click:open', { id, value, path: getPath(id), event });
                const newOpened = openStrategy.value.open({
                    id,
                    value,
                    opened: new Set(opened.value),
                    children: children.value,
                    parents: parents.value,
                    event
                });
                if (newOpened) opened.value = newOpened;
            },
            openOnSelect: (id, value, event) => {
                const newOpened = openStrategy.value.select({
                    id,
                    value,
                    selected: new Map(selected.value),
                    opened: new Set(opened.value),
                    children: children.value,
                    parents: parents.value,
                    event
                });
                if (newOpened) opened.value = newOpened;
            },
            select: (id, value, event) => {
                vm.emit('click:select', { id, value, path: getPath(id), event });
                const newSelected = selectStrategy.value.select({
                    id,
                    value,
                    selected: new Map(selected.value),
                    children: children.value,
                    parents: parents.value,
                    disabled: disabled.value,
                    event
                });
                if (newSelected) selected.value = newSelected;
                nested.root.openOnSelect(id, value, event);
            },
            activate: (id, value, event) => {
                if (!props.activatable) return nested.root.select(id, true, event);
                vm.emit('click:activate', { id, value, path: getPath(id), event });
                const newActivated = activeStrategy.value.activate({
                    id,
                    value,
                    activated: new Set(activated.value),
                    children: children.value,
                    parents: parents.value,
                    event
                });
                if (newActivated.size !== activated.value.size) {
                    activated.value = newActivated;
                } else {
                    for (const v of newActivated) {
                        if (!activated.value.has(v)) {
                            activated.value = newActivated;
                            return;
                        }
                    }
                    for (const v of activated.value) {
                        if (!newActivated.has(v)) {
                            activated.value = newActivated;
                            return;
                        }
                    }
                }
            },
            children,
            parents,
            disabled,
            getPath
        }
    };
    provide(NESTED_KEY, nested);
    return nested.root;
}

export function useNestedItem(id: MaybeRefOrGetter<Id>, isDisabled: MaybeRefOrGetter<boolean | undefined>, isGroup: boolean) {
    const parent = inject<NestedProvide>(NESTED_KEY, emptyNested);
    const uidSymbol = Symbol('nested item');
    const computedId = computed(() => {
        const idValue = toRaw(toValue(id));
        return idValue !== undefined ? idValue : uidSymbol;
    });
    const item = {
        ...parent,
        id: computedId,
        open: (open: boolean, e?: Event) => parent.root.open(computedId.value, open, e),
        openOnSelect: (open: boolean, e?: Event) => parent.root.openOnSelect(computedId.value, open, e),
        isOpen: computed(() => parent.root.opened.value.has(computedId.value)),
        parent: computed(() => parent.root.parents.value.get(computedId.value)),
        activate: (activated: boolean, e?: Event) => parent.root.activate(computedId.value, activated, e),
        isActivated: computed(() => parent.root.activated.value.has(computedId.value)),
        scrollToActive: parent.root.scrollToActive,
        select: (selected: boolean, e?: Event) => parent.root.select(computedId.value, selected, e),
        isSelected: computed(() => parent.root.selected.value.get(computedId.value) === 'on'),
        isIndeterminate: computed(() => parent.root.selected.value.get(computedId.value) === 'indeterminate'),
        isLeaf: computed(() => !parent.root.children.value.get(computedId.value)),
        isGroupActivator: parent.isGroupActivator
    };
    onBeforeMount(() => {
        if (parent.isGroupActivator || parent.root.itemsRegistration.value === 'props') return;
        nextTick(() => {
            parent.root.register(computedId.value, parent.id.value, toValue(isDisabled), isGroup);
        });
    });
    onBeforeUnmount(() => {
        if (parent.isGroupActivator || parent.root.itemsRegistration.value === 'props') return;
        parent.root.unregister(computedId.value);
    });
    watch(computedId, (val, oldVal) => {
        if (parent.isGroupActivator || parent.root.itemsRegistration.value === 'props') return;
        parent.root.unregister(oldVal);
        nextTick(() => {
            parent.root.register(val, parent.id.value, toValue(isDisabled), isGroup);
        });
    });
    watch(
        () => toValue(isDisabled),
        (val) => {
            parent.root.updateDisabled(computedId.value, val);
        }
    );
    if (isGroup) provide(NESTED_KEY, item);
    return item;
}
