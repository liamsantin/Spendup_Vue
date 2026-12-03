import { watch, type Ref } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';

/** État gardé d'une liste : filtres et tri (paramètres d'adresse) et « inactifs affichés ». */
type SavedListState = { query: LocationQuery; showInactive?: boolean };

const STORAGE_PREFIX = 'spendup.listState.';

function read(key: string): SavedListState | null {
    try {
        const raw = sessionStorage.getItem(STORAGE_PREFIX + key);
        const parsed: unknown = raw ? JSON.parse(raw) : null;
        if (!parsed || typeof parsed !== 'object' || !('query' in parsed)) return null;
        return parsed as SavedListState;
    } catch {
        return null;
    }
}

function write(key: string, state: SavedListState | null): void {
    try {
        if (state) sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(state));
        else sessionStorage.removeItem(STORAGE_PREFIX + key);
    } catch {
        // stockage indisponible : les filtres ne sont pas gardés
    }
}

/**
 * Filtres, tri et « inactifs affichés » d'une liste gardés pour la session (réglage `rememberListFilters`) : en revenant
 * sur la page sans paramètres (par le menu), l'état précédent est rétabli. Réglage coupé : rien n'est gardé, l'état
 * enregistré est effacé.
 * @param pageKey Clé de la liste (une par page).
 * @param showInactive Interrupteur « inactifs affichés » de la page, s'il y en a un.
 */
export function useRememberedListState(pageKey: string, showInactive?: Ref<boolean>): void {
    const route = useRoute();
    const router = useRouter();
    const settings = useUserSettingsStore();
    const enabled = () => settings.current.rememberListFilters;

    if (enabled()) {
        const saved = read(pageKey);
        if (saved) {
            if (showInactive && typeof saved.showInactive === 'boolean') showInactive.value = saved.showInactive;
            if (Object.keys(route.query).length === 0 && Object.keys(saved.query).length > 0) {
                void router.replace({ query: saved.query });
            }
        }
    } else {
        write(pageKey, null);
    }

    watch(
        () => [route.path, route.query, showInactive?.value] as const,
        ([path, query, inactive], previous) => {
            // Navigation vers une autre page : l'état de celle-ci ne change pas.
            if (previous && path !== previous[0]) return;
            if (!enabled()) return write(pageKey, null);
            write(pageKey, { query: { ...query }, ...(inactive === undefined ? {} : { showInactive: inactive }) });
        },
        { deep: true }
    );
}
