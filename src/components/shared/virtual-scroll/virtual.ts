import { computed, inject, nextTick, onScopeDispose, ref, shallowRef, watch, watchEffect, type Ref } from 'vue';
import { DISPLAY_KEY } from '@/components/shared/kit/display';
import { getPropertyFromItem, itemProperty, type ItemProperty } from '@/components/shared/kit/itemProperty';
import { clamp, useResizeObserver } from '@/components/shared/kit/observers';

/**
 * Calcul des éléments visibles d'une longue liste (sortie de Vuetify, phase 4, pour la liste de choix et
 * l'autocomplétion) : reprise de `useVirtual` de Vuetify 3.12.8 (licence MIT). Les hauteurs sont mesurées au fil du
 * défilement.
 */
const UP = -1;
const DOWN = 1;
/** Marge rendue au-dessus et au-dessous de la zone visible. */
const BUFFER_PX = 100;

export const virtualProps = {
    itemHeight: { type: [Number, String], default: null },
    itemKey: itemProperty<ItemProperty>(null),
    height: [Number, String]
};

/** Indice de la valeur la plus proche, par dichotomie (https://gist.github.com/robertleeplummerjr/1cc657191d34ecd0a324). */
function binaryClosest(arr: (number | undefined)[], val: number): number {
    let high = arr.length - 1;
    let low = 0;
    let target = -1;
    if (arr[high]! < val) return high;
    while (low <= high) {
        const mid = (low + high) >> 1;
        const item = arr[mid]!;
        if (item > val) {
            high = mid - 1;
        } else if (item < val) {
            target = mid;
            low = mid + 1;
        } else if (item === val) {
            return mid;
        } else {
            return low;
        }
    }
    return target;
}

export function useVirtual(
    props: { itemHeight?: number | string | null; itemKey?: ItemProperty; height?: number | string },
    items: Readonly<Ref<readonly unknown[]>>
) {
    const display = inject<{ height: Ref<number> } | null>(DISPLAY_KEY, null);
    if (!display) throw new Error('[App] Dimensions de l’écran introuvables (Vuetify non installé)');
    const itemHeight = shallowRef(0);
    watchEffect(() => {
        itemHeight.value = parseFloat(String(props.itemHeight || 0));
    });
    const first = shallowRef(0);
    // Avant la première mesure : des éléments de 16 px qui remplissent l'écran, pour ne pas laisser de vide en bas.
    const last = shallowRef(Math.ceil((parseInt(String(props.height)) || display.height.value) / (itemHeight.value || 16)) || 1);
    const paddingTop = shallowRef(0);
    const paddingBottom = shallowRef(0);
    /** Élément qui défile. */
    const containerRef = ref<HTMLElement>();
    /** Marque le début des éléments : donne le décalage de ce qui les précède dans la zone qui défile. */
    const markerRef = ref<HTMLElement>();
    let markerOffset = 0;
    const { resizeRef, contentRect } = useResizeObserver();
    watchEffect(() => {
        resizeRef.value = containerRef.value;
    });
    const viewportHeight = computed(() =>
        containerRef.value === document.documentElement
            ? display.height.value
            : contentRect.value?.height || parseInt(String(props.height)) || 0
    );
    const hasInitialRender = computed(() => !!(containerRef.value && markerRef.value && viewportHeight.value && itemHeight.value));
    let sizes: (number | undefined)[] = Array.from({ length: items.value.length });
    let offsets: (number | undefined)[] = Array.from({ length: items.value.length });
    const updateTime = shallowRef(0);
    let targetScrollIndex = -1;

    function getSize(index: number): number {
        return sizes[index] || itemHeight.value;
    }
    function updateOffsets() {
        const start = performance.now();
        offsets[0] = 0;
        const length = items.value.length;
        for (let i = 1; i <= length; i++) offsets[i] = (offsets[i - 1] || 0) + getSize(i - 1);
        updateTime.value = Math.max(updateTime.value, performance.now() - start);
    }
    let updateTimeout: ReturnType<typeof setTimeout> | undefined;
    function updateOffsetsLater() {
        clearTimeout(updateTimeout);
        updateTimeout = setTimeout(updateOffsets, updateTime.value);
    }
    const unwatch = watch(hasInitialRender, (v) => {
        if (!v) return;
        // Premier rendu fini : la hauteur supposée des éléments est remplacée par la hauteur mesurée.
        unwatch();
        markerOffset = markerRef.value!.offsetTop;
        updateOffsets();
        calculateVisibleItems();
        if (!~targetScrollIndex) return;
        nextTick(() => {
            window.requestAnimationFrame(() => {
                scrollToIndex(targetScrollIndex);
                targetScrollIndex = -1;
            });
        });
    });
    onScopeDispose(() => {
        clearTimeout(updateTimeout);
    });

    function handleItemResize(index: number, height: number) {
        const prevHeight = sizes[index];
        const prevMinHeight = itemHeight.value;
        itemHeight.value = prevMinHeight ? Math.min(itemHeight.value, height) : height;
        if (prevHeight !== height || prevMinHeight !== itemHeight.value) {
            sizes[index] = height;
            updateOffsetsLater();
        }
    }
    function calculateOffset(value: number): number {
        const index = clamp(value, 0, items.value.length);
        const whole = Math.floor(index);
        const wholeOffset = offsets[whole] || 0;
        const nextOffset = offsets[whole + 1] || wholeOffset;
        return wholeOffset + (nextOffset - wholeOffset) * (index % 1);
    }

    let lastScrollTop = 0;
    let scrollVelocity = 0;
    let lastScrollTime = 0;
    watch(viewportHeight, (val, oldVal) => {
        calculateVisibleItems();
        if (val < oldVal) {
            requestAnimationFrame(() => {
                scrollVelocity = 0;
                calculateVisibleItems();
            });
        }
    });
    let scrollTimeout = -1;
    function handleScroll() {
        if (!containerRef.value || !markerRef.value) return;
        const scrollTop = containerRef.value.scrollTop;
        const scrollTime = performance.now();
        if (scrollTime - lastScrollTime > 500) {
            scrollVelocity = Math.sign(scrollTop - lastScrollTop);
            // Relu seulement au début d'un défilement, pour éviter des recalculs de mise en page.
            markerOffset = markerRef.value.offsetTop;
        } else {
            scrollVelocity = scrollTop - lastScrollTop;
        }
        lastScrollTop = scrollTop;
        lastScrollTime = scrollTime;
        window.clearTimeout(scrollTimeout);
        scrollTimeout = window.setTimeout(handleScrollend, 500);
        calculateVisibleItems();
    }
    function handleScrollend() {
        if (!containerRef.value || !markerRef.value) return;
        scrollVelocity = 0;
        lastScrollTime = 0;
        window.clearTimeout(scrollTimeout);
        calculateVisibleItems();
    }
    let raf = -1;
    function calculateVisibleItems() {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(updateVisibleItems);
    }
    function updateVisibleItems() {
        if (!containerRef.value || !viewportHeight.value || !itemHeight.value) return;
        const length = items.value.length;
        const scrollTop = lastScrollTop - markerOffset;
        const direction = Math.sign(scrollVelocity);
        const start = clamp(binaryClosest(offsets, Math.max(0, scrollTop - BUFFER_PX)), 0, length);
        const end = clamp(binaryClosest(offsets, scrollTop + viewportHeight.value + BUFFER_PX) + 1, start + 1, length);
        // Seul le côté vers lequel on défile est mis à jour ; l'autre suit de lui-même.
        if ((direction !== UP || start < first.value) && (direction !== DOWN || end > last.value)) {
            const topOverflow = calculateOffset(first.value) - calculateOffset(start);
            const bottomOverflow = calculateOffset(end) - calculateOffset(last.value);
            if (Math.max(topOverflow, bottomOverflow) > BUFFER_PX) {
                first.value = start;
                last.value = end;
            } else {
                if (start <= 0) first.value = start;
                if (end >= length) last.value = end;
            }
        }
        paddingTop.value = calculateOffset(first.value);
        paddingBottom.value = calculateOffset(length) - calculateOffset(last.value);
    }
    function scrollToIndex(index: number) {
        const offset = calculateOffset(index);
        if (!containerRef.value || (index && !offset)) targetScrollIndex = index;
        else containerRef.value.scrollTop = offset;
    }
    const computedItems = computed(() =>
        items.value.slice(first.value, last.value).map((item, i) => {
            const index = i + first.value;
            return { raw: item, index, key: getPropertyFromItem(item, props.itemKey, index) };
        })
    );
    watch(
        items,
        () => {
            sizes = Array.from({ length: items.value.length });
            offsets = Array.from({ length: items.value.length });
            updateOffsets();
            calculateVisibleItems();
        },
        { deep: 1 }
    );
    return {
        calculateVisibleItems,
        containerRef,
        markerRef,
        computedItems,
        paddingTop,
        paddingBottom,
        scrollToIndex,
        handleScroll,
        handleScrollend,
        handleItemResize
    };
}
