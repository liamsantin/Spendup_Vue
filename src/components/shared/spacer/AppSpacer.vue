<script lang="ts">
/**
 * Espaceur (`v-spacer`), maison (sortie de Vuetify, phase 3) : reprise de `VSpacer` de Vuetify 3.12.8 (licence MIT),
 * même balise et même classe. Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VGrid/VSpacer.css';
import { defineComponent, h, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps } from '@/components/shared/kit/styling';

export default defineComponent({
    name: 'AppSpacer',
    props: {
        tag: { type: String as PropType<string>, default: 'div' },
        ...componentProps,
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VSpacer');
        provideSubDefaults();
        return () => h(props.tag, { class: ['v-spacer', props.class], style: props.style }, slots.default?.());
    }
});
</script>
