import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';

vi.mock('@/utils/helpers/fetch-helpers', () => ({
    fetchWrapper: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));

import { useAuthStore } from '@/features/auth';
import { calendarApi } from '@/features/calendar/api';
import { useCalendarPreferences } from '@/features/calendar/composables/useCalendarPreferences';
import type { CalendarPreferences } from '@/features/calendar/types';
import { useFlowScope } from '@/features/dashboard/flow-scope';
import { familyApi } from '@/features/family/api';
import { useFamilyStore } from '@/features/family/stores/family-store';
import type { Family } from '@/features/family/types';
import { useProjectionsStore } from '@/features/projections/stores/projections-store';
import type { ProjectionSummary } from '@/features/projections/types';

const familyOf = (name: string) => ({ publicId: name, name, permissions: { canManageCode: false } }) as unknown as Family;

describe('déconnexion puis connexion d’une autre personne dans le même onglet', () => {
    beforeEach(() => {
        createTestPinia();
        vi.restoreAllMocks();
        // état gardé hors des stores (réglages d'agenda, périmètre) : remis à zéro entre deux tests
        useAuthStore().clearSession();
        vi.spyOn(familyApi, 'received').mockResolvedValue([]);
        vi.spyOn(familyApi, 'members').mockResolvedValue({ members: [], pendingInvitations: [] } as never);
    });

    it('oublie le foyer, les projections, le périmètre et les réglages d’agenda', async () => {
        const get = vi.spyOn(familyApi, 'get').mockResolvedValue(null as never);
        const family = useFamilyStore();
        await family.load();
        useFlowScope().setScope('foyer');
        useProjectionsStore().items = [{ publicId: 'P1' } as ProjectionSummary];
        const preferences = vi
            .spyOn(calendarApi, 'preferences')
            .mockResolvedValue({ defaultReminderMinutes: 60 } as unknown as CalendarPreferences);
        await useCalendarPreferences().load();

        get.mockResolvedValue(familyOf('Foyer de B'));
        useAuthStore().clearSession();
        expect(family.loaded).toBe(false);

        expect(useProjectionsStore().items).toEqual([]);
        expect(useFlowScope().scope.value).toBe('visible');
        expect(useCalendarPreferences().preferences.value).toBeNull();
        // la page Foyer ouverte sans foyer par la première personne ne cache pas celui de la suivante
        await family.ensureFamily();
        expect(family.family?.name).toBe('Foyer de B');
        await useCalendarPreferences().load();
        expect(preferences).toHaveBeenCalledTimes(2);
    });

    it('ignore une réponse demandée avant la déconnexion', async () => {
        let answer!: (value: Family) => void;
        vi.spyOn(familyApi, 'get').mockImplementation(() => new Promise((resolve) => (answer = resolve)));
        let settings!: (value: CalendarPreferences) => void;
        vi.spyOn(calendarApi, 'preferences').mockImplementation(() => new Promise((resolve) => (settings = resolve)));
        const family = useFamilyStore();
        const loading = Promise.all([family.ensureFamily(), useCalendarPreferences().load()]);

        useAuthStore().clearSession();
        answer(familyOf('Foyer de A'));
        settings({} as CalendarPreferences);
        await loading;

        expect(family.family).toBeNull();
        expect(useCalendarPreferences().preferences.value).toBeNull();
    });
});
