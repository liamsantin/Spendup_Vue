<script lang="ts">
/**
 * Tiroir de navigation (`app-navigation-drawer`), maison : reprise de `VNavigationDrawer` de
 * Vuetify 3.12.8 (licence MIT) : tiroir fixe ou temporaire avec voile, tiré au doigt, fermé au changement de page.
 * Non repris, faute d'usage : `rail`, `expand-on-hover`, `sticky` et `image`.
 * Usages : docs/components/composants-maison.md.
 */
import '@/scss/components/navigation-drawer.css';
import {
    computed,
    defineComponent,
    Fragment,
    h,
    mergeProps,
    nextTick,
    readonly,
    ref,
    shallowRef,
    toRef,
    Transition,
    watch,
    type PropType
} from 'vue';
import { asProp, provideDefaults, useComponentDefaults } from '@/components/shared/kit/defaults';
import { displayProps, useDisplay } from '@/components/shared/kit/display';
import { useProxiedModel, useToggleScope } from '@/components/shared/kit/observers';
import { useSsrBoot } from '@/components/shared/kit/ssrBoot';
import {
    borderProps,
    componentProps,
    elevationProps,
    roundedProps,
    tagProps,
    useBackgroundColor,
    useBorder,
    useElevation,
    useRounded
} from '@/components/shared/kit/styling';
import { provideTheme, themeProps, useRtl } from '@/components/shared/kit/theme';
import { layoutItemProps, useLayoutItem } from '@/components/shared/layout/layout';
import { focusTrapProps, useFocusTrap } from '@/components/shared/overlay/focusTrap';
import { useRouter, useScopeId } from '@/components/shared/overlay/overlayTools';
import { useDrawerTouch } from './drawerTouch';

type DrawerLocation = 'start' | 'end' | 'left' | 'right' | 'top' | 'bottom';

export default defineComponent({
    name: 'AppNavigationDrawer',
    inheritAttrs: false,
    props: {
        color: String,
        disableResizeWatcher: Boolean,
        disableRouteWatcher: Boolean,
        floating: Boolean,
        modelValue: { type: Boolean, default: null },
        permanent: Boolean,
        scrim: { type: [Boolean, String], default: true },
        temporary: Boolean,
        persistent: Boolean,
        touchless: Boolean,
        width: { type: [Number, String], default: 256 },
        location: { type: String as PropType<DrawerLocation>, default: 'start' },
        ...borderProps,
        ...componentProps,
        ...displayProps,
        ...elevationProps,
        ...layoutItemProps,
        ...roundedProps,
        ...focusTrapProps,
        ...tagProps('nav'),
        ...themeProps,
        ...asProp
    },
    emits: ['update:modelValue'],
    setup(rawProps, { attrs, slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppNavigationDrawer');
        const { isRtl } = useRtl();
        const { themeClasses } = provideTheme(props);
        const { borderClasses } = useBorder(props, 'app-navigation-drawer');
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.color);
        const { elevationClasses } = useElevation(props);
        const { displayClasses, mobile } = useDisplay(props, 'app-navigation-drawer');
        const { roundedClasses } = useRounded(props, 'app-navigation-drawer');
        const router = useRouter();
        const isActive = useProxiedModel<boolean, boolean | null>(props, 'modelValue', null, (v) => !!v);
        const { ssrBootStyles } = useSsrBoot();
        const scopeId = useScopeId();
        const rootEl = ref<HTMLElement>();
        const isHovering = shallowRef(false);
        const width = computed(() => Number(props.width));
        const location = computed(() => {
            if (props.location === 'start') return isRtl.value ? 'right' : 'left';
            if (props.location === 'end') return isRtl.value ? 'left' : 'right';
            return props.location;
        });
        const isTemporary = computed(() => !props.permanent && (mobile.value || props.temporary));

        useFocusTrap(props, { isActive, localTop: isTemporary, contentEl: rootEl });
        useToggleScope(
            () => !props.disableResizeWatcher,
            () => {
                watch(isTemporary, (val) => !props.permanent && nextTick(() => (isActive.value = !val)));
            }
        );
        useToggleScope(
            () => !props.disableRouteWatcher && !!router,
            () => {
                watch(router!.currentRoute, () => {
                    if (isTemporary.value) isActive.value = false;
                });
            }
        );
        watch(
            () => props.permanent,
            (val) => {
                if (val) isActive.value = true;
            }
        );
        if (props.modelValue == null && !isTemporary.value) isActive.value = props.permanent || !mobile.value;

        const { isDragging, dragProgress } = useDrawerTouch({
            el: rootEl,
            isActive,
            isTemporary,
            width,
            touchless: toRef(() => props.touchless),
            position: location
        });
        const { layoutItemStyles, layoutItemScrimStyles } = useLayoutItem({
            id: props.name,
            order: computed(() => parseInt(String(props.order), 10)),
            position: location,
            layoutSize: computed(() => (isTemporary.value ? 0 : width.value) * (isDragging.value ? dragProgress.value : 1)),
            elementSize: width,
            active: readonly(isActive),
            disableTransitions: isDragging,
            absolute: toRef(() => props.absolute)
        });
        const scrimColor = useBackgroundColor(() => (typeof props.scrim === 'string' ? props.scrim : null));
        provideDefaults({ KitListChildren: { bgColor: 'transparent' } });
        provideSubDefaults();

        return () =>
            h(Fragment, null, [
                h(
                    props.tag as string,
                    mergeProps(
                        {
                            ref: rootEl,
                            onMouseenter: () => (isHovering.value = true),
                            onMouseleave: () => (isHovering.value = false),
                            class: [
                                'app-navigation-drawer',
                                `app-navigation-drawer--${location.value}`,
                                {
                                    'app-navigation-drawer--floating': props.floating,
                                    'app-navigation-drawer--is-hovering': isHovering.value,
                                    'app-navigation-drawer--temporary': isTemporary.value,
                                    'app-navigation-drawer--persistent': props.persistent,
                                    'app-navigation-drawer--active': isActive.value
                                },
                                themeClasses.value,
                                backgroundColorClasses.value,
                                borderClasses.value,
                                displayClasses.value,
                                elevationClasses.value,
                                roundedClasses.value,
                                props.class
                            ],
                            style: [backgroundColorStyles.value, layoutItemStyles.value, ssrBootStyles.value, props.style],
                            inert: !isActive.value
                        } as Record<string, unknown>,
                        scopeId ?? {},
                        attrs
                    ),
                    {
                        default: () => [
                            false,
                            slots.prepend && h('div', { class: 'app-navigation-drawer__prepend' }, [slots.prepend?.()]),
                            h('div', { class: 'app-navigation-drawer__content' }, [slots.default?.()]),
                            slots.append && h('div', { class: 'app-navigation-drawer__append' }, [slots.append?.()])
                        ]
                    }
                ),
                h(
                    Transition,
                    { name: 'fade-transition' },
                    {
                        default: () => [
                            isTemporary.value &&
                                (isDragging.value || isActive.value) &&
                                !!props.scrim &&
                                h(
                                    'div',
                                    mergeProps(
                                        {
                                            class: ['app-navigation-drawer__scrim', scrimColor.backgroundColorClasses.value],
                                            style: [
                                                isDragging.value ? { opacity: dragProgress.value * 0.2, transition: 'none' } : undefined,
                                                layoutItemScrimStyles.value,
                                                scrimColor.backgroundColorStyles.value
                                            ],
                                            onClick: () => {
                                                if (!props.persistent) isActive.value = false;
                                            }
                                        },
                                        scopeId ?? {}
                                    )
                                )
                        ]
                    }
                )
            ]);
    }
});
</script>
