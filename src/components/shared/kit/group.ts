import {
    computed,
    getCurrentInstance,
    inject,
    nextTick,
    onBeforeUnmount,
    provide,
    toRef,
    useId,
    watch,
    type ComponentInternalInstance,
    type ComputedRef,
    type Ref
} from 'vue';
import type { LinkState } from './link';

/**
 * Éléments de groupe des composants maison (sortie de Vuetify, phase 3) : reprise de `makeGroupItemProps`,
 * `useGroupItem` et `useSelectLink` de Vuetify 3.12.8 (licence MIT). Le groupe parent est celui de Vuetify (même clé
 * d'injection, p. ex. `Symbol.for('vuetify:v-btn-toggle')`) : un bouton maison s'inscrit dans un `v-btn-toggle`.
 * Comme Vuetify, chaque élément prend un identifiant `useId()` même sans groupe (suite des identifiants inchangée).
 */

export const BTN_TOGGLE_SYMBOL = Symbol.for('vuetify:v-btn-toggle');

export const groupItemProps = {
    value: null,
    disabled: Boolean,
    selectedClass: String
};

interface GroupProvide {
    register: (item: { id: string; value: Ref<unknown>; disabled: Ref<boolean | undefined> }, vm: ComponentInternalInstance) => void;
    unregister: (id: string) => void;
    select: (id: string, value: boolean) => void;
    isSelected: (id: string) => boolean;
    items: Readonly<Ref<{ id: string }[]>>;
    selectedClass: Ref<string | undefined>;
    disabled: Ref<boolean | undefined>;
}

export interface GroupItemProvide {
    id: string;
    isSelected: ComputedRef<boolean>;
    isFirst: ComputedRef<boolean>;
    isLast: ComputedRef<boolean>;
    toggle: () => void;
    select: (value: boolean) => void;
    selectedClass: ComputedRef<(string | undefined)[] | false>;
    value: Readonly<Ref<unknown>>;
    disabled: ComputedRef<boolean>;
    group: GroupProvide;
    register: () => void;
    unregister: () => void;
}

export function useGroupItem(
    props: { value?: unknown; disabled?: boolean; selectedClass?: string },
    injectKey: symbol,
    required = true
): GroupItemProvide | null {
    const vm = getCurrentInstance();
    if (!vm) throw new Error('[App] useGroupItem hors d’un setup');
    const id = useId();
    provide(Symbol.for(`${injectKey.description}:id`), id);
    const group = inject<GroupProvide | null>(injectKey, null);
    if (!group) {
        if (!required) return group;
        throw new Error(`[App] Groupe introuvable (${injectKey.description})`);
    }
    const value = toRef(() => props.value);
    const disabled = computed(() => !!(group.disabled.value || props.disabled));
    function register() {
        group?.register({ id, value, disabled }, vm!);
    }
    function unregister() {
        group?.unregister(id);
    }
    register();
    onBeforeUnmount(() => unregister());
    const isSelected = computed(() => group.isSelected(id));
    const isFirst = computed(() => group.items.value[0]!.id === id);
    const isLast = computed(() => group.items.value[group.items.value.length - 1]!.id === id);
    const selectedClass = computed(() => isSelected.value && [group.selectedClass.value, props.selectedClass]);
    watch(
        isSelected,
        (selected) => {
            vm.emit('group:selected', { value: selected });
        },
        { flush: 'sync' }
    );
    return {
        id,
        isSelected,
        isFirst,
        isLast,
        toggle: () => group.select(id, !isSelected.value),
        select: (selected: boolean) => group.select(id, selected),
        selectedClass,
        value,
        disabled,
        group,
        register,
        unregister
    };
}

export function useSelectLink(link: LinkState, select?: (value: boolean) => void): void {
    watch(
        () => link.isActive?.value,
        (isActive) => {
            if (link.isLink.value && isActive != null && select) {
                nextTick(() => {
                    select(isActive);
                });
            }
        },
        { immediate: true }
    );
}
