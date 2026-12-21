import { h, toRef, type FunctionalComponent } from 'vue';
import AppProgressLinear from '@/components/shared/progress/AppProgressLinear.vue';

/**
 * Chargement des composants maison (sortie de Vuetify, phase 3) : reprise de `makeLoaderProps`, `useLoader` et
 * `LoaderSlot` de Vuetify 3.12.8 (licence MIT). La barre est la barre de progression maison (même rendu).
 */

export const loaderProps = { loading: [Boolean, String] };

export function useLoader(props: { loading?: boolean | string }, name: string) {
    return { loaderClasses: toRef(() => ({ [`${name}--loading`]: props.loading })) };
}

export const LoaderSlot: FunctionalComponent<{ name: string; active?: boolean; color?: string; absolute?: boolean }> = (props, { slots }) =>
    h('div', { class: `${props.name}__loader` }, [
        slots.default?.({ color: props.color, isActive: props.active }) ||
            h(AppProgressLinear, {
                absolute: props.absolute,
                active: props.active,
                color: props.color,
                height: '2',
                indeterminate: true
            })
    ]);
