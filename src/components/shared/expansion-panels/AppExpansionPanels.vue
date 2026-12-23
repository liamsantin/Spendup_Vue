<script lang="ts">
/**
 * Groupe de panneaux dépliants (`app-expansion-panels`), maison : reprise de
 * `VExpansionPanels` de Vuetify 3.12.8 (licence MIT) ; ses réglages d'apparence servent de défauts à ses panneaux.
 */
import '@/scss/components/expansion-panels.css';
import { defineComponent, h, toRef, type PropType } from 'vue';
import { IconValueProp } from '@/components/shared/icon/iconComponents';
import { asProp, provideDefaults, useComponentDefaults } from '@/components/shared/kit/defaults';
import { groupProps, useGroup } from '@/components/shared/kit/groupRoot';
import { componentProps, elevationProps, roundedProps, tagProps } from '@/components/shared/kit/styling';
import { provideTheme, themeProps } from '@/components/shared/kit/theme';
import { EXPANSION_PANEL_KEY } from './panelContext';

type PanelsVariant = 'default' | 'accordion' | 'inset' | 'popout';

export default defineComponent({
    name: 'AppExpansionPanels',
    props: {
        flat: Boolean,
        ...groupProps(),
        bgColor: String,
        collapseIcon: { type: IconValueProp, default: '$collapse' },
        color: String,
        eager: Boolean,
        ...elevationProps,
        expandIcon: { type: IconValueProp, default: '$expand' },
        focusable: Boolean,
        hideActions: Boolean,
        readonly: Boolean,
        ripple: { type: [Boolean, Object] as PropType<boolean | { class?: string }>, default: false },
        ...roundedProps,
        static: Boolean,
        ...themeProps,
        ...componentProps,
        ...tagProps(),
        variant: { type: String as PropType<PanelsVariant>, default: 'default' },
        ...asProp
    },
    emits: ['update:modelValue'],
    setup(rawProps, { slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppExpansionPanels');
        const { next, prev } = useGroup(props, EXPANSION_PANEL_KEY);
        const { themeClasses } = provideTheme(props);
        provideDefaults({
            AppExpansionPanel: {
                bgColor: toRef(() => props.bgColor),
                collapseIcon: toRef(() => props.collapseIcon),
                color: toRef(() => props.color),
                eager: toRef(() => props.eager),
                elevation: toRef(() => props.elevation),
                expandIcon: toRef(() => props.expandIcon),
                focusable: toRef(() => props.focusable),
                hideActions: toRef(() => props.hideActions),
                readonly: toRef(() => props.readonly),
                ripple: toRef(() => props.ripple),
                rounded: toRef(() => props.rounded),
                static: toRef(() => props.static)
            }
        });
        expose({ next, prev });
        provideSubDefaults();

        return () =>
            h(
                props.tag as string,
                {
                    class: [
                        'app-expansion-panels',
                        { 'app-expansion-panels--flat': props.flat, 'app-expansion-panels--tile': props.tile },
                        themeClasses.value,
                        props.variant && `app-expansion-panels--variant-${props.variant}`,
                        props.class
                    ],
                    style: props.style
                },
                { default: () => [slots.default?.({ prev, next })] }
            );
    }
});
</script>
