import { ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const settings = vi.hoisted(() => ({
    pushNotifications: true,
    pushFriendRequest: true,
    pushSecurityAlerts: true,
    quietHoursStart: 22 as number | null,
    quietHoursEnd: 7 as number | null
}));

vi.mock('@/features/user-settings', () => ({ useUserSettingsStore: () => ({ current: settings }) }));
vi.mock('@/features/notifications/native-notify', () => ({ showNativeNotification: vi.fn() }));
vi.mock('@/utils/helpers/zoned-time', () => ({ zonedParts: () => ({ hour: new Date().getUTCHours() }) }));

import { createNotificationsNative } from '../stores/internal/notifications-native';
import { showNativeNotification } from '../native-notify';
import type { AppNotification } from '../types';

function setup() {
    const liveFriendChips = ref<{ key: string; notification: AppNotification }[]>([]);
    return { liveFriendChips, native: createNotificationsNative({ liveFriendChips } as never) };
}

const friend = { id: 1, type: 'friendRequest', isRead: false } as AppNotification;

describe('heures calmes : chips et notifications système', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('pendant la plage : ni chip ni notification système', () => {
        vi.setSystemTime(new Date('2026-07-18T23:00:00Z'));
        const { liveFriendChips, native } = setup();
        native.pushLiveFriendChip(friend);
        native.maybeShowNativeOsNotification(friend);
        expect(liveFriendChips.value).toHaveLength(0);
        expect(showNativeNotification).not.toHaveBeenCalled();
    });

    it('hors de la plage : les deux passent', () => {
        vi.setSystemTime(new Date('2026-07-18T12:00:00Z'));
        const { liveFriendChips, native } = setup();
        native.pushLiveFriendChip(friend);
        native.maybeShowNativeOsNotification(friend);
        expect(liveFriendChips.value).toHaveLength(1);
        expect(showNativeNotification).toHaveBeenCalledOnce();
    });
});
