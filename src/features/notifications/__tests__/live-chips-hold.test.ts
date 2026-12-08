import { ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/user-settings', () => ({
    useUserSettingsStore: () => ({ current: { pushNotifications: true, pushFriendRequest: true } })
}));
vi.mock('@/features/notifications/native-notify', () => ({ showNativeNotification: vi.fn() }));

import { createNotificationsNative } from '../stores/internal/notifications-native';
import type { AppNotification } from '../types';

function setup() {
    const liveFriendChips = ref<{ key: string; notification: AppNotification }[]>([]);
    const native = createNotificationsNative({ liveFriendChips } as never);
    const push = () => native.pushLiveFriendChip({ id: 1, type: 'friendRequest', isRead: false } as AppNotification);
    return { liveFriendChips, native, push };
}

describe('chips live : pas de retrait pendant la lecture (WCAG 2.2.1)', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('se retire seul après le délai', () => {
        const { liveFriendChips, push } = setup();
        push();
        vi.advanceTimersByTime(8000);
        expect(liveFriendChips.value).toHaveLength(0);
    });

    it('reste affiché tant que le pointeur ou le focus est dessus, puis repart pour un délai complet', () => {
        const { liveFriendChips, native, push } = setup();
        push();
        native.holdLiveFriendChips();
        vi.advanceTimersByTime(60_000);
        expect(liveFriendChips.value).toHaveLength(1);

        native.releaseLiveFriendChips();
        vi.advanceTimersByTime(7999);
        expect(liveFriendChips.value).toHaveLength(1);
        vi.advanceTimersByTime(1);
        expect(liveFriendChips.value).toHaveLength(0);
    });

    it('un chip arrivé pendant la pause attend aussi', () => {
        const { liveFriendChips, native, push } = setup();
        native.holdLiveFriendChips();
        push();
        vi.advanceTimersByTime(20_000);
        expect(liveFriendChips.value).toHaveLength(1);
    });
});
