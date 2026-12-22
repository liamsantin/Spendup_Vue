import {
    getCurrentInstance,
    onBeforeUnmount,
    onMounted,
    onUpdated,
    provide,
    reactive,
    toRef,
    unref,
    type ComponentInternalInstance,
    type Ref
} from 'vue';
import { deepEqual } from './deepEqual';
import { findChildrenWithProvide } from './findChildren';
import { wrapInArray } from './inputHelpers';
import { useProxiedModel } from './observers';

/**
 * Groupe d'éléments à choisir (onglets, fenêtres, panneaux dépliants), maison (sortie de Vuetify, phase 6) : reprise de
 * `makeGroupProps` et `useGroup` de Vuetify 3.12.8 (licence MIT). Ses éléments s'inscrivent avec `useGroupItem`.
 */
export const groupProps = (defaults: { selectedClass?: string; mandatory?: boolean | 'force' } = {}) => ({
    modelValue: { type: null, default: undefined },
    multiple: Boolean,
    mandatory: { type: [Boolean, String], default: defaults.mandatory },
    max: Number,
    selectedClass: { type: String, default: defaults.selectedClass },
    disabled: Boolean
});

interface GroupRootProps {
    [key: string]: unknown;
    modelValue?: unknown;
    multiple?: boolean;
    mandatory?: boolean | string;
    max?: number;
    selectedClass?: string;
    disabled?: boolean;
}

/** Élément inscrit : refs à l'inscription, valeurs une fois dans la liste réactive. */
interface RegisteredItem {
    id: string;
    value: unknown;
    disabled: boolean | undefined;
    useIndexAsValue?: boolean;
}

function getIds(items: RegisteredItem[], modelValue: unknown[]): string[] {
    const ids: string[] = [];
    modelValue.forEach((value) => {
        const item = items.find((candidate) => deepEqual(value, candidate.value));
        const itemByIndex = items[value as number];
        if (item?.value !== undefined) ids.push(item.id);
        else if (itemByIndex?.useIndexAsValue) ids.push(itemByIndex.id);
    });
    return ids;
}

function getValues(items: RegisteredItem[], ids: string[]): unknown[] {
    const values: unknown[] = [];
    ids.forEach((id) => {
        const index = items.findIndex((item) => item.id === id);
        if (index < 0) return;
        const item = items[index]!;
        values.push(item.value !== undefined ? item.value : index);
    });
    return values;
}

export function useGroup(props: GroupRootProps, injectKey: symbol) {
    const groupVm = getCurrentInstance();
    let isUnmounted = false;
    const items = reactive([]) as RegisteredItem[];
    const selected: Ref<string[]> = useProxiedModel<string[], unknown>(
        props,
        'modelValue',
        [],
        (v) => (v === undefined ? [] : getIds(items, v === null ? [null] : wrapInArray(v))),
        (v) => {
            const values = getValues(items, v);
            return props.multiple ? values : values[0];
        }
    );

    function register(item: { id: string; value: Ref<unknown>; disabled: Ref<boolean | undefined> }, vm: ComponentInternalInstance): void {
        const entry = item as unknown as RegisteredItem;
        const children = findChildrenWithProvide(Symbol.for(`${injectKey.description}:id`), groupVm?.vnode);
        const index = children.indexOf(vm);
        if (unref(entry.value) === undefined) {
            entry.value = index;
            entry.useIndexAsValue = true;
        }
        if (index > -1) items.splice(index, 0, entry);
        else items.push(entry);
    }

    function unregister(id: string): void {
        if (isUnmounted) return;
        forceMandatoryValue();
        const index = items.findIndex((item) => item.id === id);
        items.splice(index, 1);
    }

    /** Choix obligatoire et rien de choisi : premier élément actif. */
    function forceMandatoryValue(): void {
        const item = items.find((candidate) => !candidate.disabled);
        if (item && props.mandatory === 'force' && !selected.value.length) selected.value = [item.id];
    }

    onMounted(forceMandatoryValue);
    onBeforeUnmount(() => {
        isUnmounted = true;
    });
    onUpdated(() => {
        items.forEach((item, index) => {
            if (item.useIndexAsValue) item.value = index;
        });
    });

    function select(id: string, value?: boolean): void {
        const item = items.find((candidate) => candidate.id === id);
        if (value && item?.disabled) return;
        const isSelected = selected.value.includes(id);
        if (props.multiple) {
            const wanted = value ?? !isSelected;
            if (isSelected && props.mandatory && selected.value.length <= 1) return;
            if (!isSelected && props.max != null && selected.value.length + 1 > props.max) return;
            const next = selected.value.slice();
            if (!isSelected && wanted) next.push(id);
            else if (isSelected && !wanted) next.splice(next.indexOf(id), 1);
            selected.value = next;
        } else {
            if (props.mandatory && isSelected) return;
            if (!isSelected && !value) return;
            selected.value = (value ?? !isSelected) ? [id] : [];
        }
    }

    function step(offset: number): void {
        if (!selected.value.length) {
            const item = items.find((candidate) => !candidate.disabled);
            if (item) selected.value = [item.id];
            return;
        }
        const currentIndex = items.findIndex((item) => item.id === selected.value[0]);
        let index = (currentIndex + offset) % items.length;
        while (items[index]!.disabled && index !== currentIndex) index = (index + offset) % items.length;
        if (!items[index]!.disabled) selected.value = [items[index]!.id];
    }

    const state = {
        register,
        unregister,
        selected,
        select,
        disabled: toRef(() => props.disabled),
        prev: () => step(items.length - 1),
        next: () => step(1),
        isSelected: (id: string) => selected.value.includes(id),
        selectedClass: toRef(() => props.selectedClass),
        items: toRef(() => items)
    };
    provide(injectKey, state);
    return state;
}
