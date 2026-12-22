<script lang="ts">
/**
 * Liste virtualisée (`v-virtual-scroll`), maison (sortie de Vuetify, faite en phase 4 car la liste de choix et
 * l'autocomplétion l'emploient) : reprise de `VVirtualScroll` de Vuetify 3.12.8 (licence MIT). Seuls les éléments
 * visibles sont rendus. Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VVirtualScroll/VVirtualScroll.css';
import { defineComponent, Fragment, getCurrentInstance, h, mergeProps, onMounted, onScopeDispose, toRef, watch, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { useResizeObserver, useToggleScope } from '@/components/shared/kit/observers';
import { componentProps, convertToUnit, dimensionProps, useDimension } from '@/components/shared/kit/styling';
import { useVirtual, virtualProps } from './virtual';

const KitVirtualScrollItem = defineComponent({
    name: 'KitVirtualScrollItem',
    inheritAttrs: false,
    props: { renderless: Boolean, ...componentProps },
    emits: ['update:height'],
    setup(props, { attrs, emit, slots }) {
        const { resizeRef, contentRect } = useResizeObserver(undefined, 'border');
        watch(
            () => contentRect.value?.height,
            (height) => {
                if (height != null) emit('update:height', height);
            }
        );
        return () =>
            props.renderless
                ? h(Fragment, null, [slots.default?.({ itemRef: resizeRef })])
                : h(
                      'div',
                      mergeProps(
                          { ref: resizeRef, class: ['v-virtual-scroll__item', props.class], style: props.style } as Record<string, unknown>,
                          attrs
                      ),
                      [slots.default?.()]
                  );
    }
});

/** Plus proche parent qui défile, même s'il n'a pas encore de barre de défilement (`getScrollParent`). */
function getScrollParent(start: Node | null): HTMLElement {
    let el = start as HTMLElement | null;
    while (el) {
        if (el.nodeType === Node.ELEMENT_NODE && ['scroll', 'auto'].includes(window.getComputedStyle(el).overflowY)) return el;
        el = el.parentElement;
    }
    return document.scrollingElement as HTMLElement;
}

export default defineComponent({
    name: 'AppVirtualScroll',
    props: {
        items: { type: Array as PropType<readonly unknown[]>, default: () => [] },
        renderless: Boolean,
        ...virtualProps,
        ...componentProps,
        ...dimensionProps,
        ...asProp
    },
    setup(rawProps, { slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VVirtualScroll');
        const vm = getCurrentInstance();
        const { dimensionStyles } = useDimension(props);
        const {
            calculateVisibleItems,
            containerRef,
            markerRef,
            handleScroll,
            handleScrollend,
            handleItemResize,
            scrollToIndex,
            paddingTop,
            paddingBottom,
            computedItems
        } = useVirtual(
            props,
            toRef(() => props.items)
        );
        useToggleScope(
            () => props.renderless,
            () => {
                function handleListeners(add = false) {
                    const method = add ? 'addEventListener' : 'removeEventListener';
                    const target = containerRef.value === document.documentElement ? document : containerRef.value;
                    target?.[method]('scroll', handleScroll, { passive: true });
                    target?.[method]('scrollend', handleScrollend);
                }
                onMounted(() => {
                    containerRef.value = getScrollParent(vm?.vnode.el as Node | null);
                    handleListeners(true);
                });
                onScopeDispose(() => handleListeners());
            }
        );

        expose({ calculateVisibleItems, scrollToIndex });
        provideSubDefaults();

        return () => {
            const children = computedItems.value.map((item) =>
                h(
                    KitVirtualScrollItem,
                    {
                        key: item.key as PropertyKey,
                        renderless: props.renderless,
                        'onUpdate:height': (height: number) => handleItemResize(item.index, height)
                    },
                    { default: (slotProps: object) => slots.default?.({ item: item.raw, index: item.index, ...slotProps }) }
                )
            );
            return props.renderless
                ? h(Fragment, null, [
                      h('div', {
                          ref: markerRef,
                          class: 'v-virtual-scroll__spacer',
                          style: { paddingTop: convertToUnit(paddingTop.value) }
                      }),
                      children,
                      h('div', { class: 'v-virtual-scroll__spacer', style: { paddingBottom: convertToUnit(paddingBottom.value) } })
                  ])
                : h(
                      'div',
                      {
                          ref: containerRef,
                          class: ['v-virtual-scroll', props.class],
                          onScrollPassive: handleScroll,
                          onScrollend: handleScrollend,
                          style: [dimensionStyles.value, props.style]
                      } as Record<string, unknown>,
                      [
                          h(
                              'div',
                              {
                                  ref: markerRef,
                                  class: 'v-virtual-scroll__container',
                                  style: { paddingTop: convertToUnit(paddingTop.value), paddingBottom: convertToUnit(paddingBottom.value) }
                              },
                              [children]
                          )
                      ]
                  );
        };
    }
});
</script>
