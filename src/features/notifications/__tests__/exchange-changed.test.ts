import { describe, expect, it } from 'vitest';
import { parseExchangeChangedPayload } from '@/features/notifications/normalize';

describe('parseExchangeChangedPayload', () => {
    it('lit un changement connu et refuse le reste', () => {
        expect(parseExchangeChangedPayload({ change: 'exchangesCleared', exchangePublicId: null, withUserPublicId: 'U1' })).toEqual({
            change: 'exchangesCleared',
            exchangePublicId: null,
            withUserPublicId: 'U1'
        });
        expect(parseExchangeChangedPayload({ change: 'autre', withUserPublicId: 'U1' })).toBeNull();
        expect(parseExchangeChangedPayload({ change: 'exchangeCreated' })).toBeNull();
        expect(parseExchangeChangedPayload(null)).toBeNull();
    });
});
