import { defineComponent, h } from 'vue';
import { asProp, useComponentDefaults } from './defaults';
import { componentProps } from './styling';

/**
 * `createSimpleFunctional` de Vuetify 3.12.8 (licence MIT) pour les composants maison (sortie de Vuetify, phase 3) :
 * un élément `tag` de classe `klass`, défauts lus sous `defaultsName` (nom du composant Vuetify, p. ex. `VAlertTitle`).
 */
export function createSimpleFunctional(klass: string, tag: string, defaultsName: string, name: string) {
    return defineComponent({
        name,
        props: { tag: { type: String, default: tag }, ...componentProps, ...asProp },
        setup(rawProps, { slots }) {
            const { props, provideSubDefaults } = useComponentDefaults(rawProps, defaultsName);
            provideSubDefaults();
            return () => h(props.tag, { class: [klass, props.class], style: props.style }, slots.default?.());
        }
    });
}
