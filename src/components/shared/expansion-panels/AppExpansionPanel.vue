<script lang="ts">
/**
 * Panneau dépliant (`app-expansion-panel`), maison : reprise de `VExpansionPanel` de Vuetify
 * 3.12.8 (licence MIT), classes (ouvert, avant et après un panneau ouvert, désactivé), ombre et fond.
 */
import { computed, defineComponent, h, provide, toRef } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { groupItemProps, useGroupItem } from '@/components/shared/kit/group';
import { filterProps } from '@/components/shared/kit/inputHelpers';
import { elevationProps, roundedProps, tagProps, useBackgroundColor, useElevation, useRounded } from '@/components/shared/kit/styling';
import AppExpansionPanelText from './AppExpansionPanelText.vue';
import AppExpansionPanelTitle from './AppExpansionPanelTitle.vue';
import { EXPANSION_PANEL_KEY } from './panelContext';
import { PANEL_TEXT_KEYS, PANEL_TITLE_KEYS, panelTextProps, panelTitleProps } from './panelProps';

export default defineComponent({
    name: 'AppExpansionPanel',
    props: {
        title: String,
        text: String,
        bgColor: String,
        ...elevationProps,
        ...groupItemProps,
        ...roundedProps,
        ...tagProps(),
        ...panelTitleProps,
        ...panelTextProps,
        ...asProp
    },
    emits: ['group:selected'],
    setup(rawProps, { slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppExpansionPanel');
        const groupItem = useGroupItem(props, EXPANSION_PANEL_KEY)!;
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.bgColor);
        const { elevationClasses } = useElevation(props);
        const { roundedClasses } = useRounded(props, 'app-expansion-panel');
        const isDisabled = toRef(() => groupItem.disabled.value || props.disabled);
        /** Écart entre ce panneau et un panneau ouvert : 1 juste avant, -1 juste après. */
        const isNextToSelected = (distance: number): boolean => {
            const items = groupItem.group.items.value;
            const index = items.findIndex((item) => item.id === groupItem.id);
            return !groupItem.isSelected.value && items.some((item, i) => i - index === distance && groupItem.group.isSelected(item.id));
        };
        const isBeforeSelected = computed(() => isNextToSelected(1));
        const isAfterSelected = computed(() => isNextToSelected(-1));
        provide(EXPANSION_PANEL_KEY, groupItem);
        expose({ groupItem });
        provideSubDefaults();

        return () => {
            const hasText = !!(slots.text || props.text);
            const hasTitle = !!(slots.title || props.title);
            return h(
                props.tag as string,
                {
                    class: [
                        'app-expansion-panel',
                        {
                            'app-expansion-panel--active': groupItem.isSelected.value,
                            'app-expansion-panel--before-active': isBeforeSelected.value,
                            'app-expansion-panel--after-active': isAfterSelected.value,
                            'app-expansion-panel--disabled': isDisabled.value
                        },
                        roundedClasses.value,
                        backgroundColorClasses.value,
                        props.class
                    ],
                    style: [backgroundColorStyles.value, props.style]
                },
                {
                    default: () => [
                        h('div', { class: ['app-expansion-panel__shadow', ...elevationClasses.value] }),
                        h(
                            KitDefaultsProvider,
                            {
                                defaults: {
                                    AppExpansionPanelTitle: filterProps(props, PANEL_TITLE_KEYS),
                                    AppExpansionPanelText: filterProps(props, PANEL_TEXT_KEYS)
                                }
                            },
                            {
                                default: () => [
                                    hasTitle &&
                                        h(
                                            AppExpansionPanelTitle,
                                            { key: 'title' },
                                            { default: () => [slots.title ? slots.title() : props.title] }
                                        ),
                                    hasText &&
                                        h(
                                            AppExpansionPanelText,
                                            { key: 'text' },
                                            { default: () => [slots.text ? slots.text() : props.text] }
                                        ),
                                    slots.default?.()
                                ]
                            }
                        )
                    ]
                }
            );
        };
    }
});
</script>
