<script lang="ts">
/**
 * Langue des composants d'une partie de la page, maison : reprise de `VLocaleProvider` de Vuetify
 * 3.12.8 (licence MIT) : textes, formats de date et sens d'écriture. Non repris, faute d'usage : textes et langue de
 * repli propres à cette partie de la page.
 */
import '@/scss/components/locale-provider.css';
import { defineComponent, h } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps } from '@/components/shared/kit/styling';
import { provideLocale } from '@/components/shared/kit/theme';

export default defineComponent({
    name: 'AppLocaleProvider',
    props: {
        locale: String,
        rtl: { type: Boolean, default: undefined },
        ...componentProps,
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppLocaleProvider');
        const { rtlClasses } = provideLocale(props);
        provideSubDefaults();
        return () => h('div', { class: ['app-locale-provider', rtlClasses.value, props.class], style: props.style }, [slots.default?.()]);
    }
});
</script>
