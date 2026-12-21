import { defineComponent, toRefs, type PropType } from 'vue';
import { provideDefaults, type DefaultsOptions } from './defaults';

/**
 * Fournisseur de défauts interne aux composants maison (sortie de Vuetify, phase 3) : reprise de `VDefaultsProvider`
 * de Vuetify 3.12.8 (licence MIT), sans élément rendu. Sert aux composants qui l'emploient dans leur rendu (avatar,
 * bouton, carte…).
 */
export default defineComponent({
    name: 'KitDefaultsProvider',
    props: {
        defaults: Object as PropType<DefaultsOptions>,
        disabled: Boolean,
        reset: [Number, String],
        root: [Boolean, String],
        scoped: Boolean
    },
    setup(props, { slots }) {
        const { defaults, disabled, reset, root, scoped } = toRefs(props);
        provideDefaults(defaults, { reset, root, scoped, disabled });
        return () => slots.default?.();
    }
});
