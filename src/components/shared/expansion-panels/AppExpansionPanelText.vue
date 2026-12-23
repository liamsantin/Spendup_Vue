<script lang="ts">
/**
 * Contenu d'un panneau dépliant (`app-expansion-panel-text`), maison : reprise de
 * `VExpansionPanelText` de Vuetify 3.12.8 (licence MIT) : hauteur animée, contenu rendu seulement quand il est ouvert.
 */
import { defineComponent, h, inject, vShow, withDirectives } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { ExpandTransition } from '@/components/shared/kit/expandTransition';
import type { GroupItemProvide } from '@/components/shared/kit/group';
import { useLazy } from '@/components/shared/overlay/overlayTools';
import { EXPANSION_PANEL_KEY } from './panelContext';
import { panelTextProps } from './panelProps';

export default defineComponent({
    name: 'AppExpansionPanelText',
    props: { ...panelTextProps, ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppExpansionPanelText');
        const panel = inject<GroupItemProvide | null>(EXPANSION_PANEL_KEY, null);
        if (!panel) throw new Error('[App] AppExpansionPanelText s’utilise dans un AppExpansionPanel');
        const { hasContent, onAfterLeave } = useLazy(props, panel.isSelected);
        provideSubDefaults();

        return () =>
            h(ExpandTransition, { onAfterLeave } as Record<string, unknown>, {
                default: () => [
                    withDirectives(
                        h('div', { class: ['app-expansion-panel-text', props.class], style: props.style }, [
                            slots.default &&
                                hasContent.value &&
                                h('div', { class: 'app-expansion-panel-text__wrapper' }, [slots.default?.()])
                        ]),
                        [[vShow, panel.isSelected.value]]
                    )
                ]
            });
    }
});
</script>
