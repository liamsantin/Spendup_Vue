import { computed } from 'vue';
import { useFamilyStore } from '@/features/family/stores/family-store';

/**
 * Création de ressources communes depuis les pages Comptes, Budgets et Objectifs (phase 6).
 * Charge le foyer au besoin (une seule requête) ; `canShare` : propriétaire ou admin, hors lecture seule.
 */
export function useFamilySharing() {
    const store = useFamilyStore();
    void store.ensureFamily();
    return {
        canShare: computed(() => store.family?.permissions.canManageResources === true),
        familyName: computed(() => store.family?.name ?? ''),
        currency: computed(() => store.family?.currency ?? null)
    };
}

/**
 * Droit de modifier un élément : le sien toujours, celui du foyer réservé au propriétaire et aux admins (l’API refuse les autres).
 * Le foyer n’est demandé qu’au premier élément commun.
 */
export function useFamilyManagement() {
    const store = useFamilyStore();
    return {
        canManage(item: { isFamily?: boolean } | null | undefined): boolean {
            if (item?.isFamily !== true) return true;
            if (!store.family) void store.ensureFamily();
            return store.permissions?.canManageResources === true;
        }
    };
}
