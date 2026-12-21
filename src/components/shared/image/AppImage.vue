<script lang="ts">
/**
 * Image (`v-img`), maison (sortie de Vuetify, phase 3) : reprise de `VImg` de Vuetify 3.12.8 (licence MIT), même
 * boîte à proportions, chargement différé (`v-intersect`), fondu et états (`idle`, `loading`, `loaded`, `error`).
 * Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VImg/VImg.css';
import 'vuetify/lib/components/VResponsive/VResponsive.css';
import {
    computed,
    defineComponent,
    Fragment,
    getCurrentInstance,
    h,
    mergeProps,
    nextTick,
    onBeforeMount,
    onBeforeUnmount,
    ref,
    shallowRef,
    toRef,
    vShow,
    watch,
    withDirectives,
    type PropType
} from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { vIntersect } from '@/components/shared/kit/observers';
import { convertToUnit, roundedProps, useBackgroundColor, useRounded } from '@/components/shared/kit/styling';
import { MaybeTransition, transitionProps } from '@/components/shared/kit/transition';
import KitResponsive, { RESPONSIVE_PROP_KEYS, responsiveProps } from './KitResponsive';

type ImageState = 'idle' | 'loading' | 'loaded' | 'error';
interface SrcObject {
    src?: string;
    srcset?: string;
    lazySrc?: string;
    aspect: number;
}

const SUPPORTS_INTERSECTION = typeof window !== 'undefined' && 'IntersectionObserver' in window;

export default defineComponent({
    name: 'AppImage',
    props: {
        absolute: Boolean,
        alt: String,
        cover: Boolean,
        color: String,
        draggable: { type: [Boolean, String] as PropType<boolean | 'true' | 'false'>, default: undefined },
        eager: Boolean,
        gradient: String,
        imageClass: null,
        lazySrc: String,
        options: {
            type: Object as PropType<IntersectionObserverInit>,
            default: () => ({ root: undefined, rootMargin: undefined, threshold: undefined })
        },
        sizes: String,
        src: { type: [String, Object] as PropType<string | SrcObject>, default: '' },
        crossorigin: String as PropType<'' | 'anonymous' | 'use-credentials'>,
        referrerpolicy: String as PropType<ReferrerPolicy>,
        srcset: String,
        position: String,
        ...responsiveProps,
        ...roundedProps,
        ...transitionProps(),
        ...asProp
    },
    emits: ['loadstart', 'load', 'error'],
    setup(rawProps, { emit, slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VImg');
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.color);
        const { roundedClasses } = useRounded(props, 'v-img');
        const vm = getCurrentInstance()!;
        const currentSrc = shallowRef('');
        const image = ref<HTMLImageElement>();
        const state = shallowRef<ImageState>(props.eager ? 'loading' : 'idle');
        const naturalWidth = shallowRef<number>();
        const naturalHeight = shallowRef<number>();

        const normalisedSrc = computed<SrcObject>(() =>
            props.src && typeof props.src === 'object'
                ? {
                      src: props.src.src,
                      srcset: props.srcset || props.src.srcset,
                      lazySrc: props.lazySrc || props.src.lazySrc,
                      aspect: Number(props.aspectRatio || props.src.aspect || 0)
                  }
                : { src: props.src, srcset: props.srcset, lazySrc: props.lazySrc, aspect: Number(props.aspectRatio || 0) }
        );
        const aspectRatio = computed(() => normalisedSrc.value.aspect || naturalWidth.value! / naturalHeight.value! || 0);

        watch(
            () => props.src,
            () => {
                init(state.value !== 'idle');
            }
        );
        watch(aspectRatio, (val, oldVal) => {
            if (!val && oldVal && image.value) pollForSize(image.value);
        });

        onBeforeMount(() => init());

        function init(isIntersecting?: boolean) {
            if (props.eager && isIntersecting) return;
            if (SUPPORTS_INTERSECTION && !isIntersecting && !props.eager) return;
            state.value = 'loading';
            if (normalisedSrc.value.lazySrc) {
                const lazyImg = new Image();
                lazyImg.src = normalisedSrc.value.lazySrc;
                pollForSize(lazyImg, null);
            }
            if (!normalisedSrc.value.src) return;
            nextTick(() => {
                emit('loadstart', image.value?.currentSrc || normalisedSrc.value.src);
                setTimeout(() => {
                    if (vm.isUnmounted) return;
                    if (image.value?.complete) {
                        if (!image.value.naturalWidth) onError();
                        if (state.value === 'error') return;
                        if (!aspectRatio.value) pollForSize(image.value, null);
                        if (state.value === 'loading') onLoad();
                    } else {
                        if (!aspectRatio.value) pollForSize(image.value!);
                        getSrc();
                    }
                });
            });
        }

        function onLoad() {
            if (vm.isUnmounted) return;
            getSrc();
            pollForSize(image.value!);
            state.value = 'loaded';
            emit('load', image.value?.currentSrc || normalisedSrc.value.src);
        }

        function onError() {
            if (vm.isUnmounted) return;
            state.value = 'error';
            emit('error', image.value?.currentSrc || normalisedSrc.value.src);
        }

        function getSrc() {
            const img = image.value;
            if (img) currentSrc.value = img.currentSrc || img.src;
        }

        let timer = -1;
        onBeforeUnmount(() => {
            clearTimeout(timer);
        });

        function pollForSize(img: HTMLImageElement, timeout: number | null = 100) {
            const poll = () => {
                clearTimeout(timer);
                if (vm.isUnmounted) return;
                const { naturalHeight: imgHeight, naturalWidth: imgWidth } = img;
                if (imgHeight || imgWidth) {
                    naturalWidth.value = imgWidth;
                    naturalHeight.value = imgHeight;
                } else if (!img.complete && state.value === 'loading' && timeout != null) {
                    timer = window.setTimeout(poll, timeout);
                } else if (img.currentSrc.endsWith('.svg') || img.currentSrc.startsWith('data:image/svg+xml')) {
                    naturalWidth.value = 1;
                    naturalHeight.value = 1;
                }
            };
            poll();
        }

        const containClasses = toRef(() => ({ 'v-img__img--cover': props.cover, 'v-img__img--contain': !props.cover }));

        const genImage = () => {
            if (!normalisedSrc.value.src || state.value === 'idle') return null;
            const img = h('img', {
                class: ['v-img__img', containClasses.value, props.imageClass],
                style: { objectPosition: props.position },
                crossorigin: props.crossorigin,
                src: normalisedSrc.value.src,
                srcset: normalisedSrc.value.srcset,
                alt: props.alt,
                referrerpolicy: props.referrerpolicy,
                draggable: props.draggable,
                sizes: props.sizes,
                ref: image,
                onLoad,
                onError
            });
            const sources = slots.sources?.();
            return h(
                MaybeTransition,
                { transition: props.transition, appear: true },
                {
                    default: () => [
                        withDirectives(sources ? h('picture', { class: 'v-img__picture' }, [sources, img]) : img, [
                            [vShow, state.value === 'loaded']
                        ])
                    ]
                }
            );
        };

        const genPreloadImage = () =>
            h(
                MaybeTransition,
                { transition: props.transition },
                {
                    default: () => [
                        normalisedSrc.value.lazySrc &&
                            state.value !== 'loaded' &&
                            h('img', {
                                class: ['v-img__img', 'v-img__img--preload', containClasses.value],
                                style: { objectPosition: props.position },
                                crossorigin: props.crossorigin,
                                src: normalisedSrc.value.lazySrc,
                                alt: props.alt,
                                referrerpolicy: props.referrerpolicy,
                                draggable: props.draggable
                            })
                    ]
                }
            );

        const genPlaceholder = () => {
            if (!slots.placeholder) return null;
            return h(
                MaybeTransition,
                { transition: props.transition, appear: true },
                {
                    default: () => [
                        (state.value === 'loading' || (state.value === 'error' && !slots.error)) &&
                            h('div', { class: 'v-img__placeholder' }, [slots.placeholder!()])
                    ]
                }
            );
        };

        const genError = () => {
            if (!slots.error) return null;
            return h(
                MaybeTransition,
                { transition: props.transition, appear: true },
                { default: () => [state.value === 'error' && h('div', { class: 'v-img__error' }, [slots.error!()])] }
            );
        };

        const genGradient = () => {
            if (!props.gradient) return null;
            return h('div', { class: 'v-img__gradient', style: { backgroundImage: `linear-gradient(${props.gradient})` } });
        };

        const isBooted = shallowRef(false);
        {
            const stop = watch(aspectRatio, (val) => {
                if (val) {
                    // Comme Vuetify : deux images d'animation (nextTick ne suffit pas).
                    requestAnimationFrame(() => {
                        requestAnimationFrame(() => {
                            isBooted.value = true;
                        });
                    });
                    stop();
                }
            });
        }

        provideSubDefaults();

        return () => {
            const filtered: Record<string, unknown> = {};
            for (const key of RESPONSIVE_PROP_KEYS) {
                if (Object.prototype.hasOwnProperty.call(props, key)) filtered[key] = (props as Record<string, unknown>)[key];
            }
            return withDirectives(
                h(
                    KitResponsive,
                    mergeProps(
                        {
                            class: [
                                'v-img',
                                {
                                    'v-img--absolute': props.absolute,
                                    'v-img--booting': !isBooted.value,
                                    'v-img--fit-content': props.width === 'fit-content'
                                },
                                backgroundColorClasses.value,
                                roundedClasses.value,
                                props.class
                            ],
                            style: [
                                { width: convertToUnit(props.width === 'auto' ? naturalWidth.value : props.width) },
                                backgroundColorStyles.value,
                                props.style
                            ]
                        },
                        filtered,
                        { aspectRatio: aspectRatio.value, 'aria-label': props.alt, role: props.alt ? 'img' : undefined }
                    ),
                    {
                        additional: () =>
                            h(Fragment, null, [h(genImage), h(genPreloadImage), h(genGradient), h(genPlaceholder), h(genError)]),
                        default: slots.default
                    }
                ),
                [[vIntersect, { handler: init, options: props.options }, undefined, { once: true }]]
            );
        };
    }
});
</script>
