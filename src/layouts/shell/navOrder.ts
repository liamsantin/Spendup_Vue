import { computed, ref } from 'vue';
import { sanitizeModuleIds } from '@/features/user-settings/planning';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';

/** Sections épinglées en tête : jamais déplacées, jamais déplaçables par-dessus, jamais masquées. */
export const LOCKED_NAV_IDS: readonly string[] = ['dashboard'];

/**
 * Sections du menu principal, dans l'ordre par défaut, avec la clé de leur libellé. Leurs ids sont ceux des réglages
 * `hiddenModules` et `navOrder` (motif de l'API : minuscules, chiffres, tirets). `tools` n'existe pas en mode démo.
 */
export const PRIMARY_NAV_SECTIONS: readonly { id: string; labelKey: string }[] = [
    { id: 'dashboard', labelKey: 'nav.items.dashboard' },
    { id: 'finances', labelKey: 'nav.headers.finances' },
    { id: 'recurrences', labelKey: 'nav.headers.recurrences' },
    { id: 'planning', labelKey: 'nav.headers.planning' },
    { id: 'wealth', labelKey: 'nav.headers.wealth' },
    { id: 'tools', labelKey: 'nav.headers.tools' },
    { id: 'gestion', labelKey: 'nav.headers.gestion' },
    { id: 'network', labelKey: 'nav.headers.network' }
];

/** Ancienne clé locale de l'ordre du menu (avant la synchronisation serveur) : lue une seule fois, puis supprimée. */
const STORAGE_KEY = 'spendup.nav.order';
export const LEGACY_NAV_ORDER_STORAGE_KEY = STORAGE_KEY;

/**
 * Trie les sections selon l'ordre sauvegardé. Les sections verrouillées gardent leur
 * place en tête ; une section absente de l'ordre sauvegardé (ajoutée depuis) se glisse
 * après celle qui la précède par défaut ; un id sauvegardé qui n'existe plus est ignoré.
 */
export function applyNavOrder<T extends { id: string }>(items: readonly T[], order: readonly string[]): T[] {
    const locked = items.filter((item) => LOCKED_NAV_IDS.includes(item.id));
    const movable = items.filter((item) => !LOCKED_NAV_IDS.includes(item.id));
    const byId = new Map(movable.map((item) => [item.id, item]));

    const result: T[] = [];
    const seen = new Set<string>();
    for (const id of order) {
        const item = byId.get(id);
        if (item && !seen.has(id)) {
            result.push(item);
            seen.add(id);
        }
    }
    movable.forEach((item, index) => {
        if (seen.has(item.id)) return;
        const previous = movable[index - 1];
        const at = previous ? result.findIndex((entry) => entry.id === previous.id) + 1 : 0;
        result.splice(at, 0, item);
        seen.add(item.id);
    });
    return [...locked, ...result];
}

/** Place `fromId` juste avant ou après `overId`. Renvoie la liste inchangée si rien ne bouge. */
export function moveNavId(ids: readonly string[], fromId: string, overId: string, after: boolean): string[] {
    if (fromId === overId || !ids.includes(fromId) || !ids.includes(overId)) return [...ids];
    const rest = ids.filter((id) => id !== fromId);
    const target = rest.indexOf(overId) + (after ? 1 : 0);
    rest.splice(target, 0, fromId);
    return rest;
}

/** Décale `id` d'un cran (delta ±1) ; ne sort pas de la liste. */
export function shiftNavId(ids: readonly string[], id: string, delta: number): string[] {
    const from = ids.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= ids.length) return [...ids];
    const next = [...ids];
    next.splice(from, 1);
    next.splice(to, 0, id);
    return next;
}

/** Retire du menu les sections masquées par l'utilisateur ; une section verrouillée reste toujours visible. */
export function withoutHiddenNav<T extends { id: string }>(items: readonly T[], hidden: readonly string[]): T[] {
    if (!hidden.length) return [...items];
    const set = new Set(hidden);
    return items.filter((item) => LOCKED_NAV_IDS.includes(item.id) || !set.has(item.id));
}

/**
 * Ordre complet à enregistrer quand l'utilisateur réordonne les sections visibles : les sections masquées gardent
 * leur place, les visibles prennent le nouvel ordre dans les places restantes.
 * @param fullOrder Ordre courant de toutes les sections déplaçables (visibles et masquées).
 * @param visibleOrder Nouvel ordre des sections visibles.
 */
export function mergeVisibleNavOrder(fullOrder: readonly string[], visibleOrder: readonly string[]): string[] {
    const visible = new Set(visibleOrder);
    const queue = [...visibleOrder];
    const merged = fullOrder.map((id) => (visible.has(id) ? (queue.shift() as string) : id));
    return [...merged, ...queue];
}

function readLegacyOrder(): string[] | null {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw == null) return null;
        return sanitizeModuleIds(JSON.parse(raw));
    } catch {
        // valeur illisible : traitée comme vide, donc simplement supprimée
        return [];
    }
}

function removeLegacyOrder() {
    try {
        window.localStorage.removeItem(STORAGE_KEY);
    } catch {
        /* stockage indisponible : rien à nettoyer */
    }
}

let migration: Promise<boolean> | null = null;

/**
 * Migration douce de l'ancien ordre local : envoyé une fois (PATCH des réglages) si l'ordre serveur est vide,
 * puis la clé locale est supprimée ; sinon la clé est supprimée sans rien envoyer. En cas d'échec de l'envoi,
 * la clé reste pour un prochain essai. À appeler une fois les réglages chargés.
 * @returns `true` si un ordre local a été envoyé.
 */
export function migrateLegacyNavOrder(store = useUserSettingsStore()): Promise<boolean> {
    if (migration) return migration;
    migration = (async () => {
        const legacy = readLegacyOrder();
        if (legacy === null) return false;
        if (store.current.navOrder.length || !legacy.length) {
            removeLegacyOrder();
            return false;
        }
        await store.patchSettings({ navOrder: legacy });
        removeLegacyOrder();
        return true;
    })().finally(() => {
        migration = null;
    });
    return migration;
}

/** Ordre en cours d'envoi, affiché sans attendre la réponse du serveur. */
const pendingOrder = ref<string[] | null>(null);
let saveSeq = 0;

/** Ordre des sections choisi par l'utilisateur : réglage serveur `navOrder`, enregistré par PATCH. */
export function useNavOrder() {
    const store = useUserSettingsStore();
    const savedOrder = computed<string[]>(() => pendingOrder.value ?? store.current.navOrder);

    async function save(order: readonly string[]) {
        const next = sanitizeModuleIds(order);
        const ticket = ++saveSeq;
        pendingOrder.value = next;
        try {
            await store.patchSettings({ navOrder: next });
        } catch {
            /* échec : le menu reprend l'ordre enregistré sur le serveur */
        } finally {
            if (ticket === saveSeq) pendingOrder.value = null;
        }
    }

    return {
        savedOrder,
        save,
        reset: () => save([])
    };
}
