<script lang="ts">
/**
 * Barre de progression (`v-progress-linear`), maison (sortie de Vuetify, phase 3) : reprise de `VProgressLinear` de
 * Vuetify 3.12.8 (licence MIT), mêmes couches (fond, tampon, barre ou barres indéterminées), même ARIA. Usages :
 * docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VProgressLinear/VProgressLinear.css';
import { computed, defineComponent, h, ref, shallowRef, Transition, watchEffect, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { clamp, useIntersectionObserver, useProxiedModel, useResizeObserver, useToggleScope } from '@/components/shared/kit/observers';
import {
    componentProps,
    convertToUnit,
    locationProps,
    roundedProps,
    useBackgroundColor,
    useLocation,
    useRounded,
    useTextColor
} from '@/components/shared/kit/styling';
import { provideTheme, themeProps, useRtl } from '@/components/shared/kit/theme';

export default defineComponent({
    name: 'AppProgressLinear',
    props: {
        absolute: Boolean,
        active: { type: Boolean, default: true },
        bgColor: String,
        bgOpacity: [Number, String],
        bufferValue: { type: [Number, String], default: 0 },
        bufferColor: String,
        bufferOpacity: [Number, String],
        clickable: Boolean,
        color: String,
        height: { type: [Number, String], default: 4 },
        indeterminate: Boolean,
        max: { type: [Number, String], default: 100 },
        modelValue: { type: [Number, String], default: 0 },
        opacity: [Number, String],
        reverse: Boolean,
        stream: Boolean,
        striped: Boolean,
        roundedBar: Boolean,
        chunkCount: { type: [Number, String], default: null },
        chunkWidth: { type: [Number, String], default: null },
        chunkGap: { type: [Number, String], default: 4 },
        ...componentProps,
        ...locationProps('top'),
        ...roundedProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...themeProps,
        ...asProp
    },
    emits: ['update:modelValue'],
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VProgressLinear');
        const root = ref<HTMLElement>();
        const progress = useProxiedModel<number | string>(props, 'modelValue');
        const { isRtl, rtlClasses } = useRtl();
        const { themeClasses } = provideTheme(props);
        const { locationStyles } = useLocation(props);
        const { textColorClasses, textColorStyles } = useTextColor(() => props.color);
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.bgColor || props.color);
        const { backgroundColorClasses: bufferColorClasses, backgroundColorStyles: bufferColorStyles } = useBackgroundColor(
            () => props.bufferColor || props.bgColor || props.color
        );
        const { backgroundColorClasses: barColorClasses, backgroundColorStyles: barColorStyles } = useBackgroundColor(() => props.color);
        const { roundedClasses } = useRounded(props, 'v-progress-linear');
        const { intersectionRef, isIntersecting } = useIntersectionObserver();
        const max = computed(() => parseFloat(props.max as string));
        const height = computed(() => parseFloat(props.height as string));
        const normalizedBuffer = computed(() => clamp((parseFloat(props.bufferValue as string) / max.value) * 100, 0, 100));
        const normalizedValue = computed(() => clamp((parseFloat(progress.value as string) / max.value) * 100, 0, 100));
        const isReversed = computed(() => isRtl.value !== props.reverse);
        const transition = computed(() => (props.indeterminate ? 'fade-transition' : 'slide-x-transition'));
        const containerWidth = shallowRef(0);

        // `useChunks` de Vuetify (barre en segments).
        const hasChunks = computed(() => !!props.chunkCount || !!props.chunkWidth);
        const chunkWidth = computed(() => {
            const containerSize = containerWidth.value;
            if (!containerSize) return 0;
            if (!props.chunkCount) return Number(props.chunkWidth);
            const count = Number(props.chunkCount);
            return (containerSize - Number(props.chunkGap) * (count - 1)) / count;
        });
        const chunkGap = computed(() => Number(props.chunkGap));
        const chunksMaskStyles = computed(() => {
            if (!hasChunks.value) return {};
            const chunkGapPx = convertToUnit(chunkGap.value);
            const chunkWidthPx = convertToUnit(chunkWidth.value);
            return {
                maskRepeat: 'repeat-x',
                maskImage: `linear-gradient(90deg, #000, #000 ${chunkWidthPx}, transparent ${chunkWidthPx}, transparent)`,
                maskSize: `calc(${chunkWidthPx} + ${chunkGapPx}) 100%`
            };
        });
        function snapValueToChunk(val: number): number {
            const containerSize = containerWidth.value;
            if (!containerSize) return val;
            const gapRelativeSize = (100 * chunkGap.value) / containerSize;
            const chunkRelativeSize = (100 * (chunkWidth.value + chunkGap.value)) / containerSize;
            const filledChunks = Math.floor((val + gapRelativeSize) / chunkRelativeSize + 1e-9);
            return clamp(filledChunks * chunkRelativeSize - gapRelativeSize / 2, 0, 100);
        }

        useToggleScope(hasChunks, () => {
            const { resizeRef } = useResizeObserver((entries) => (containerWidth.value = entries[0]!.contentRect.width));
            watchEffect(() => (resizeRef.value = root.value));
        });
        const bufferWidth = computed(() => (hasChunks.value ? snapValueToChunk(normalizedBuffer.value) : normalizedBuffer.value));
        const barWidth = computed(() => (hasChunks.value ? snapValueToChunk(normalizedValue.value) : normalizedValue.value));

        function handleClick(e: MouseEvent) {
            if (!intersectionRef.value) return;
            const { left, right, width } = intersectionRef.value.getBoundingClientRect();
            const value = isReversed.value ? width - e.clientX + (right - width) : e.clientX - left;
            progress.value = Math.round((value / width) * max.value);
        }

        watchEffect(() => {
            intersectionRef.value = root.value;
        });
        provideSubDefaults();

        return () =>
            h(
                props.tag as string,
                {
                    ref: root,
                    class: [
                        'v-progress-linear',
                        {
                            'v-progress-linear--absolute': props.absolute,
                            'v-progress-linear--active': props.active && isIntersecting.value,
                            'v-progress-linear--reverse': isReversed.value,
                            'v-progress-linear--rounded': props.rounded,
                            'v-progress-linear--rounded-bar': props.roundedBar,
                            'v-progress-linear--striped': props.striped,
                            'v-progress-linear--clickable': props.clickable
                        },
                        roundedClasses.value,
                        themeClasses.value,
                        rtlClasses.value,
                        props.class
                    ],
                    style: [
                        {
                            bottom: props.location === 'bottom' ? 0 : undefined,
                            top: props.location === 'top' ? 0 : undefined,
                            height: props.active ? convertToUnit(height.value) : 0,
                            '--v-progress-linear-height': convertToUnit(height.value),
                            ...(props.absolute ? locationStyles.value : {})
                        },
                        chunksMaskStyles.value,
                        props.style
                    ],
                    role: 'progressbar',
                    'aria-hidden': props.active ? 'false' : 'true',
                    'aria-valuemin': '0',
                    'aria-valuemax': props.max,
                    'aria-valuenow': props.indeterminate ? undefined : Math.min(parseFloat(progress.value as string), max.value),
                    onClick: props.clickable && handleClick
                },
                {
                    default: () => [
                        props.stream &&
                            h('div', {
                                key: 'stream',
                                class: ['v-progress-linear__stream', textColorClasses.value],
                                style: {
                                    ...textColorStyles.value,
                                    [isReversed.value ? 'left' : 'right']: convertToUnit(-height.value),
                                    borderTop: `${convertToUnit(height.value / 2)} dotted`,
                                    opacity: props.bufferOpacity != null ? parseFloat(props.bufferOpacity as string) : undefined,
                                    top: `calc(50% - ${convertToUnit(height.value / 4)})`,
                                    width: convertToUnit(100 - normalizedBuffer.value, '%'),
                                    '--v-progress-linear-stream-to': convertToUnit(height.value * (isReversed.value ? 1 : -1))
                                }
                            }),
                        h('div', {
                            class: ['v-progress-linear__background', backgroundColorClasses.value],
                            style: [
                                backgroundColorStyles.value,
                                {
                                    opacity: props.bgOpacity != null ? parseFloat(props.bgOpacity as string) : undefined,
                                    width: props.stream ? 0 : undefined
                                }
                            ]
                        }),
                        h('div', {
                            class: ['v-progress-linear__buffer', bufferColorClasses.value],
                            style: [
                                bufferColorStyles.value,
                                {
                                    opacity: props.bufferOpacity != null ? parseFloat(props.bufferOpacity as string) : undefined,
                                    width: convertToUnit(bufferWidth.value, '%')
                                }
                            ]
                        }),
                        h(
                            Transition,
                            { name: transition.value },
                            {
                                default: () => [
                                    !props.indeterminate
                                        ? h('div', {
                                              class: ['v-progress-linear__determinate', barColorClasses.value],
                                              style: [barColorStyles.value, { width: convertToUnit(barWidth.value, '%') }]
                                          })
                                        : h(
                                              'div',
                                              { class: 'v-progress-linear__indeterminate' },
                                              ['long', 'short'].map((bar) =>
                                                  h('div', {
                                                      key: bar,
                                                      class: ['v-progress-linear__indeterminate', bar, barColorClasses.value],
                                                      style: barColorStyles.value
                                                  })
                                              )
                                          )
                                ]
                            }
                        ),
                        slots.default &&
                            h('div', { class: 'v-progress-linear__content' }, [
                                slots.default({ value: normalizedValue.value, buffer: normalizedBuffer.value })
                            ])
                    ]
                }
            );
    }
});
</script>
