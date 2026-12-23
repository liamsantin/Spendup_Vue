<script lang="ts">
/**
 * Séparateur (`app-divider`), maison : reprise de `VDivider` de Vuetify 3.12.8
 * (licence MIT), même `<hr>`, mêmes styles et attributs ARIA. Usages : docs/components/composants-maison.md.
 */
import '@/scss/components/divider.css';
import { computed, defineComponent, h, toRef, type CSSProperties, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps, convertToUnit, useTextColor } from '@/components/shared/kit/styling';
import { provideTheme, themeProps } from '@/components/shared/kit/theme';

const allowedVariants = ['dotted', 'dashed', 'solid', 'double'] as const;

export default defineComponent({
    name: 'AppDivider',
    props: {
        color: String,
        contentOffset: [Number, String, Array] as PropType<number | string | (number | string)[]>,
        gradient: Boolean,
        inset: Boolean,
        length: [Number, String],
        opacity: [Number, String],
        thickness: [Number, String],
        vertical: Boolean,
        variant: {
            type: String as PropType<(typeof allowedVariants)[number]>,
            default: 'solid',
            validator: (v: unknown) => allowedVariants.includes(v as (typeof allowedVariants)[number])
        },
        ...componentProps,
        ...themeProps,
        ...asProp
    },
    setup(rawProps, { attrs, slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppDivider');
        const { themeClasses } = provideTheme(props);
        const { textColorClasses, textColorStyles } = useTextColor(() => props.color);
        const dividerStyles = computed(() => {
            const styles: CSSProperties = {};
            if (props.length) styles[props.vertical ? 'height' : 'width'] = convertToUnit(props.length);
            if (props.thickness) {
                styles[props.vertical ? 'borderRightWidth' : 'borderTopWidth'] = convertToUnit(props.thickness);
            }
            return styles;
        });
        const contentStyles = toRef(() => {
            const margin = Array.isArray(props.contentOffset) ? props.contentOffset[0] : props.contentOffset;
            const shift = Array.isArray(props.contentOffset) ? props.contentOffset[1] : 0;
            return {
                marginBlock: props.vertical && margin ? convertToUnit(margin) : undefined,
                marginInline: !props.vertical && margin ? convertToUnit(margin) : undefined,
                transform: shift ? `translate${props.vertical ? 'X' : 'Y'}(${convertToUnit(shift)})` : undefined
            };
        });
        provideSubDefaults();
        return () => {
            const role = attrs.role as string | undefined;
            const divider = h('hr', {
                class: [
                    {
                        'app-divider': true,
                        'app-divider--gradient': props.gradient && !slots.default,
                        'app-divider--inset': props.inset,
                        'app-divider--vertical': props.vertical
                    },
                    themeClasses.value,
                    textColorClasses.value,
                    props.class
                ],
                style: [
                    dividerStyles.value,
                    textColorStyles.value,
                    { '--app-border-opacity': props.opacity },
                    { 'border-style': props.variant },
                    props.style
                ],
                'aria-orientation': !role || role === 'separator' ? (props.vertical ? 'vertical' : 'horizontal') : undefined,
                role: `${role || 'separator'}`
            });
            if (!slots.default) return divider;
            return h(
                'div',
                {
                    class: [
                        'app-divider__wrapper',
                        {
                            'app-divider__wrapper--gradient': props.gradient,
                            'app-divider__wrapper--inset': props.inset,
                            'app-divider__wrapper--vertical': props.vertical
                        }
                    ]
                },
                [divider, h('div', { class: 'app-divider__content', style: contentStyles.value }, [slots.default()]), divider]
            );
        };
    }
});
</script>
