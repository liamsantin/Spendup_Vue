<script lang="ts">
/**
 * Dialogue (`v-dialog`), maison (sortie de Vuetify, phase 5) : reprise de `VDialog` de Vuetify 3.12.8 (licence MIT),
 * focus gardé à l'intérieur puis rendu à l'élément qui l'a ouvert, sur la surcouche maison (`AppOverlay`). Base des
 * modales de l'application (`AppModalBase`, `AppConfirmationModal`), à employer de préférence.
 * Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VDialog/VDialog.css';
import { defineComponent, h, mergeProps, nextTick, ref, watch } from 'vue';
import AppOverlay from '@/components/shared/overlay/AppOverlay.vue';
import { OVERLAY_KEYS } from '@/components/shared/overlay/overlayProps';
import { useScopeId } from '@/components/shared/overlay/overlayTools';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import DefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { filterProps, forwardRefs } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel } from '@/components/shared/kit/observers';
import { dialogProps } from './dialogProps';

export default defineComponent({
    name: 'AppDialog',
    props: { ...dialogProps, ...asProp },
    emits: ['update:modelValue', 'afterEnter', 'afterLeave'],
    setup(rawProps, { emit, slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VDialog');
        const isActive = useProxiedModel<boolean>(props, 'modelValue');
        const scopeId = useScopeId();
        const overlay = ref<InstanceType<typeof AppOverlay> & { contentEl?: HTMLElement; activatorEl?: HTMLElement }>();

        function onAfterEnter(): void {
            emit('afterEnter');
            const content = overlay.value?.contentEl;
            if ((props.scrim || props.retainFocus) && content && !content.contains(document.activeElement)) {
                content.focus({ preventScroll: true });
            }
        }
        function onAfterLeave(): void {
            emit('afterLeave');
        }
        watch(isActive, async (val) => {
            if (val) return;
            await nextTick();
            overlay.value?.activatorEl?.focus({ preventScroll: true });
        });

        expose(forwardRefs({}, overlay));
        provideSubDefaults();

        return () => {
            const sized = !props.fullscreen;
            return h(
                AppOverlay,
                mergeProps(
                    {
                        ref: overlay,
                        class: [
                            'v-dialog',
                            { 'v-dialog--fullscreen': props.fullscreen, 'v-dialog--scrollable': props.scrollable },
                            props.class
                        ],
                        style: props.style
                    } as Record<string, unknown>,
                    filterProps(props, OVERLAY_KEYS),
                    {
                        modelValue: isActive.value,
                        'onUpdate:modelValue': (value: boolean) => (isActive.value = value),
                        'aria-modal': 'true',
                        activatorProps: mergeProps({ 'aria-haspopup': 'dialog' }, props.activatorProps),
                        contentProps: mergeProps({ tabindex: -1 }, props.contentProps ?? {}),
                        height: sized ? props.height : undefined,
                        width: sized ? props.width : undefined,
                        maxHeight: sized ? props.maxHeight : undefined,
                        maxWidth: sized ? props.maxWidth : undefined,
                        role: 'dialog',
                        onAfterEnter,
                        onAfterLeave
                    } as Record<string, unknown>,
                    scopeId ?? {}
                ),
                {
                    activator: slots.activator,
                    default: (...args: unknown[]) => h(DefaultsProvider, { root: 'VDialog' }, { default: () => [slots.default?.(...args)] })
                }
            );
        };
    }
});
</script>
