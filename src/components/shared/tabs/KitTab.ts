import '@/scss/components/tab.css';
import { computed, defineComponent, Fragment, h, mergeProps, ref, type ComponentPublicInstance, type PropType } from 'vue';
import AppButton from '@/components/shared/button/AppButton.vue';
import { animate, standardEasing } from '@/components/shared/kit/animation';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import type { GroupItemProvide } from '@/components/shared/kit/group';
import { filterProps, forwardedKeys, forwardRefs, omit } from '@/components/shared/kit/inputHelpers';
import { useTextColor } from '@/components/shared/kit/styling';

/**
 * Onglet (`kit-tab`), maison : reprise de `VTab` de Vuetify 3.12.8 (licence MIT) : un
 * `AppButton` `role="tab"`, avec le trait qui glisse de l'ancien onglet au nouveau. Non repris, faute d'usage : `inset` et
 * les autres animations du trait (`fade`, `grow`).
 */
export const TABS_KEY = Symbol.for('app:kit-tabs');

const buttonProps = (AppButton as unknown as { props: Record<string, object> }).props;
const BUTTON_KEYS = forwardedKeys(omit(buttonProps, ['_as']));

interface TabProps {
    [key: string]: unknown;
    fixed: boolean;
    sliderColor?: string;
    hideSlider: boolean;
    direction: 'horizontal' | 'vertical';
    text?: string | number | boolean;
    class?: unknown;
    style?: unknown;
}

export default defineComponent({
    name: 'KitTab',
    props: {
        fixed: Boolean,
        sliderColor: String,
        hideSlider: Boolean,
        direction: { type: String as PropType<'horizontal' | 'vertical'>, default: 'horizontal' },
        ...omit(buttonProps, ['active', 'block', 'flat', 'location', 'position', 'symbol']),
        selectedClass: { type: String, default: 'kit-tab--selected' },
        variant: { type: String, default: 'text' },
        ...asProp
    },
    setup(rawProps, { attrs, slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps as unknown as TabProps, 'KitTab');
        const { textColorClasses, textColorStyles } = useTextColor(() => props.sliderColor);
        const rootEl = ref<(ComponentPublicInstance & { group: GroupItemProvide | null }) | null>(null);
        const sliderEl = ref<HTMLElement>();
        const isSelected = computed(() => rootEl.value?.group?.isSelected.value ?? false);

        /** Trait qui part de l'onglet précédent, s'étire puis se cale sous le nouveau. */
        function slide(nextEl: HTMLElement, prevEl: Element): Record<string, string[]> {
            const isHorizontal = props.direction === 'horizontal';
            const [start, end, size, axis] = isHorizontal
                ? (['left', 'right', 'width', 'X'] as const)
                : (['top', 'bottom', 'height', 'Y'] as const);
            const prevBox = prevEl.getBoundingClientRect();
            const nextBox = nextEl.getBoundingClientRect();
            const delta = prevBox[start] > nextBox[start] ? prevBox[end] - nextBox[end] : prevBox[start] - nextBox[start];
            const origin = delta > 0 ? end : delta < 0 ? start : 'center';
            const stretched = Math.abs(delta) + (delta < 0 ? prevBox[size] : nextBox[size]);
            const scale = stretched / Math.max(prevBox[size], nextBox[size]) || 0;
            const initialScale = prevBox[size] / nextBox[size] || 0;
            const sigma = 1.5;
            return {
                transform: [
                    `translate${axis}(${delta}px) scale${axis}(${initialScale})`,
                    `translate${axis}(${delta / sigma}px) scale${axis}(${(scale - 1) / sigma + 1})`,
                    'none'
                ],
                transformOrigin: Array(3).fill(origin) as string[]
            };
        }
        function updateSlider({ value }: { value: boolean }): void {
            if (!value) return;
            const prevEl = (rootEl.value?.$el as HTMLElement | undefined)?.parentElement?.querySelector(
                '.kit-tab--selected .kit-tab__slider'
            );
            const nextEl = sliderEl.value;
            if (!prevEl || !nextEl) return;
            const color = getComputedStyle(prevEl).backgroundColor;
            animate(nextEl, { backgroundColor: [color, color], ...slide(nextEl, prevEl) }, { duration: 225, easing: standardEasing });
        }
        expose(forwardRefs({}, rootEl));
        provideSubDefaults();

        return () =>
            h(
                AppButton,
                mergeProps(
                    {
                        symbol: TABS_KEY,
                        ref: rootEl,
                        class: ['kit-tab', props.class],
                        style: props.style,
                        tabindex: isSelected.value ? 0 : -1,
                        role: 'tab',
                        'aria-selected': String(isSelected.value),
                        active: false
                    } as Record<string, unknown>,
                    filterProps(props, BUTTON_KEYS),
                    attrs,
                    { block: props.fixed, maxWidth: props.fixed ? 300 : undefined, 'onGroup:selected': updateSlider }
                ),
                {
                    ...slots,
                    default: () =>
                        h(Fragment, null, [
                            slots.default?.() ?? (props.text as string | undefined),
                            !props.hideSlider &&
                                h('div', {
                                    ref: sliderEl,
                                    class: ['kit-tab__slider', textColorClasses.value],
                                    style: [textColorStyles.value]
                                })
                        ])
                }
            );
    }
});
