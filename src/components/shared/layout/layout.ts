import {
    computed,
    getCurrentInstance,
    inject,
    onActivated,
    onBeforeUnmount,
    onDeactivated,
    onMounted,
    provide,
    reactive,
    ref,
    shallowRef,
    toRef,
    useId,
    type ComponentInternalInstance,
    type CSSProperties,
    type Ref
} from 'vue';
import { findChildrenWithProvide } from '@/components/shared/kit/findChildren';
import { useResizeObserver } from '@/components/shared/kit/observers';

/**
 * Mise en page de la coquille (sortie de Vuetify, phase 6) : reprise de `composables/layout` de Vuetify 3.12.8 (licence
 * MIT). `AppRoot` et `AppLayout` placent la barre du haut et le tiroir : bords, empilement, animation d'ouverture.
 * Non repris, faute d'usage : `overlaps` et les variables `--v-layout-*` de `v-main`.
 */
const LAYOUT_KEY = Symbol.for('vuetify:layout');
const LAYOUT_ITEM_KEY = Symbol.for('vuetify:layout-item');
const ROOT_ZINDEX = 1000;

type Side = 'top' | 'left' | 'right' | 'bottom';
type Layer = Record<Side, number>;

export const layoutItemProps = {
    name: String,
    order: { type: [Number, String], default: 0 },
    absolute: Boolean
};

export interface LayoutItemOptions {
    order: Readonly<Ref<number>>;
    position: Readonly<Ref<string>>;
    layoutSize: Readonly<Ref<number>>;
    elementSize: Readonly<Ref<number | undefined>>;
    active: Readonly<Ref<boolean>>;
    disableTransitions?: Readonly<Ref<boolean>>;
    absolute: Readonly<Ref<boolean>>;
}

interface LayoutProvide {
    register: (
        vm: ComponentInternalInstance,
        options: LayoutItemOptions & { id: string }
    ) => { layoutItemStyles: Readonly<Ref<CSSProperties>>; layoutItemScrimStyles: Readonly<Ref<CSSProperties>> };
    unregister: (id: string) => void;
    rootZIndex: Readonly<Ref<number>>;
}

function injectLayout(): LayoutProvide | null {
    return inject<LayoutProvide | null>(LAYOUT_KEY, null);
}

/** Inscrit une barre ou un tiroir dans la mise en page, et rend ses styles de placement. */
export function useLayoutItem(options: LayoutItemOptions & { id?: string }) {
    const layout = injectLayout();
    const vm = getCurrentInstance();
    if (!layout || !vm) throw new Error('[App] Mise en page introuvable (AppRoot ou AppLayout attendu)');
    const id = options.id ?? `layout-item-${useId()}`;
    provide(LAYOUT_ITEM_KEY, { id });
    const isKeptAlive = shallowRef(false);
    onDeactivated(() => (isKeptAlive.value = true));
    onActivated(() => (isKeptAlive.value = false));
    const styles = layout.register(vm, { ...options, active: computed(() => !isKeptAlive.value && options.active.value), id });
    onBeforeUnmount(() => layout.unregister(id));
    return styles;
}

export function createLayout(props: { fullHeight?: boolean }) {
    const parentLayout = injectLayout();
    const rootVm = getCurrentInstance();
    const rootZIndex = computed(() => (parentLayout ? parentLayout.rootZIndex.value - 100 : ROOT_ZINDEX));
    const registered = ref<string[]>([]);
    const entries = reactive(new Map<string, LayoutItemOptions>()) as Map<string, unknown> as Map<string, UnwrappedItem>;
    const { resizeRef } = useResizeObserver();

    /** Éléments triés par `order`, chacun avec la place déjà prise par les précédents. */
    const items = computed(() => {
        const ordered = registered.value
            .map((id) => ({ id, entry: entries.get(id)! }))
            .filter(({ entry }) => !!entry)
            .sort((a, b) => a.entry.order - b.entry.order);
        let layer: Layer = { top: 0, left: 0, right: 0, bottom: 0 };
        return ordered.map(({ id, entry }) => {
            const side = entry.position as Side;
            const item = { id, ...layer, size: Number(entry.layoutSize), position: side };
            layer = { ...layer, [side]: layer[side] + (entry.active ? Math.trunc(Number(entry.layoutSize)) : 0) };
            return item;
        });
    });
    const transitionsEnabled = computed(() => ![...entries.values()].some((entry) => entry.disableTransitions));
    const isMounted = shallowRef(false);
    onMounted(() => {
        isMounted.value = true;
    });

    provide<LayoutProvide>(LAYOUT_KEY, {
        register(vm, { id, ...options }) {
            entries.set(id, options as unknown as UnwrappedItem);
            const index = findChildrenWithProvide(LAYOUT_ITEM_KEY, rootVm?.vnode).indexOf(vm);
            if (index > -1) registered.value.splice(index, 0, id);
            else registered.value.push(id);

            const zIndex = computed(() => {
                const place = items.value.findIndex((item) => item.id === id);
                return rootZIndex.value + (items.value.length + 1) * 2 - place * 2;
            });
            const layoutItemStyles = computed<CSSProperties>(() => {
                const side = options.position.value;
                const isHorizontal = side === 'left' || side === 'right';
                const isOpposite = side === 'right' || side === 'bottom';
                const size = options.elementSize.value ?? options.layoutSize.value;
                const unit = size === 0 ? '%' : 'px';
                const hidden = options.active.value ? 0 : -(size === 0 ? 100 : size);
                const styles: CSSProperties = {
                    [side]: 0,
                    zIndex: zIndex.value,
                    transform: `translate${isHorizontal ? 'X' : 'Y'}(${hidden * (isOpposite ? -1 : 1)}${unit})`,
                    position: options.absolute.value || rootZIndex.value !== ROOT_ZINDEX ? 'absolute' : 'fixed',
                    ...(transitionsEnabled.value ? undefined : { transition: 'none' })
                };
                const item = isMounted.value ? items.value.find((candidate) => candidate.id === id) : undefined;
                if (!item) return styles;
                const elementSize = options.elementSize.value ? `${options.elementSize.value}px` : undefined;
                return {
                    ...styles,
                    height: isHorizontal ? `calc(100% - ${item.top}px - ${item.bottom}px)` : elementSize,
                    left: side === 'right' ? undefined : `${item.left}px`,
                    right: side === 'right' ? `${item.right}px` : undefined,
                    top: side !== 'bottom' ? `${item.top}px` : undefined,
                    bottom: side !== 'top' ? `${item.bottom}px` : undefined,
                    width: !isHorizontal ? `calc(100% - ${item.left}px - ${item.right}px)` : elementSize
                };
            });
            return { layoutItemStyles, layoutItemScrimStyles: computed(() => ({ zIndex: zIndex.value - 1 })) };
        },
        unregister(id) {
            entries.delete(id);
            registered.value = registered.value.filter((v) => v !== id);
        },
        rootZIndex
    });

    const layoutClasses = toRef(() => ['v-layout', { 'v-layout--full-height': props.fullHeight }]);
    const layoutStyles = toRef(
        (): CSSProperties => ({
            zIndex: parentLayout ? rootZIndex.value : undefined,
            position: parentLayout ? 'relative' : undefined,
            overflow: parentLayout ? 'hidden' : undefined
        })
    );
    return { layoutClasses, layoutStyles, layoutRef: resizeRef };
}

/** Une entrée lue dans la `Map` réactive : ses refs sont déjà ouvertes. */
interface UnwrappedItem {
    order: number;
    position: string;
    layoutSize: number;
    active: boolean;
    disableTransitions?: boolean;
}
