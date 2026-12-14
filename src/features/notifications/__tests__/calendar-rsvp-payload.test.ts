import { describe, expect, it } from 'vitest';
import { parseCalendarRsvpChangedPayload } from '@/features/notifications/normalize';

describe('payload calendarRsvpChanged', () => {
    it('garde un payload complet, accepte un invité sans compte, refuse le reste', () => {
        expect(parseCalendarRsvpChangedPayload({ eventPublicId: ' e1 ', userPublicId: 'u1', status: 'accepte' })).toEqual({
            eventPublicId: 'e1',
            userPublicId: 'u1',
            status: 'accepte'
        });
        // invité sans compte (réponse par le lien de l'e-mail) : pas d'identifiant
        expect(parseCalendarRsvpChangedPayload({ eventPublicId: 'e1', status: 'accepte' })).toEqual({
            eventPublicId: 'e1',
            userPublicId: null,
            status: 'accepte'
        });
        expect(parseCalendarRsvpChangedPayload({ eventPublicId: 'e1' })).toBeNull();
        expect(parseCalendarRsvpChangedPayload(null)).toBeNull();
    });
});
