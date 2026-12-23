<script lang="ts">
/**
 * Titre cliquable d'un panneau dépliant (`app-expansion-panel-title`), maison : reprise de
 * `VExpansionPanelTitle` de Vuetify 3.12.8 (licence MIT) : bouton, voile, icône ouverte ou fermée, `aria-expanded`.
 */
import { computed, defineComponent, h, inject, withDirectives } from 'vue';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import type { GroupItemProvide } from '@/components/shared/kit/group';
import { vRipple } from '@/components/shared/kit/ripple';
import { useBackgroundColor, useDimension } from '@/components/shared/kit/styling';
import { EXPANSION_PANEL_KEY } from './panelContext';
import { panelTitleProps } from './panelProps';

export default defineComponent({
    name: 'AppExpansionPanelTitle',
    props: { ...panelTitleProps, ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppExpansionPanelTitle');
        const panel = inject<GroupItemProvide | null>(EXPANSION_PANEL_KEY, null);
        if (!panel) throw new Error('[App] AppExpansionPanelTitle s’utilise dans un AppExpansionPanel');
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.color);
        const { dimensionStyles } = useDimension(props);
        const slotProps = computed(() => ({
            collapseIcon: props.collapseIcon,
            disabled: panel.disabled.value,
            expanded: panel.isSelected.value,
            expandIcon: props.expandIcon,
            readonly: props.readonly
        }));
        provideSubDefaults();

        return () =>
            withDirectives(
                h(
                    'button',
                    {
                        class: [
                            'app-expansion-panel-title',
                            {
                                'app-expansion-panel-title--active': panel.isSelected.value,
                                'app-expansion-panel-title--focusable': props.focusable,
                                'app-expansion-panel-title--static': props.static
                            },
                            backgroundColorClasses.value,
                            props.class
                        ],
                        style: [backgroundColorStyles.value, dimensionStyles.value, props.style],
                        type: 'button',
                        tabindex: panel.disabled.value ? -1 : undefined,
                        disabled: panel.disabled.value,
                        'aria-expanded': panel.isSelected.value,
                        onClick: !props.readonly ? panel.toggle : undefined
                    },
                    [
                        h('span', { class: 'app-expansion-panel-title__overlay' }),
                        slots.default?.(slotProps.value),
                        !props.hideActions &&
                            h(
                                KitDefaultsProvider,
                                { defaults: { AppIcon: { icon: panel.isSelected.value ? props.collapseIcon : props.expandIcon } } },
                                {
                                    default: () => [
                                        h('span', { class: 'app-expansion-panel-title__icon' }, [
                                            slots.actions?.(slotProps.value) ?? h(AppIcon)
                                        ])
                                    ]
                                }
                            )
                    ]
                ),
                [[vRipple, props.ripple]]
            );
    }
});
</script>
