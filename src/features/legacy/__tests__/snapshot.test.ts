import { describe, expect, it } from 'vitest';
import { buildLegacySnapshot, LEGACY_SNAPSHOT_MAX, parseLegacySnapshot, serializeLegacySnapshot } from '@/features/legacy/snapshot';

describe('copie datée d’une entité', () => {
    it('garde les champs utiles, ignore vides, valeurs chiffrées et nombres invalides', () => {
        expect(
            buildLegacySnapshot({
                name: '  Name  ',
                institution: 'enc:v1:abcdefghijklmnopqrstuvwxyz0123456789ABCDEF',
                reference: '',
                amount: 12.345,
                currency: 'chf',
                details: { a: 'x', b: null, c: 3, d: Number.NaN, e: 'enc:d1:AAAA' }
            })
        ).toEqual({ v: 1, name: 'Name', amount: 12.35, currency: 'CHF', details: { a: 'x', c: '3' } });
        expect(buildLegacySnapshot({ name: 'enc:v1:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' })).toBeNull();
        expect(buildLegacySnapshot({ name: 'Name', currency: 'CHF' })).toEqual({ v: 1, name: 'Name' });
    });

    it('le JSON reste sous la limite (détails, puis référence, retirés)', () => {
        const long = 'x'.repeat(500);
        const snapshot = buildLegacySnapshot({
            name: long,
            institution: long,
            reference: long,
            details: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`k${i}`, long]))
        })!;
        const text = serializeLegacySnapshot(snapshot);
        expect(text.length).toBeLessThanOrEqual(LEGACY_SNAPSHOT_MAX);
        expect(parseLegacySnapshot(text)).toMatchObject({ name: snapshot.name, institution: snapshot.institution });
    });

    it('lecture tolérante : absente, illisible ou mal formée → null', () => {
        expect(parseLegacySnapshot(null)).toBeNull();
        expect(parseLegacySnapshot('enc:d1:AAAA')).toBeNull();
        expect(parseLegacySnapshot('{')).toBeNull();
        expect(parseLegacySnapshot(JSON.stringify({ v: 2, name: 'x' }))).toBeNull();
        expect(parseLegacySnapshot(JSON.stringify({ v: 1, name: 'x', amount: 'y', details: { a: 1, b: 'c' } }))).toEqual({
            v: 1,
            name: 'x',
            details: { b: 'c' }
        });
    });
});
