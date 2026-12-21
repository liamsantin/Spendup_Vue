import { defineComponent, getCurrentInstance, h, ref, type Component } from 'vue';

/**
 * Enveloppe maison d'un composant de Vuetify (sortie de Vuetify, phase 2) : rend `inner` exactement comme s'il était
 * écrit dans la page.
 * - Props, attributs, classes, styles et écouteurs lui passent bruts (`inheritAttrs: false`, puis tous les `attrs`) :
 *   aucune conversion ici, un `hide-details` nu reste celui de Vuetify, les défauts globaux de Vuetify s'appliquent.
 * - Les slots lui passent tels quels (même objet).
 * - Le vnode intérieur porte l'identifiant `scoped` du parent : Vuetify le recopie sur ce qu'il rend hors de sa racine
 *   (surcouches téléportées, voile du tiroir : `useScopeId`), comme quand la page l'écrit elle-même.
 * - Une référence de modèle (`ref`) posée sur l'enveloppe donne accès à l'instance intérieure (`$el`, `focus`,
 *   `validate`…).
 *
 * Le type rendu est celui du composant enveloppé : les pages gardent la vérification de types de Vuetify.
 */
export function wrapVuetify<T extends Component>(name: string, inner: T): T {
    return defineComponent({
        name,
        inheritAttrs: false,
        setup(_, { attrs, slots, expose }) {
            const instance = getCurrentInstance();
            const innerRef = ref<Record<PropertyKey, unknown> | null>(null);
            expose(
                new Proxy(
                    {},
                    {
                        get: (_target, key) => innerRef.value?.[key],
                        has: (_target, key) => innerRef.value != null && key in innerRef.value
                    }
                )
            );
            return () => {
                const vnode = h(inner as Component, { ...attrs, ref: innerRef }, slots);
                vnode.scopeId = instance?.vnode.scopeId ?? null;
                return vnode;
            };
        }
    }) as unknown as T;
}
