<script lang="ts">
/**
 * Menu (`app-menu`), maison : reprise de `VMenu` de Vuetify 3.12.8 (licence MIT), mêmes
 * attributs ARIA, clavier, sous-menus et fermeture en chaîne, sur la surcouche maison (`AppOverlay`).
 * Usages : docs/components/composants-maison.md.
 */
import '@/scss/components/menu.css';
import {
    computed,
    defineComponent,
    h,
    inject,
    mergeProps,
    onBeforeUnmount,
    onDeactivated,
    provide,
    ref,
    shallowRef,
    toRef,
    useId,
    watch
} from 'vue';
import AppOverlay from '@/components/shared/overlay/AppOverlay.vue';
import { MENU_KEY, type MenuProvide } from '@/components/shared/overlay/activator';
import { OVERLAY_KEYS, overlayProps, withDefaults } from '@/components/shared/overlay/overlayProps';
import { useScopeId } from '@/components/shared/overlay/overlayTools';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import DefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { DialogTransition } from '@/components/shared/kit/dialogTransition';
import { filterProps, forwardRefs, omit } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel } from '@/components/shared/kit/observers';
import { useRtl } from '@/components/shared/kit/theme';
import { focusableChildren, focusChild, getNextElement } from '@/components/shared/list/listContext';
import { giveFocus, whenVisible } from '@/components/shared/overlay/focusReturn';

function isClickInside(e: MouseEvent, el: Element): boolean {
    const { left, right, top, bottom } = el.getBoundingClientRect();
    return e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom;
}

export default defineComponent({
    name: 'AppMenu',
    props: {
        id: String,
        submenu: Boolean,
        ...omit(
            withDefaults(overlayProps, {
                captureFocus: true,
                closeDelay: 250,
                closeOnContentClick: true,
                locationStrategy: 'connected',
                location: undefined,
                openDelay: 300,
                returnFocus: true,
                scrim: false,
                scrollStrategy: 'reposition',
                transition: { component: DialogTransition }
            }),
            ['absolute']
        ),
        ...asProp
    },
    emits: ['update:modelValue'],
    setup(rawProps, { slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppMenu');
        const isActive = useProxiedModel<boolean>(props, 'modelValue');
        const scopeId = useScopeId();
        const { isRtl } = useRtl();
        const uid = useId();
        const id = toRef(() => props.id || `app-menu-${uid}`);
        const overlay = ref<InstanceType<typeof AppOverlay> & { contentEl?: HTMLElement; activatorEl?: HTMLElement }>();
        const parent = inject<MenuProvide | null>(MENU_KEY, null);
        const openChildren = shallowRef(new Set<string>());
        provide<MenuProvide>(MENU_KEY, {
            register: () => openChildren.value.add(uid),
            unregister: () => openChildren.value.delete(uid),
            closeParents(e) {
                setTimeout(() => {
                    const content = overlay.value?.contentEl;
                    if (!openChildren.value.size && !props.persistent && (e == null || (content && !isClickInside(e, content)))) {
                        isActive.value = false;
                        parent?.closeParents();
                    }
                }, 40);
            }
        });
        onBeforeUnmount(() => parent?.unregister());
        onDeactivated(() => (isActive.value = false));
        watch(isActive, (val) => (val ? parent?.register() : parent?.unregister()), { immediate: true });

        function closeToActivator(): void {
            isActive.value = false;
            giveFocus(overlay.value?.activatorEl);
        }
        function onKeydown(e: KeyboardEvent): void {
            if (props.disabled) return;
            if (e.key === 'Tab' || (e.key === 'Enter' && !props.closeOnContentClick)) {
                if (e.key === 'Enter') {
                    // Un bouton, un lien ou une option réagit lui-même à Entrée ; dans un formulaire, Entrée l'envoie.
                    if (!(e.target instanceof HTMLInputElement) || e.target.closest('form')) return;
                    e.preventDefault();
                }
                const content = overlay.value?.contentEl;
                const next =
                    content && getNextElement(focusableChildren(content, false), e.shiftKey ? 'prev' : 'next', (el) => el.tabIndex >= 0);
                if (!next && !props.retainFocus) closeToActivator();
            } else if (props.submenu && e.key === (isRtl.value ? 'ArrowRight' : 'ArrowLeft')) {
                closeToActivator();
            }
        }
        function onActivatorKeydown(e: KeyboardEvent): void {
            if (props.disabled) return;
            const [previousKey, nextKey] = isRtl.value ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight'];
            const el = overlay.value?.contentEl;
            if (el && isActive.value) {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    whenVisible(
                        () => overlay.value?.contentEl,
                        (content) => isActive.value && focusChild(content, e.key === 'ArrowDown' ? 'next' : 'prev')
                    );
                } else if (props.submenu && e.key === previousKey) {
                    isActive.value = false;
                } else if (props.submenu && e.key === nextKey) {
                    e.preventDefault();
                    focusChild(el, 'first');
                }
            } else if (props.submenu ? e.key === nextKey : ['ArrowDown', 'ArrowUp'].includes(e.key)) {
                isActive.value = true;
                e.preventDefault();
                // Le temps que le contenu soit rendu.
                setTimeout(() => setTimeout(() => onActivatorKeydown(e)));
            }
        }
        const activatorProps = computed(() =>
            mergeProps(
                {
                    'aria-haspopup': 'menu',
                    'aria-expanded': String(isActive.value),
                    'aria-controls': id.value,
                    onKeydown: onActivatorKeydown
                },
                props.activatorProps
            )
        );

        expose(forwardRefs({ id, ΨopenChildren: openChildren }, overlay));
        provideSubDefaults();

        return () =>
            h(
                AppOverlay,
                mergeProps(
                    { ref: overlay, id: id.value, class: ['app-menu', props.class], style: props.style } as Record<string, unknown>,
                    filterProps(props, OVERLAY_KEYS),
                    {
                        modelValue: isActive.value,
                        'onUpdate:modelValue': (value: boolean) => (isActive.value = value),
                        absolute: true,
                        activatorProps: activatorProps.value,
                        location: props.location ?? (props.submenu ? 'end' : 'bottom'),
                        'onClick:outside': (e: MouseEvent) => parent?.closeParents(e),
                        onKeydown
                    } as Record<string, unknown>,
                    scopeId ?? {}
                ),
                {
                    activator: slots.activator,
                    default: (...args: unknown[]) => h(DefaultsProvider, { root: 'AppMenu' }, { default: () => [slots.default?.(...args)] })
                }
            );
    }
});
</script>
