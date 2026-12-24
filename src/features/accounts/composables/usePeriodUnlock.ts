import { onScopeDispose, ref } from 'vue';
import { lockedPeriodsOf, type LockedPeriod } from '@/features/accounts/period-lock';

/**
 * Écriture refusée par une période verrouillée : on demande confirmation (`PeriodUnlockModal`), puis la même écriture est
 * rejouée avec `unlockPeriod`, qui retire le verrou. Les autres erreurs passent telles quelles.
 */
export function usePeriodUnlock() {
    const open = ref(false);
    const periods = ref<LockedPeriod[]>([]);
    let answer: ((confirmed: boolean) => void) | null = null;

    function reply(confirmed: boolean) {
        const pending = answer;
        answer = null;
        open.value = false;
        pending?.(confirmed);
    }

    onScopeDispose(() => reply(false));

    /**
     * @param write Écriture à tenter ; reçoit `true` une fois le déverrouillage confirmé.
     * @returns Le résultat, ou `null` si la personne garde le verrou : rien n'est alors écrit.
     */
    async function run<T>(write: (unlockPeriod: boolean) => Promise<T>): Promise<{ value: T } | null> {
        try {
            return { value: await write(false) };
        } catch (error: unknown) {
            const locked = lockedPeriodsOf(error);
            if (!locked) throw error;
            periods.value = locked;
            open.value = true;
            const confirmed = await new Promise<boolean>((resolve) => {
                answer = resolve;
            });
            return confirmed ? { value: await write(true) } : null;
        }
    }

    return {
        open,
        periods,
        confirm: () => reply(true),
        /** Fermer la fenêtre (croix, Échap, « Annuler ») garde le verrou. */
        cancel: () => reply(false),
        run
    };
}

export type PeriodUnlock = ReturnType<typeof usePeriodUnlock>;
