import { computed, defineComponent, h } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps, dimensionProps, useDimension } from '@/components/shared/kit/styling';

/**
 * Boîte à proportions interne de l'image maison : reprise de `VResponsive` de Vuetify
 * 3.12.8 (licence MIT). Styles : `responsive.css`, chargé par `AppImage`.
 */

export const responsiveProps = {
    aspectRatio: [String, Number],
    contentClass: null,
    inline: Boolean,
    ...componentProps,
    ...dimensionProps
};

/** Props propres à la boîte (sans `class` ni `style`). */
export const RESPONSIVE_PROP_KEYS = Object.keys(responsiveProps).filter((key) => key !== 'class' && key !== 'style');

export default defineComponent({
    name: 'KitResponsive',
    props: { ...responsiveProps, ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitResponsive');
        const aspectStyles = computed(() => {
            const ratio = Number(props.aspectRatio);
            return ratio ? { paddingBottom: String((1 / ratio) * 100) + '%' } : undefined;
        });
        const { dimensionStyles } = useDimension(props);
        provideSubDefaults();
        return () =>
            h(
                'div',
                {
                    class: ['kit-responsive', { 'kit-responsive--inline': props.inline }, props.class],
                    style: [dimensionStyles.value, props.style]
                },
                [
                    h('div', { class: 'kit-responsive__sizer', style: aspectStyles.value }),
                    slots.additional?.(),
                    slots.default && h('div', { class: ['kit-responsive__content', props.contentClass] }, [slots.default()])
                ]
            );
    }
});
