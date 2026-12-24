import { effectScope } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import { usePeriodUnlock } from '@/features/accounts/composables/usePeriodUnlock';
import { isPeriodLocked, lockedPeriodsOf } from '@/features/accounts/period-lock';
import { AppError } from '@/utils/errors/app-error';

const period = { accountPublicId: 'ACC1', balanceSnapshotPublicId: 'SNAP1', from: '2026-11-01', to: '2026-11-30' };
const locked = () => new AppError('Période verrouillée.', 409, 'PERIOD_LOCKED', { periods: [period] });
const tick = () => new Promise((resolve) => setTimeout(resolve));

function setup() {
    const scope = effectScope();
    return { scope, unlock: scope.run(() => usePeriodUnlock())! };
}

describe('période verrouillée', () => {
    it('reconnaît le refus et lit les périodes', () => {
        expect(isPeriodLocked(locked())).toBe(true);
        expect(lockedPeriodsOf(locked())).toEqual([period]);
        expect(lockedPeriodsOf(new AppError('Conflit', 409, 'OTHER'))).toBeNull();
        expect(lockedPeriodsOf(new AppError('Verrou', 409, 'PERIOD_LOCKED'))).toEqual([]);
    });

    it('écrit directement quand rien n’est verrouillé', async () => {
        const { unlock } = setup();
        const write = vi.fn(async (unlockPeriod: boolean) => unlockPeriod);
        await expect(unlock.run(write)).resolves.toEqual({ value: false });
        expect(write).toHaveBeenCalledTimes(1);
        expect(unlock.open.value).toBe(false);
    });

    it('demande, puis rejoue la même écriture en retirant le verrou', async () => {
        const { unlock } = setup();
        const write = vi.fn(async (unlockPeriod: boolean) => {
            if (!unlockPeriod) throw locked();
            return 'écrit';
        });
        const result = unlock.run(write);
        await tick();
        expect(unlock.open.value).toBe(true);
        expect(unlock.periods.value).toEqual([period]);
        unlock.confirm();
        await expect(result).resolves.toEqual({ value: 'écrit' });
        expect(write.mock.calls.map(([unlockPeriod]) => unlockPeriod)).toEqual([false, true]);
        expect(unlock.open.value).toBe(false);
    });

    it('n’écrit rien si la personne ferme la fenêtre', async () => {
        const { unlock } = setup();
        const write = vi.fn(async () => {
            throw locked();
        });
        const result = unlock.run(write);
        await tick();
        unlock.cancel();
        await expect(result).resolves.toBeNull();
        expect(write).toHaveBeenCalledTimes(1);
        expect(unlock.open.value).toBe(false);
    });

    it('laisse passer les autres erreurs, et ne reste pas en attente si l’écran disparaît', async () => {
        const { scope, unlock } = setup();
        await expect(
            unlock.run(async () => {
                throw new AppError('Montant invalide.', 400);
            })
        ).rejects.toThrow('Montant invalide.');
        const result = unlock.run(async () => {
            throw locked();
        });
        await tick();
        scope.stop();
        await expect(result).resolves.toBeNull();
    });
});
