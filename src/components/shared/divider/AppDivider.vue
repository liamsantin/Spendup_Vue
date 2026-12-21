<script lang="ts">
/**
 * Séparateur (`v-divider`), maison (sortie de Vuetify, phase 3) : reprise de `VDivider` de Vuetify 3.12.8
 * (licence MIT), même `<hr>`, mêmes classes, styles et attributs ARIA. Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VDivider/VDivider.css';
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
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VDivider');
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
                        'v-divider': true,
                        'v-divider--gradient': props.gradient && !slots.default,
                        'v-divider--inset': props.inset,
                        'v-divider--vertical': props.vertical
                    },
                    themeClasses.value,
                    textColorClasses.value,
                    props.class
                ],
                style: [
                    dividerStyles.value,
                    textColorStyles.value,
                    { '--v-border-opacity': props.opacity },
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
                        'v-divider__wrapper',
                        {
                            'v-divider__wrapper--gradient': props.gradient,
                            'v-divider__wrapper--inset': props.inset,
                            'v-divider__wrapper--vertical': props.vertical
                        }
                    ]
                },
                [divider, h('div', { class: 'v-divider__content', style: contentStyles.value }, [slots.default()]), divider]
            );
        };
    }
});
</script>
