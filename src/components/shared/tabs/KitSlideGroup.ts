import 'vuetify/lib/components/VSlideGroup/VSlideGroup.css';
import { computed, defineComponent, h, shallowRef, watch, type Ref } from 'vue';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import { FadeTransition } from '@/components/shared/kit/cssTransition';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { useDisplay } from '@/components/shared/kit/display';
import { useGroup } from '@/components/shared/kit/groupRoot';
import { useResizeObserver } from '@/components/shared/kit/observers';
import { scrollContainerTo } from '@/components/shared/kit/scrollTo';
import { useRtl } from '@/components/shared/kit/theme';
import { focusableChildren } from '@/components/shared/list/listContext';
import { slideGroupProps } from './slideGroupProps';

/**
 * Rangée défilante (`v-slide-group`) des onglets, maison (sortie de Vuetify, phase 6) : reprise de `VSlideGroup` de
 * Vuetify 3.12.8 (licence MIT) : flèches quand la rangée déborde, élément choisi amené à l'écran, parcours aux flèches
 * du clavier (Début et Fin compris).
 */
type FocusLocation = 'next' | 'prev' | 'first' | 'last';

export default defineComponent({
    name: 'KitSlideGroup',
    props: { ...slideGroupProps, ...asProp },
    emits: ['update:modelValue'],
    setup(rawProps, { slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VSlideGroup');
        const { isRtl } = useRtl();
        const { displayClasses, mobile } = useDisplay(props, 'v-slide-group');
        const group = useGroup(props, props.symbol);
        const isOverflowing = shallowRef(false);
        const scrollOffset = shallowRef(0);
        const containerSize = shallowRef(0);
        const contentSize = shallowRef(0);
        const isHorizontal = computed(() => props.direction === 'horizontal');
        const { resizeRef: containerRef, contentRect: containerRect } = useResizeObserver();
        const { resizeRef: contentRef, contentRect } = useResizeObserver();
        const container = containerRef as Ref<HTMLElement | null | undefined>;
        const content = contentRef as Ref<HTMLElement | null | undefined>;

        // --- Mesures dans le sens de la rangée ------------------------------------------------------------------------
        const offsetSize = (el: HTMLElement): number => (isHorizontal.value ? el.offsetWidth : el.offsetHeight);
        const offsetPosition = (el: HTMLElement): number => (isHorizontal.value ? el.offsetLeft : el.offsetTop);
        const scrollSize = (el: HTMLElement): number => (isHorizontal.value ? el.scrollWidth : el.scrollHeight);
        const clientSize = (el: HTMLElement): number => (isHorizontal.value ? el.clientWidth : el.clientHeight);
        function scrollPosition(el: HTMLElement): number {
            if (!isHorizontal.value) return el.scrollTop;
            return isRtl.value ? el.scrollWidth - el.offsetWidth + el.scrollLeft : el.scrollLeft;
        }

        const indexOf = (id?: string): number => (id == null ? -1 : group.items.value.findIndex((item) => item.id === id));
        const lastSelectedIndex = computed(() => indexOf(group.selected.value[group.selected.value.length - 1]));

        let frame = -1;
        watch(
            () => [group.selected.value, containerRect.value, contentRect.value, isHorizontal.value],
            () => {
                cancelAnimationFrame(frame);
                frame = requestAnimationFrame(() => {
                    if (containerRect.value && contentRect.value) {
                        const size = isHorizontal.value ? 'width' : 'height';
                        containerSize.value = containerRect.value[size];
                        contentSize.value = contentRect.value[size];
                        isOverflowing.value = containerSize.value + 1 < contentSize.value;
                    }
                    if (props.scrollToActive && indexOf(group.selected.value[0]) >= 0 && content.value) {
                        scrollToChild(content.value.children[lastSelectedIndex.value] as HTMLElement | undefined, props.centerActive);
                    }
                });
            }
        );

        // --- Défilement -------------------------------------------------------------------------------------------------
        function scrollToChild(child: HTMLElement | undefined, center = false): void {
            const el = container.value;
            if (!el || !child) return;
            const start = offsetPosition(child);
            const size = offsetSize(child);
            const visible = offsetSize(el);
            const current = scrollPosition(el);
            let target = current;
            if (center) target = start - visible / 2 + size / 2;
            else if (current > start) target = start - size * 0.4;
            else if (current + visible < start + size) target = start - visible + size + size * 0.4;
            scrollToPosition(target);
        }
        function scrollToPosition(position: number): void {
            const el = container.value;
            if (!el) return;
            // Rien à faire défiler, ou quelques pixels seulement : pas d'animation saccadée.
            if (scrollSize(el) <= offsetSize(el) || Math.abs(position - scrollPosition(el)) < 16) return;
            const target = isHorizontal.value && isRtl.value ? el.scrollWidth - el.offsetWidth - position : position;
            scrollContainerTo(el, target, isHorizontal.value, isRtl.value);
        }
        function scrollTo(location: 'prev' | 'next'): void {
            const direction = isHorizontal.value && isRtl.value ? -1 : 1;
            let position = scrollOffset.value + (location === 'prev' ? -direction : direction) * containerSize.value;
            if (isHorizontal.value && isRtl.value && container.value) {
                position += container.value.scrollWidth - container.value.offsetWidth;
            }
            scrollToPosition(position);
        }
        function onScroll(e: Event): void {
            const { scrollTop, scrollLeft } = e.target as HTMLElement;
            scrollOffset.value = isHorizontal.value ? scrollLeft : scrollTop;
        }

        // --- Focus ------------------------------------------------------------------------------------------------------
        const isFocused = shallowRef(false);
        /** Clic sur une flèche : le focus qu'il donne ne doit pas faire défiler la rangée. */
        let ignoreFocusEvent = false;

        function siblingOf(el: Element | null, location: 'next' | 'prev'): Element | null {
            let sibling = el;
            do sibling = (location === 'next' ? sibling?.nextElementSibling : sibling?.previousElementSibling) ?? null;
            while (sibling?.hasAttribute('disabled'));
            return sibling;
        }
        function focus(location?: FocusLocation): void {
            const el = content.value;
            if (!el) return;
            let target: Element | null | undefined;
            if (!location) {
                target = focusableChildren(el)[0];
            } else if (location === 'next' || location === 'prev') {
                target = siblingOf(el.querySelector(':focus'), location);
                if (!target) return focus(location === 'next' ? 'first' : 'last');
            } else {
                target = location === 'first' ? el.firstElementChild : el.lastElementChild;
                if (target?.hasAttribute('disabled')) target = siblingOf(target, location === 'first' ? 'next' : 'prev');
            }
            (target as HTMLElement | null | undefined)?.focus({ preventScroll: true });
        }
        function onFocusin(e: FocusEvent): void {
            isFocused.value = true;
            if (!isOverflowing.value || !content.value) return;
            const path = e.composedPath();
            const child = [...content.value.children].find((item) => path.includes(item));
            if (child) scrollToChild(child as HTMLElement);
        }
        function onFocus(e: FocusEvent): void {
            if (!ignoreFocusEvent && !isFocused.value && !(e.relatedTarget && content.value?.contains(e.relatedTarget as Node))) focus();
            ignoreFocusEvent = false;
        }
        function onFocusAffixes(): void {
            ignoreFocusEvent = true;
        }
        function onKeydown(e: KeyboardEvent): void {
            if (!content.value) return;
            const inline: Record<string, FocusLocation> = isRtl.value
                ? { ArrowRight: 'prev', ArrowLeft: 'next' }
                : { ArrowRight: 'next', ArrowLeft: 'prev' };
            const keys: Record<string, FocusLocation> = {
                ...(isHorizontal.value ? inline : { ArrowDown: 'next', ArrowUp: 'prev' }),
                Home: 'first',
                End: 'last'
            };
            const location = keys[e.key];
            if (!location) return;
            e.preventDefault();
            focus(location);
        }

        // --- Flèches ----------------------------------------------------------------------------------------------------
        const hasOverflowOrScroll = computed(() => isOverflowing.value || Math.abs(scrollOffset.value) > 0);
        const hasAffixes = computed(() => {
            switch (props.showArrows) {
                case 'never':
                    return false;
                case 'always':
                    return true;
                case 'desktop':
                    return !mobile.value;
                case true:
                    return hasOverflowOrScroll.value;
                case 'mobile':
                    return mobile.value || hasOverflowOrScroll.value;
                default:
                    return !mobile.value && hasOverflowOrScroll.value;
            }
        });
        // Un pixel de réserve, perdu dans les arrondis.
        const hasPrev = computed(() => Math.abs(scrollOffset.value) > 1);
        const hasNext = computed(() => {
            if (!container.value || !hasOverflowOrScroll.value) return false;
            return scrollSize(container.value) - clientSize(container.value) - Math.abs(scrollOffset.value) > 1;
        });
        const slotProps = computed(() => ({
            next: group.next,
            prev: group.prev,
            select: group.select,
            isSelected: group.isSelected
        }));
        expose({ selected: group.selected, scrollTo, scrollOffset, focus, hasPrev, hasNext });
        provideSubDefaults();

        const arrow = (location: 'prev' | 'next', isEnabled: boolean) =>
            h(
                'div',
                {
                    key: location,
                    class: [`v-slide-group__${location}`, { [`v-slide-group__${location}--disabled`]: !isEnabled }],
                    onMousedown: onFocusAffixes,
                    onClick: () => isEnabled && scrollTo(location)
                },
                [
                    slots[location]?.(slotProps.value) ??
                        h(FadeTransition, null, {
                            default: () => [h(AppIcon, { icon: (location === 'prev') !== isRtl.value ? props.prevIcon : props.nextIcon })]
                        })
                ]
            );

        return () =>
            h(
                props.tag as string,
                {
                    class: [
                        'v-slide-group',
                        {
                            'v-slide-group--vertical': !isHorizontal.value,
                            'v-slide-group--has-affixes': hasAffixes.value,
                            'v-slide-group--is-overflowing': isOverflowing.value
                        },
                        displayClasses.value,
                        props.class
                    ],
                    style: props.style,
                    tabindex: isFocused.value || group.selected.value.length ? -1 : 0,
                    onFocus
                },
                {
                    default: () => [
                        hasAffixes.value && arrow('prev', hasPrev.value),
                        h(
                            'div',
                            { key: 'container', ref: containerRef, class: ['v-slide-group__container', props.contentClass], onScroll },
                            [
                                h(
                                    'div',
                                    {
                                        ref: contentRef,
                                        class: 'v-slide-group__content',
                                        onFocusin,
                                        onFocusout: () => (isFocused.value = false),
                                        onKeydown
                                    },
                                    [slots.default?.(slotProps.value)]
                                )
                            ]
                        ),
                        hasAffixes.value && arrow('next', hasNext.value)
                    ]
                }
            );
    }
});
