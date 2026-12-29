import { onScopeDispose } from 'vue';

/** Un même geste pousse souvent plusieurs événements. */
const GROUP_MS = 400;

/**
 * Recharge un écran sans store quand ce qu’il affiche change ailleurs : autre membre du foyer, autre session.
 * @param load Rechargement de l’écran.
 * @param subscriptions Abonnements du store notifications à suivre (`subscribeToAccountChanged`…).
 * @returns Le rechargement à appeler depuis l’écran : il remplace celui qui attendait.
 */
export function useLiveReload(load: () => Promise<void>, subscriptions: ((listener: () => void) => () => void)[]) {
    let timer: ReturnType<typeof setTimeout> | null = null;

    function cancel() {
        if (timer) clearTimeout(timer);
        timer = null;
    }

    function reload() {
        cancel();
        return load();
    }

    const unsubscribers = subscriptions.map((subscribe) =>
        subscribe(() => {
            cancel();
            timer = setTimeout(() => void reload(), GROUP_MS);
        })
    );
    onScopeDispose(() => {
        cancel();
        unsubscribers.forEach((unsubscribe) => unsubscribe());
    });

    return reload;
}
