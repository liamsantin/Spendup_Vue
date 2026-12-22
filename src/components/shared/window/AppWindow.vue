<script lang="ts">
/**
 * Panneaux affichés un à la fois (`v-window`), maison (sortie de Vuetify, phase 6) : reprise de `VWindow` de Vuetify
 * 3.12.8 (licence MIT), mêmes classes, glissement, hauteur animée, balayage au doigt et position de défilement gardée.
 * Non repris, faute d'usage : les flèches (`show-arrows`). Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VWindow/VWindow.css';
import { computed, defineComponent, h, nextTick, provide, ref, shallowRef, toRef, watch, withDirectives, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { groupProps, useGroup } from '@/components/shared/kit/groupRoot';
import { PREFERS_REDUCED_MOTION } from '@/components/shared/kit/observers';
import { getScrollParent } from '@/components/shared/kit/scrollParent';
import { componentProps, convertToUnit, tagProps } from '@/components/shared/kit/styling';
import { provideTheme, themeProps, useRtl } from '@/components/shared/kit/theme';
import { vTouch, type TouchHandlers } from '@/components/shared/kit/touch';
import { WINDOW_GROUP_KEY, WINDOW_KEY, type WindowProvide } from './windowContext';

export default defineComponent({
    name: 'AppWindow',
    props: {
        ...groupProps({ selectedClass: 'v-window-item--active', mandatory: 'force' }),
        continuous: Boolean,
        reverse: Boolean,
        touch: { type: [Object, Boolean] as PropType<TouchHandlers | boolean>, default: undefined },
        direction: { type: String as PropType<'horizontal' | 'vertical'>, default: 'horizontal' },
        crossfade: Boolean,
        transitionDuration: Number,
        ...componentProps,
        ...tagProps(),
        ...themeProps,
        ...asProp
    },
    emits: ['update:modelValue'],
    setup(rawProps, { slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VWindow');
        const { themeClasses } = provideTheme(props);
        const { isRtl } = useRtl();
        const group = useGroup(props, WINDOW_GROUP_KEY);
        const rootRef = ref<HTMLElement>();
        const isRtlReverse = computed(() => (isRtl.value ? !props.reverse : props.reverse));
        const isReversed = shallowRef(false);
        const transition = computed(() => {
            if (props.crossfade) return 'v-window-crossfade-transition';
            const axis = props.direction === 'vertical' ? 'y' : 'x';
            const reverse = isRtlReverse.value ? !isReversed.value : isReversed.value;
            return `v-window-${axis}${reverse ? '-reverse' : ''}-transition`;
        });
        const transitionCount = shallowRef(0);
        const transitionHeight = ref<string>();
        const activeIndex = computed(() => group.items.value.findIndex((item) => group.selected.value.includes(item.id)));

        // Avant la mise à jour du DOM : sens du glissement, et position de défilement à rétablir ensuite.
        watch(
            activeIndex,
            (newVal, oldVal) => {
                const scrollParent = oldVal >= 0 ? getScrollParent(rootRef.value) : undefined;
                const left = scrollParent?.scrollLeft ?? 0;
                const top = scrollParent?.scrollTop ?? 0;
                const lastIndex = group.items.value.length - 1;
                if (lastIndex <= 1) isReversed.value = newVal < oldVal;
                else if (newVal === lastIndex && oldVal === 0) isReversed.value = false;
                else if (newVal === 0 && oldVal === lastIndex) isReversed.value = true;
                else isReversed.value = newVal < oldVal;

                const restoreScroll = (): void => {
                    if (scrollParent && scrollParent.scrollTop !== top) scrollParent.scrollTo({ left, top, behavior: 'instant' });
                };
                nextTick(() => {
                    if (!scrollParent) return;
                    restoreScroll();
                    requestAnimationFrame(restoreScroll);
                });
            },
            { flush: 'sync' }
        );

        provide<WindowProvide>(WINDOW_KEY, { transition, isReversed, transitionCount, transitionHeight, rootRef });

        const canMoveBack = toRef(() => props.continuous || activeIndex.value !== 0);
        const canMoveForward = toRef(() => props.continuous || activeIndex.value !== group.items.value.length - 1);
        const prev = (): void => {
            if (canMoveBack.value) group.prev();
        };
        const next = (): void => {
            if (canMoveForward.value) group.next();
        };
        const touchOptions = computed<TouchHandlers | false>(() => {
            if (props.touch === false) return false;
            return {
                left: () => (isRtlReverse.value ? prev() : next()),
                right: () => (isRtlReverse.value ? next() : prev()),
                start: ({ originalEvent }) => originalEvent.stopPropagation(),
                ...(props.touch === true ? {} : props.touch)
            };
        });
        expose({ group });
        provideSubDefaults();

        return () =>
            withDirectives(
                h(
                    props.tag as string,
                    {
                        ref: rootRef,
                        class: ['v-window', { 'v-window--crossfade': !!props.crossfade }, themeClasses.value, props.class],
                        style: [
                            props.style,
                            {
                                '--v-window-transition-duration': PREFERS_REDUCED_MOTION()
                                    ? null
                                    : convertToUnit(props.transitionDuration, 'ms')
                            }
                        ]
                    },
                    {
                        default: () => [
                            h('div', { class: 'v-window__container', style: { height: transitionHeight.value } }, [
                                slots.default?.({ group }),
                                false
                            ]),
                            slots.additional?.({ group })
                        ]
                    }
                ),
                [[vTouch, touchOptions.value]]
            );
    }
});
</script>
