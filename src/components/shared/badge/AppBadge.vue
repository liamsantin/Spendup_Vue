<script lang="ts">
/**
 * Pastille (`app-badge`), maison : reprise de `VBadge` de Vuetify 3.12.8 (licence MIT),
 * même enveloppe, même pastille (`role="status"`, libellé traduit) et même transition. Usages :
 * docs/components/composants-maison.md.
 */
import '@/scss/components/badge.css';
import { defineComponent, h, mergeProps, vShow, withDirectives, type PropType } from 'vue';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import { IconValueProp } from '@/components/shared/icon/iconComponents';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import {
    componentProps,
    dimensionProps,
    locationProps,
    roundedProps,
    useBackgroundColor,
    useDimension,
    useLocation,
    useRounded,
    useTextColor
} from '@/components/shared/kit/styling';
import { themeProps, useLocale, useTheme } from '@/components/shared/kit/theme';
import { MaybeTransition, transitionProps } from '@/components/shared/kit/transition';

const BADGE_ATTRS = ['aria-atomic', 'aria-label', 'aria-live', 'role', 'title'];

export default defineComponent({
    name: 'AppBadge',
    inheritAttrs: false,
    props: {
        bordered: Boolean,
        color: String,
        content: [Number, String],
        dot: Boolean,
        floating: Boolean,
        icon: IconValueProp,
        inline: Boolean,
        label: { type: String, default: '$ui.badge' },
        max: [Number, String],
        modelValue: { type: Boolean, default: true },
        offsetX: [Number, String],
        offsetY: [Number, String],
        textColor: String,
        ...componentProps,
        ...locationProps('top end'),
        ...roundedProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...themeProps,
        ...transitionProps('scale-rotate-transition'),
        ...dimensionProps,
        ...asProp
    },
    setup(rawProps, ctx) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppBadge');
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.color);
        const { roundedClasses } = useRounded(props, 'app-badge');
        const { t } = useLocale();
        const { textColorClasses, textColorStyles } = useTextColor(() => props.textColor);
        const { themeClasses } = useTheme();
        const { locationStyles } = useLocation(props, true, (side) => {
            const base = props.floating ? (props.dot ? 2 : 4) : props.dot ? 8 : 12;
            return (
                base +
                (['top', 'bottom'].includes(side)
                    ? Number(props.offsetY ?? 0)
                    : ['left', 'right'].includes(side)
                      ? Number(props.offsetX ?? 0)
                      : 0)
            );
        });
        const { dimensionStyles } = useDimension(props);
        provideSubDefaults();
        return () => {
            const value = Number(props.content);
            const content = !props.max || isNaN(value) ? props.content : value <= Number(props.max) ? value : `${props.max}+`;
            const badgeAttrs: Record<string, unknown> = {};
            const attrs: Record<string, unknown> = {};
            for (const key in ctx.attrs) {
                if (BADGE_ATTRS.includes(key)) badgeAttrs[key] = ctx.attrs[key];
                else attrs[key] = ctx.attrs[key];
            }
            return h(
                props.tag as string,
                mergeProps(
                    {
                        class: [
                            'app-badge',
                            {
                                'app-badge--bordered': props.bordered,
                                'app-badge--dot': props.dot,
                                'app-badge--floating': props.floating,
                                'app-badge--inline': props.inline
                            },
                            props.class
                        ]
                    },
                    attrs,
                    { style: props.style }
                ),
                {
                    default: () => [
                        h('div', { class: 'app-badge__wrapper' }, [
                            ctx.slots.default?.(),
                            h(
                                MaybeTransition,
                                { transition: props.transition },
                                {
                                    default: () => [
                                        withDirectives(
                                            h(
                                                'span',
                                                mergeProps(
                                                    {
                                                        class: [
                                                            'app-badge__badge',
                                                            themeClasses.value,
                                                            backgroundColorClasses.value,
                                                            roundedClasses.value,
                                                            textColorClasses.value
                                                        ],
                                                        style: [
                                                            backgroundColorStyles.value,
                                                            textColorStyles.value,
                                                            dimensionStyles.value,
                                                            props.inline ? {} : locationStyles.value
                                                        ],
                                                        'aria-atomic': 'true',
                                                        'aria-label': t(props.label, value),
                                                        'aria-live': 'polite',
                                                        role: 'status'
                                                    },
                                                    badgeAttrs
                                                ),
                                                [
                                                    props.dot
                                                        ? undefined
                                                        : ctx.slots.badge
                                                          ? ctx.slots.badge?.()
                                                          : props.icon
                                                            ? h(AppIcon, { icon: props.icon })
                                                            : content
                                                ]
                                            ),
                                            [[vShow, props.modelValue]]
                                        )
                                    ]
                                }
                            )
                        ])
                    ]
                }
            );
        };
    }
});
</script>
