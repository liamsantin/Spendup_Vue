<script lang="ts">
/**
 * Panneau d'un `AppWindow` (`v-window-item`), maison (sortie de Vuetify, phase 6) : reprise de `VWindowItem` de Vuetify
 * 3.12.8 (licence MIT) : rendu à la première ouverture puis gardé, glissement et hauteur animée du conteneur.
 */
import { computed, defineComponent, h, inject, nextTick, shallowRef, vShow, withDirectives } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { groupItemProps, useGroupItem } from '@/components/shared/kit/group';
import { useSsrBoot } from '@/components/shared/kit/ssrBoot';
import { componentProps, convertToUnit } from '@/components/shared/kit/styling';
import { MaybeTransition } from '@/components/shared/kit/transition';
import { useLazy } from '@/components/shared/overlay/overlayTools';
import { WINDOW_GROUP_KEY, WINDOW_KEY, type WindowProvide } from './windowContext';

export default defineComponent({
    name: 'AppWindowItem',
    props: {
        reverseTransition: { type: [Boolean, String], default: undefined },
        transition: { type: [Boolean, String], default: undefined },
        ...componentProps,
        ...groupItemProps,
        eager: Boolean,
        ...asProp
    },
    emits: ['group:selected'],
    setup(rawProps, { slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VWindowItem');
        const parent = inject<WindowProvide | null>(WINDOW_KEY, null);
        const groupItem = useGroupItem(props, WINDOW_GROUP_KEY);
        const { isBooted } = useSsrBoot();
        if (!parent || !groupItem) throw new Error('[App] AppWindowItem s’utilise dans un AppWindow');
        const isTransitioning = shallowRef(false);
        const hasTransition = computed(
            () => isBooted.value && (parent.isReversed.value ? props.reverseTransition !== false : props.transition !== false)
        );

        function onAfterTransition(): void {
            if (!isTransitioning.value || !parent) return;
            isTransitioning.value = false;
            if (parent.transitionCount.value > 0) {
                parent.transitionCount.value -= 1;
                // Plus aucun panneau en mouvement : hauteur naturelle.
                if (parent.transitionCount.value === 0) parent.transitionHeight.value = undefined;
            }
        }
        function onBeforeTransition(): void {
            if (isTransitioning.value || !parent) return;
            isTransitioning.value = true;
            if (parent.transitionCount.value === 0) parent.transitionHeight.value = convertToUnit(parent.rootRef.value?.clientHeight);
            parent.transitionCount.value += 1;
        }
        function onEnterTransition(el: Element): void {
            if (!isTransitioning.value) return;
            nextTick(() => {
                if (!hasTransition.value || !isTransitioning.value || !parent) return;
                parent.transitionHeight.value = convertToUnit(el.clientHeight);
            });
        }
        const transition = computed(() => {
            if (!hasTransition.value) return false;
            const name = parent.isReversed.value ? props.reverseTransition : props.transition;
            return {
                name: typeof name !== 'string' ? parent.transition.value : name,
                onBeforeEnter: onBeforeTransition,
                onAfterEnter: onAfterTransition,
                onEnterCancelled: onAfterTransition,
                onBeforeLeave: onBeforeTransition,
                onAfterLeave: onAfterTransition,
                onLeaveCancelled: onAfterTransition,
                onEnter: onEnterTransition
            };
        });
        const { hasContent } = useLazy(props, groupItem.isSelected);
        expose({ groupItem });
        provideSubDefaults();

        return () =>
            h(
                MaybeTransition,
                { transition: transition.value, disabled: !isBooted.value },
                {
                    default: () => [
                        withDirectives(
                            h('div', { class: ['v-window-item', groupItem.selectedClass.value, props.class], style: props.style }, [
                                hasContent.value && slots.default?.()
                            ]),
                            [[vShow, groupItem.isSelected.value]]
                        )
                    ]
                }
            );
    }
});
</script>
