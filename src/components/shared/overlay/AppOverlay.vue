<script lang="ts">
/**
 * Surcouche (`app-overlay`), maison : reprise de `VOverlay` de Vuetify 3.12.8 (licence MIT),
 * même DOM, voile, pile, placement, blocage du défilement, focus, Échap, clic à côté et retour arrière. Base des
 * menus, infobulles, dialogues et panneaux du bas. Usages : docs/components/composants-maison.md.
 */
import '@/scss/components/overlay.css';
import {
    computed,
    defineComponent,
    Fragment,
    h,
    mergeProps,
    onBeforeUnmount,
    ref,
    Teleport,
    Transition,
    vShow,
    watch,
    withDirectives,
    type FunctionalComponent
} from 'vue';
import { animate, standardEasing } from '@/components/shared/kit/animation';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { useProxiedModel, useToggleScope } from '@/components/shared/kit/observers';
import { getScrollParent } from '@/components/shared/kit/scrollParent';
import { convertToUnit, useBackgroundColor, useDimension } from '@/components/shared/kit/styling';
import { provideTheme, useRtl } from '@/components/shared/kit/theme';
import { MaybeTransition } from '@/components/shared/kit/transition';
import { useActivator } from './activator';
import { vClickOutside, type ClickOutsideValue } from './clickOutside';
import { giveFocus, useFocusReturn } from './focusReturn';
import { useFocusTrap } from './focusTrap';
import { overlayProps } from './overlayProps';
import { useStack } from './overlayStack';
import { useBackButton, useLazy, useRouter, useScopeId, useTeleport } from './overlayTools';
import { useLocationStrategies } from './placement';
import { useScrollStrategies } from './scrollStrategy';

type ScrimColor = ReturnType<typeof useBackgroundColor>;

/** Voile, en fondu ; reçoit aussi les écouteurs de survol. */
const Scrim: FunctionalComponent<{ modelValue?: boolean; color: ScrimColor; [key: string]: unknown }> = (props) => {
    const { modelValue, color, ...rest } = props;
    return h(
        Transition,
        { name: 'fade-transition', appear: true },
        {
            default: () => [
                modelValue &&
                    h(
                        'div',
                        mergeProps(
                            {
                                class: ['app-overlay__scrim', color.backgroundColorClasses.value],
                                style: color.backgroundColorStyles.value
                            } as Record<string, unknown>,
                            rest
                        )
                    )
            ]
        }
    );
};

export default defineComponent({
    name: 'AppOverlay',
    inheritAttrs: false,
    props: { _disableGlobalStack: Boolean, ...overlayProps, ...asProp },
    emits: ['click:outside', 'update:modelValue', 'keydown', 'afterEnter', 'afterLeave'],
    setup(rawProps, { slots, attrs, emit, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppOverlay');
        const root = ref<HTMLElement>();
        const scrimEl = ref<HTMLElement>();
        const contentEl = ref<HTMLElement>();
        const model = useProxiedModel<boolean>(props, 'modelValue');
        const isActive = computed<boolean>({
            get: () => model.value,
            set: (v) => {
                if (!(v && props.disabled)) model.value = v;
            }
        });
        const { themeClasses } = provideTheme(props);
        const { rtlClasses, isRtl } = useRtl();
        const { hasContent, onAfterLeave: onContentLeft } = useLazy(props, isActive);
        const scrimColor = useBackgroundColor(() => (typeof props.scrim === 'string' ? props.scrim : null));
        const { globalTop, localTop, stackStyles } = useStack(isActive, () => props.zIndex, props._disableGlobalStack);
        const { activatorEl, activatorRef, target, targetRef, activatorEvents, contentEvents, scrimEvents } = useActivator(props, {
            isActive,
            isTop: localTop,
            contentEl
        });
        const { teleportTarget } = useTeleport(() => props.attach || props.contained);
        const { dimensionStyles } = useDimension(props);
        const scopeId = useScopeId();
        watch(
            () => props.disabled,
            (v) => {
                if (v) isActive.value = false;
            }
        );
        const { contentStyles, updateLocation } = useLocationStrategies(props, { isRtl, contentEl, target, isActive });
        useScrollStrategies(props, { root, contentEl, target, isActive, updateLocation });

        function close(): void {
            if (props.persistent) animateClick();
            else isActive.value = false;
        }
        function onClickOutside(e: MouseEvent): void {
            emit('click:outside', e);
            close();
        }
        /** Avec un voile, seul un clic sur le voile ferme (pas un clic sur ce qui est ouvert par-dessus). */
        function closeConditional(e: Event): boolean {
            return isActive.value && localTop.value && (!props.scrim || e.target === scrimEl.value);
        }
        useFocusTrap(props, { isActive, localTop, contentEl });
        useFocusReturn(props, { isActive, contentEl, activatorEl });
        watch(
            isActive,
            (val) => {
                if (val) window.addEventListener('keydown', onKeydown);
                else window.removeEventListener('keydown', onKeydown);
            },
            { immediate: true }
        );
        onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));

        function onKeydown(e: KeyboardEvent): void {
            // `localTop` : une infobulle ouverte dans la surcouche se ferme d'abord, seule.
            if (e.key !== 'Escape' || !globalTop.value || !localTop.value) return;
            const isFocusInside = (): boolean => !!contentEl.value?.contains(document.activeElement);
            if (!isFocusInside()) emit('keydown', e);
            if (props.persistent) {
                animateClick();
                return;
            }
            isActive.value = false;
            if (isFocusInside()) giveFocus(activatorEl.value);
        }
        function onKeydownSelf(e: KeyboardEvent): void {
            if (e.key === 'Escape' && !globalTop.value) return;
            emit('keydown', e);
        }

        const router = useRouter();
        useToggleScope(
            () => props.closeOnBack,
            () => {
                useBackButton(router, () => {
                    if (!globalTop.value || !isActive.value) return undefined;
                    close();
                    return false;
                });
            }
        );

        const top = ref<number>();
        watch(
            () => isActive.value && (props.absolute || props.contained) && teleportTarget.value == null,
            (val) => {
                if (!val) return;
                const scrollParent = getScrollParent(root.value);
                if (scrollParent && scrollParent !== document.scrollingElement) top.value = scrollParent.scrollTop;
            }
        );

        /** Petit rebond quand la surcouche refuse de se fermer (`persistent`). */
        function animateClick(): void {
            if (props.noClickAnimation || !contentEl.value) return;
            animate(contentEl.value, [{ transformOrigin: 'center' }, { transform: 'scale(1.03)' }, { transformOrigin: 'center' }], {
                duration: 150,
                easing: standardEasing
            });
        }
        function onAfterEnter(): void {
            emit('afterEnter');
        }
        function onAfterLeave(): void {
            onContentLeft();
            emit('afterLeave');
        }
        const clickOutside: ClickOutsideValue = {
            handler: onClickOutside,
            closeConditional,
            include: () => [activatorEl.value]
        };

        expose({ activatorEl, scrimEl, target, animateClick, contentEl, rootEl: root, globalTop, localTop, updateLocation });
        provideSubDefaults();

        const renderContent = () =>
            withDirectives(
                h(
                    'div',
                    mergeProps(
                        {
                            ref: contentEl,
                            class: ['app-overlay__content', props.contentClass],
                            style: [dimensionStyles.value, contentStyles.value]
                        } as Record<string, unknown>,
                        contentEvents.value,
                        props.contentProps ?? {}
                    ),
                    [slots.default?.({ isActive })]
                ),
                [
                    [vShow, isActive.value],
                    [vClickOutside, clickOutside]
                ]
            );
        const renderOverlay = () =>
            h(
                'div',
                mergeProps(
                    {
                        class: [
                            'app-overlay',
                            {
                                'app-overlay--absolute': props.absolute || props.contained,
                                'app-overlay--active': isActive.value,
                                'app-overlay--contained': props.contained
                            },
                            themeClasses.value,
                            rtlClasses.value,
                            props.class
                        ],
                        style: [stackStyles.value, { '--app-overlay-opacity': props.opacity, top: convertToUnit(top.value) }, props.style],
                        ref: root,
                        onKeydown: onKeydownSelf
                    } as Record<string, unknown>,
                    scopeId ?? {},
                    attrs
                ),
                [
                    h(
                        Scrim,
                        mergeProps(
                            { color: scrimColor, modelValue: isActive.value && !!props.scrim, ref: scrimEl } as Record<string, unknown>,
                            scrimEvents.value
                        ) as unknown as { color: ScrimColor }
                    ),
                    h(
                        MaybeTransition,
                        { appear: true, persisted: true, transition: props.transition, target: target.value, onAfterEnter, onAfterLeave },
                        { default: () => [renderContent()] }
                    )
                ]
            );

        return () =>
            h(Fragment, null, [
                slots.activator?.({
                    isActive: isActive.value,
                    targetRef,
                    props: mergeProps({ ref: activatorRef } as Record<string, unknown>, activatorEvents.value, props.activatorProps)
                }),
                hasContent.value &&
                    h(Teleport, { disabled: !teleportTarget.value, to: teleportTarget.value }, { default: () => [renderOverlay()] })
            ]);
    }
});
</script>
