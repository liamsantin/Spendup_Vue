<script lang="ts">
/**
 * Espaceur (`app-spacer`), maison : reprise de `VSpacer` de Vuetify 3.12.8 (licence MIT),
 * même balise. Usages : docs/components/composants-maison.md.
 */
import '@/scss/components/spacer.css';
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
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppSpacer');
        provideSubDefaults();
        return () => h(props.tag, { class: ['app-spacer', props.class], style: props.style }, slots.default?.());
    }
});
</script>
