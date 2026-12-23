import '@/scss/components/tabs.css';
import '@/scss/components/tab.css';
import { defineComponent, Fragment, h, mergeProps, toRef, type PropType } from 'vue';
import { asProp, provideDefaults, useComponentDefaults } from '@/components/shared/kit/defaults';
import { groupProps } from '@/components/shared/kit/groupRoot';
import { filterProps } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel } from '@/components/shared/kit/observers';
import { convertToUnit, densityProps, tagProps, useBackgroundColor, useDensity } from '@/components/shared/kit/styling';
import { useScopeId } from '@/components/shared/overlay/overlayTools';
import KitSlideGroup from './KitSlideGroup';
import { TABS_KEY } from './KitTab';
import { SLIDE_GROUP_KEYS, slideGroupProps } from './slideGroupProps';

/**
 * Barre d'onglets (`kit-tabs`), maison : reprise de `VTabs` de Vuetify 3.12.8 (licence MIT).
 * Non repris, faute d'usage : `items` et le slot `window` (les panneaux sont des `AppWindow` à part), `inset`.
 */
export default defineComponent({
    name: 'KitTabs',
    inheritAttrs: false,
    props: {
        ...slideGroupProps,
        ...groupProps({ mandatory: 'force', selectedClass: 'kit-tab-item--selected' }),
        alignTabs: { type: String as PropType<'start' | 'title' | 'center' | 'end'>, default: 'start' },
        color: String,
        fixedTabs: Boolean,
        stacked: Boolean,
        bgColor: String,
        grow: Boolean,
        height: [Number, String],
        hideSlider: Boolean,
        sliderColor: String,
        ...densityProps(),
        ...tagProps(),
        ...asProp
    },
    emits: ['update:modelValue'],
    setup(rawProps, { attrs, slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitTabs');
        const model = useProxiedModel(props, 'modelValue');
        const { densityClasses } = useDensity(props, 'kit-tabs');
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.bgColor);
        const scopeId = useScopeId();
        provideDefaults({
            KitTab: {
                color: toRef(() => props.color),
                direction: toRef(() => props.direction),
                stacked: toRef(() => props.stacked),
                fixed: toRef(() => props.fixedTabs),
                sliderColor: toRef(() => props.sliderColor),
                hideSlider: toRef(() => props.hideSlider)
            }
        });
        provideSubDefaults();

        return () =>
            h(Fragment, null, [
                h(
                    KitSlideGroup,
                    mergeProps(
                        filterProps(props, SLIDE_GROUP_KEYS),
                        {
                            modelValue: model.value,
                            'onUpdate:modelValue': (value: unknown) => (model.value = value),
                            class: [
                                'kit-tabs',
                                `kit-tabs--${props.direction}`,
                                `kit-tabs--align-tabs-${props.alignTabs}`,
                                {
                                    'kit-tabs--fixed-tabs': props.fixedTabs,
                                    'kit-tabs--grow': props.grow,
                                    'kit-tabs--stacked': props.stacked
                                },
                                densityClasses.value,
                                backgroundColorClasses.value,
                                props.class
                            ],
                            style: [{ '--kit-tabs-height': convertToUnit(props.height) }, backgroundColorStyles.value, props.style],
                            role: 'tablist',
                            symbol: TABS_KEY
                        } as Record<string, unknown>,
                        scopeId ?? {},
                        attrs
                    ),
                    { default: slots.default, prev: slots.prev, next: slots.next }
                ),
                false
            ]);
    }
});
