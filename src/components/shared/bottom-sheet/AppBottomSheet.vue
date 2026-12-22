<script lang="ts">
/**
 * Panneau du bas (`v-bottom-sheet`), maison (sortie de Vuetify, phase 5) : reprise de `VBottomSheet` de Vuetify 3.12.8
 * (licence MIT), un dialogue collé au bas de l'écran. Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VBottomSheet/VBottomSheet.css';
import { defineComponent, h, mergeProps } from 'vue';
import AppDialog from '@/components/shared/dialog/AppDialog.vue';
import { DIALOG_KEYS, dialogProps } from '@/components/shared/dialog/dialogProps';
import { withDefaults } from '@/components/shared/overlay/overlayProps';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { filterProps } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel } from '@/components/shared/kit/observers';

export default defineComponent({
    name: 'AppBottomSheet',
    props: { inset: Boolean, ...withDefaults(dialogProps, { transition: 'bottom-sheet-transition' }), ...asProp },
    emits: ['update:modelValue'],
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VBottomSheet');
        const isActive = useProxiedModel<boolean>(props, 'modelValue');

        provideSubDefaults();

        return () =>
            h(
                AppDialog,
                mergeProps(filterProps(props, DIALOG_KEYS), {
                    contentClass: ['v-bottom-sheet__content', props.contentClass],
                    modelValue: isActive.value,
                    'onUpdate:modelValue': (value: boolean) => (isActive.value = value),
                    class: ['v-bottom-sheet', { 'v-bottom-sheet--inset': props.inset }, props.class],
                    style: props.style
                } as Record<string, unknown>),
                slots
            );
    }
});
</script>
