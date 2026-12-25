import { computed, toValue, useId, type MaybeRefOrGetter } from 'vue';

/** Touche → rang de l'onglet visé, parmi les onglets non désactivés. */
const TARGETS: Record<string, (index: number, count: number) => number> = {
    ArrowRight: (index, count) => (index + 1) % count,
    ArrowLeft: (index, count) => (index - 1 + count) % count,
    Home: () => 0,
    End: (_index, count) => count - 1
};

/**
 * Barre d'onglets (`AppTabsShell`, `AppModalTabs`, `FriendQrModal`) : rôles, lien entre un onglet et son panneau, un
 * seul arrêt de tabulation. Flèches, Début et Fin déplacent le focus sans changer d'onglet ; Entrée ou Espace l'ouvre.
 */
export function useTabBar(
    tabs: MaybeRefOrGetter<readonly { value: string; disabled?: boolean }[]>,
    current: MaybeRefOrGetter<string | null | undefined>
) {
    const uid = useId();
    const tabId = (value: string) => `tab-${uid}-${value}`;
    const panelId = (value: string) => `tabpanel-${uid}-${value}`;
    /** Onglet atteint par Tab : l'onglet ouvert, sinon le premier utilisable. */
    const tabStop = computed(() => {
        const usable = toValue(tabs).filter((item) => !item.disabled);
        return (usable.find((item) => item.value === toValue(current)) ?? usable[0])?.value;
    });

    function onKeydown(event: KeyboardEvent): void {
        const target = event.currentTarget as HTMLElement;
        const bar = target.closest('[role="tablist"]');
        const move = TARGETS[event.key];
        if (!bar || !move) return;
        const usable = [...bar.querySelectorAll<HTMLElement>('[role="tab"]:not(:disabled)')];
        event.preventDefault();
        usable[move(usable.indexOf(target), usable.length)]?.focus();
    }

    const tabAttrs = (value: string) => ({
        id: tabId(value),
        role: 'tab',
        'aria-selected': toValue(current) === value,
        'aria-controls': panelId(value),
        tabindex: tabStop.value === value ? 0 : -1,
        onKeydown
    });
    const panelAttrs = (value: string) => ({ id: panelId(value), role: 'tabpanel', 'aria-labelledby': tabId(value) });

    return { tabId, panelId, tabAttrs, panelAttrs };
}
