import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useLiveReload } from '@/features/notifications/composables/useLiveReload';

/** Un abonnement du store notifications, réduit à ses écouteurs. */
function channel() {
    const listeners = new Set<() => void>();
    return {
        listeners,
        subscribe: (listener: () => void) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        push: () => listeners.forEach((listener) => listener())
    };
}

describe('useLiveReload', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('groupe les événements proches en un seul rechargement', async () => {
        const load = vi.fn().mockResolvedValue(undefined);
        const [accounts, budgets] = [channel(), channel()];
        effectScope().run(() => useLiveReload(load, [accounts.subscribe, budgets.subscribe]));

        accounts.push();
        budgets.push();
        accounts.push();
        expect(load).not.toHaveBeenCalled();
        await vi.runAllTimersAsync();
        expect(load).toHaveBeenCalledTimes(1);

        budgets.push();
        await vi.runAllTimersAsync();
        expect(load).toHaveBeenCalledTimes(2);
    });

    it('recharger soi-même annule le rechargement en attente', async () => {
        const load = vi.fn().mockResolvedValue(undefined);
        const accounts = channel();
        const reload = effectScope().run(() => useLiveReload(load, [accounts.subscribe]))!;

        accounts.push();
        await reload();
        await vi.runAllTimersAsync();
        expect(load).toHaveBeenCalledTimes(1);
    });

    it('se désabonne et ne recharge plus une fois l’écran quitté', async () => {
        const load = vi.fn().mockResolvedValue(undefined);
        const accounts = channel();
        const scope = effectScope();
        scope.run(() => useLiveReload(load, [accounts.subscribe]));

        accounts.push();
        scope.stop();
        await vi.runAllTimersAsync();
        expect(load).not.toHaveBeenCalled();
        expect(accounts.listeners.size).toBe(0);
    });
});
