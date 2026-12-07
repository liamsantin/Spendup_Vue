import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import manifest from './corpus/manifest.json';

/** Garde-fou du corpus fabriqué (scripts/build-ocr-corpus.mjs) : fichiers présents, valeurs attendues cohérentes. */

type QrExpected = {
    payload: string;
    iban: string;
    amount: number | null;
    currency: string;
    referenceType: 'QRR' | 'SCOR';
    reference: string;
    billInformation: string | null;
};

const corpus = resolve(__dirname, 'corpus');
const byKind = (kind: string) => manifest.documents.filter((d) => d.kind === kind);

function mod97(text: string): number {
    const numeric = text.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
    let rest = 0;
    for (const c of numeric) rest = (rest * 10 + Number(c)) % 97;
    return rest;
}

function mod10Recursive(number: string): number {
    const table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];
    let carry = 0;
    for (const c of number) carry = table[(carry + Number(c)) % 10];
    return (10 - carry) % 10;
}

describe('corpus de test du lot 4', () => {
    it('contient le minimum prévu par la phase 0', () => {
        expect(byKind('tickets')).toHaveLength(20);
        expect(byKind('qr-factures')).toHaveLength(10);
        expect(byKind('certificats-salaire')).toHaveLength(5);
        expect(byKind('polices')).toHaveLength(5);
        expect(byKind('certificats-lpp')).toHaveLength(5);
        expect(byKind('decisions')).toHaveLength(3);
    });

    it('a chaque image sur le disque', () => {
        for (const d of manifest.documents) {
            expect(existsSync(resolve(corpus, d.file)), d.file).toBe(true);
            expect(readFileSync(resolve(corpus, d.file), 'utf8')).toMatch(/^<svg /);
        }
    });

    it('fabrique des QR-factures valides (IBAN, référence, structure)', () => {
        const bills = byKind('qr-factures').map((d) => d.expected as QrExpected);
        expect(bills.filter((b) => b.billInformation)).toHaveLength(5);
        expect(bills.filter((b) => b.referenceType === 'QRR')).toHaveLength(5);
        for (const b of bills) {
            const lines = b.payload.split('\r\n');
            expect(lines.slice(0, 3)).toEqual(['SPC', '0200', '1']);
            expect(lines[3]).toBe(b.iban);
            expect(lines).toHaveLength(32);
            expect(lines[30]).toBe('EPD');
            expect(mod97(b.iban.slice(4) + b.iban.slice(0, 4))).toBe(1);
            const iid = Number(b.iban.slice(4, 9));
            if (b.referenceType === 'QRR') {
                expect(iid).toBeGreaterThanOrEqual(30000);
                expect(iid).toBeLessThanOrEqual(31999);
                expect(b.reference).toMatch(/^\d{27}$/);
                expect(mod10Recursive(b.reference.slice(0, 26))).toBe(Number(b.reference[26]));
            } else {
                expect(iid).toBeLessThan(30000);
                expect(mod97(b.reference.slice(4) + b.reference.slice(0, 4))).toBe(1);
            }
            expect(lines[18]).toBe(b.amount === null ? '' : b.amount.toFixed(2));
            expect(lines[19]).toBe(b.currency);
        }
    });

    it('garde des certificats de salaire cohérents (net = brut − 9 − 10)', () => {
        for (const d of byKind('certificats-salaire')) {
            const boxes = (d.expected as { boxes: Record<string, number> }).boxes;
            const net = boxes['8'] - boxes['9'] - boxes['10.1'] - boxes['10.2'];
            expect(boxes['11']).toBeCloseTo(net, 2);
        }
    });
});
