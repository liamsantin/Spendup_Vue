<script lang="ts">
/**
 * Indicateur circulaire (`v-progress-circular`), maison (sortie de Vuetify, phase 3) : reprise de `VProgressCircular`
 * de Vuetify 3.12.8 (licence MIT), même SVG (cercle de fond et de progression), mêmes classes et ARIA. Usages :
 * docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VProgressCircular/VProgressCircular.css';
import { computed, defineComponent, h, onMounted, ref, shallowRef, toRef, watchEffect, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { clamp, PREFERS_REDUCED_MOTION, useIntersectionObserver, useResizeObserver } from '@/components/shared/kit/observers';
import { componentProps, convertToUnit, sizeProps, useSize, useTextColor } from '@/components/shared/kit/styling';
import { provideTheme, themeProps } from '@/components/shared/kit/theme';

const MAGIC_RADIUS_CONSTANT = 20;
const CIRCUMFERENCE = 2 * Math.PI * MAGIC_RADIUS_CONSTANT;

export default defineComponent({
    name: 'AppProgressCircular',
    props: {
        bgColor: String,
        color: String,
        indeterminate: [Boolean, String],
        rounded: Boolean,
        modelValue: { type: [Number, String], default: 0 },
        rotate: { type: [Number, String], default: 0 },
        width: { type: [Number, String], default: 4 },
        ...componentProps,
        reveal: { type: [Boolean, Object] as PropType<boolean | { duration?: number }>, default: false },
        ...sizeProps(),
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...themeProps,
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VProgressCircular');
        const root = ref<HTMLElement>();
        const { themeClasses } = provideTheme(props);
        const { sizeClasses, sizeStyles } = useSize(props, 'v-progress-circular');
        const { textColorClasses, textColorStyles } = useTextColor(() => props.color);
        const { textColorClasses: underlayColorClasses, textColorStyles: underlayColorStyles } = useTextColor(() => props.bgColor);
        const { intersectionRef, isIntersecting } = useIntersectionObserver();
        const { resizeRef, contentRect } = useResizeObserver();

        // `useReveal` de Vuetify (apparition progressive).
        const revealDuration = toRef(() => (typeof props.reveal === 'object' ? Math.max(0, Number(props.reveal.duration ?? 900)) : 900));
        const revealState = shallowRef<'initial' | 'pending' | 'done' | 'disabled'>(props.reveal ? 'initial' : 'disabled');
        onMounted(async () => {
            if (props.reveal) {
                revealState.value = 'initial';
                await new Promise((resolve) => requestAnimationFrame(resolve));
                revealState.value = 'pending';
                await new Promise((resolve) => setTimeout(resolve, revealDuration.value));
                revealState.value = 'done';
            }
        });

        const normalizedValue = toRef(() => (revealState.value === 'initial' ? 0 : clamp(parseFloat(props.modelValue as string), 0, 100)));
        const width = toRef(() => Number(props.width));
        const size = toRef(() =>
            sizeStyles.value ? Number(props.size) : contentRect.value ? contentRect.value.width : Math.max(width.value, 32)
        );
        const diameter = toRef(() => (MAGIC_RADIUS_CONSTANT / (1 - width.value / size.value)) * 2);
        const strokeWidth = toRef(() => (width.value / size.value) * diameter.value);
        const strokeDashOffset = toRef(() => {
            const baseLength = ((100 - normalizedValue.value) / 100) * CIRCUMFERENCE;
            return props.rounded && normalizedValue.value > 0 && normalizedValue.value < 100
                ? convertToUnit(Math.min(CIRCUMFERENCE - 0.01, baseLength + strokeWidth.value))
                : convertToUnit(baseLength);
        });
        const startAngle = computed(() => {
            const baseAngle = Number(props.rotate);
            return props.rounded ? baseAngle + (strokeWidth.value / 2 / CIRCUMFERENCE) * 360 : baseAngle;
        });

        watchEffect(() => {
            intersectionRef.value = root.value;
            resizeRef.value = root.value;
        });
        provideSubDefaults();

        return () =>
            h(
                props.tag as string,
                {
                    ref: root,
                    class: [
                        'v-progress-circular',
                        {
                            'v-progress-circular--indeterminate': !!props.indeterminate,
                            'v-progress-circular--visible': isIntersecting.value,
                            'v-progress-circular--disable-shrink':
                                props.indeterminate && (props.indeterminate === 'disable-shrink' || PREFERS_REDUCED_MOTION()),
                            'v-progress-circular--revealing': ['initial', 'pending'].includes(revealState.value)
                        },
                        themeClasses.value,
                        sizeClasses.value,
                        textColorClasses.value,
                        props.class
                    ],
                    style: [
                        sizeStyles.value,
                        textColorStyles.value,
                        { '--progress-reveal-duration': `${revealDuration.value}ms` },
                        props.style
                    ],
                    role: 'progressbar',
                    'aria-valuemin': '0',
                    'aria-valuemax': '100',
                    'aria-valuenow': props.indeterminate ? undefined : normalizedValue.value
                },
                {
                    default: () => [
                        h(
                            'svg',
                            {
                                style: { transform: `rotate(calc(-90deg + ${startAngle.value}deg))` },
                                xmlns: 'http://www.w3.org/2000/svg',
                                viewBox: `0 0 ${diameter.value} ${diameter.value}`
                            },
                            [
                                h('circle', {
                                    class: ['v-progress-circular__underlay', underlayColorClasses.value],
                                    style: underlayColorStyles.value,
                                    fill: 'transparent',
                                    cx: '50%',
                                    cy: '50%',
                                    r: MAGIC_RADIUS_CONSTANT,
                                    'stroke-width': strokeWidth.value,
                                    'stroke-dasharray': CIRCUMFERENCE,
                                    'stroke-dashoffset': 0
                                }),
                                h('circle', {
                                    class: 'v-progress-circular__overlay',
                                    fill: 'transparent',
                                    cx: '50%',
                                    cy: '50%',
                                    r: MAGIC_RADIUS_CONSTANT,
                                    'stroke-width': strokeWidth.value,
                                    'stroke-dasharray': CIRCUMFERENCE,
                                    'stroke-dashoffset': strokeDashOffset.value,
                                    'stroke-linecap': props.rounded ? 'round' : undefined
                                })
                            ]
                        ),
                        slots.default &&
                            h('div', { class: 'v-progress-circular__content' }, [slots.default({ value: normalizedValue.value })])
                    ]
                }
            );
    }
});
</script>
