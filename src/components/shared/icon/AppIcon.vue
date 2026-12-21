<script lang="ts">
/**
 * Icône (`v-icon`), maison (sortie de Vuetify, phase 3) : reprise de `VIcon` de Vuetify 3.12.8 (licence MIT), même
 * balise `<i>`, mêmes classes et même SVG. Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VIcon/VIcon.css';
import { defineComponent, h, shallowRef, Text, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps, convertToUnit, sizeProps, useSize, useTextColor } from '@/components/shared/kit/styling';
import { themeProps, useTheme } from '@/components/shared/kit/theme';
import { flattenFragments, IconValueProp, useIcon, type IconValue } from './iconComponents';

export default defineComponent({
    name: 'AppIcon',
    props: {
        color: String,
        disabled: Boolean,
        start: Boolean,
        end: Boolean,
        icon: IconValueProp,
        opacity: [String, Number],
        ...componentProps,
        ...sizeProps(),
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'i' },
        ...themeProps,
        ...asProp
    },
    setup(rawProps, { attrs, slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VIcon');
        const slotIcon = shallowRef<string>();
        const { themeClasses } = useTheme();
        const { iconData } = useIcon(() => (slotIcon.value || props.icon) as IconValue | undefined);
        const { sizeClasses } = useSize(props, 'v-icon');
        const { textColorClasses, textColorStyles } = useTextColor(() => props.color);
        provideSubDefaults();
        return () => {
            const slotValue = slots.default?.();
            if (slotValue) {
                slotIcon.value = flattenFragments(slotValue).filter(
                    (node) => node.type === Text && node.children && typeof node.children === 'string'
                )[0]?.children as string | undefined;
            }
            const hasClick = !!(attrs.onClick || attrs.onClickOnce);
            return h(
                iconData.value.component,
                {
                    tag: props.tag,
                    icon: iconData.value.icon,
                    class: [
                        'v-icon',
                        'notranslate',
                        themeClasses.value,
                        sizeClasses.value,
                        textColorClasses.value,
                        {
                            'v-icon--clickable': hasClick,
                            'v-icon--disabled': props.disabled,
                            'v-icon--start': props.start,
                            'v-icon--end': props.end
                        },
                        props.class
                    ],
                    style: [
                        { '--v-icon-opacity': props.opacity },
                        !sizeClasses.value
                            ? { fontSize: convertToUnit(props.size), height: convertToUnit(props.size), width: convertToUnit(props.size) }
                            : undefined,
                        textColorStyles.value,
                        props.style
                    ],
                    role: hasClick ? 'button' : undefined,
                    'aria-hidden': !hasClick,
                    tabindex: hasClick ? (props.disabled ? -1 : 0) : undefined
                },
                { default: () => [slotValue] }
            );
        };
    }
});
</script>
