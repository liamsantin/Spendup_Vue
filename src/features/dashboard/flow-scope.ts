import { computed, ref } from 'vue';
import { useFamilyStore } from '@/features/family/stores/family-store';

/** Périmètre de « Mon mois », du tableau de bord et des prévisions. `visible` est le défaut, et le seul hors foyer. */
export const FLOW_SCOPES = ['visible', 'personnel', 'foyer'] as const;
export type FlowScope = (typeof FLOW_SCOPES)[number];

const scope = ref<FlowScope>('visible');

/** Déconnexion : retour au périmètre par défaut. */
export function resetFlowScope() {
    scope.value = 'visible';
}

/**
 * Périmètre partagé par le tableau de bord, « Mon mois » et les prévisions. Sans foyer, l'API reste sur `visible`
 * même si un choix précédent traîne.
 */
export function useFlowScope() {
    const store = useFamilyStore();
    void store.ensureFamily();
    const hasFamily = computed(() => store.family != null);
    const apiScope = computed<FlowScope>(() => (hasFamily.value ? scope.value : 'visible'));

    function setScope(next: FlowScope) {
        scope.value = next;
    }

    return { scope, hasFamily, apiScope, setScope };
}
