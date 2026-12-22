<script lang="ts">
/**
 * Langue des composants d'une partie de la page (`v-locale-provider`), maison (sortie de Vuetify, phase 6) : reprise de
 * `VLocaleProvider` de Vuetify 3.12.8 (licence MIT) : textes, formats de date et sens d'écriture.
 */
import 'vuetify/lib/components/VLocaleProvider/VLocaleProvider.css';
import { defineComponent, h } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps } from '@/components/shared/kit/styling';
import { provideLocale } from '@/components/shared/kit/theme';

export default defineComponent({
    name: 'AppLocaleProvider',
    props: {
        locale: String,
        fallbackLocale: String,
        messages: Object,
        rtl: { type: Boolean, default: undefined },
        ...componentProps,
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VLocaleProvider');
        const { rtlClasses } = provideLocale(props);
        provideSubDefaults();
        return () => h('div', { class: ['v-locale-provider', rtlClasses.value, props.class], style: props.style }, [slots.default?.()]);
    }
});
</script>
