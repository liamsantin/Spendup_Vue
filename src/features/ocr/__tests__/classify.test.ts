import { describe, expect, it, vi } from 'vitest';
import { classifyDocument, classifyKind, suggestedFileName } from '@/features/ocr/classify';
import { demoOcrSamplePages, type DemoOcrSampleKind } from '@/features/demo/ocr-samples/documents';
import { pageLines } from '@/features/ocr/document';

vi.mock('@/features/ocr/pdf', () => ({
    isPdf: vi.fn(async (file: Blob) => file.type === 'application/pdf'),
    openPdfDocument: vi.fn(async () => ({ numPages: 2, loadingTask: { destroy: vi.fn() }, getPage: vi.fn() })),
    extractPages: vi.fn(async () => [
        { page: 1, tokens: [{ text: 'Relevé de compte avec assez de texte', x: 0, y: 700, w: 200 }] },
        { page: 2, tokens: [] }
    ]),
    renderPdfPage: vi.fn()
}));

const today = new Date(2026, 11, 8);
const sampleLines = (kind: DemoOcrSampleKind) => demoOcrSamplePages(kind, today).flatMap((page) => pageLines(page));

describe('type de document reconnu (lot 4, phase 7)', () => {
    it.each([
        ['statement', 'accountStatement'],
        ['loan', 'loanContract'],
        ['execution', 'securities'],
        ['lease', 'lease'],
        ['rentIncrease', 'lease']
    ] as const)('document d’exemple %s → %s', (sample, kind) => {
        expect(classifyKind(sampleLines(sample))).toBe(kind);
    });

    it.each([
        [['Lohnausweis', 'Bruttolohn 85 000'], 'salaryCertificate'],
        [['Caisse de pension', 'Certificat de prévoyance 2026', 'Avoir de vieillesse'], 'lppCertificate'],
        [['Récépissé', 'Section paiement', 'Compte / Payable à'], 'qrBill'],
        [['Décision de taxation 2025', 'Revenu imposable'], 'taxDecision'],
        [['Attestation de don', 'Montant déductible'], 'taxAttestation'],
        [['Décompte de prestations', 'Quote-part 10 %'], 'benefitStatement'],
        [['Police d’assurance', 'Prime mensuelle', 'Franchise 300'], 'insurancePolicy'],
        [['Facture n° 1234', 'Échéance 31.12.2026'], 'bill'],
        [['COOP', 'TOTAL 23.50', 'TVA 2.6 %', 'Merci'], 'receipt']
    ] as const)('%j → %s', (lines, kind) => {
        expect(classifyKind([...lines])).toBe(kind);
    });

    it('texte sans libellé caractéristique : non reconnu', () => {
        expect(classifyKind(['Bonjour', 'Compte rendu de la réunion du club'])).toBeNull();
        expect(classifyDocument([])).toBeNull();
    });

    it('libellé cherché comme mot entier (« bar » ne trouve pas « barre »)', () => {
        expect(classifyKind(['Barre de céréales', 'Totalement', 'Cartes postales'])).toBeNull();
    });

    it('date et émetteur pris dans le haut du document', () => {
        expect(classifyDocument(sampleLines('loan'))).toEqual({ kind: 'loanContract', date: '2027-01-01', issuer: 'UBS' });
        expect(classifyDocument(sampleLines('lease'))?.issuer).toBe('Régie du Lac');
    });

    it('nom proposé : type, émetteur, date, extension, sans caractère interdit', () => {
        expect(suggestedFileName('Bail', { issuer: 'Régie A/B', date: '2027-01-01' }, 'pdf')).toBe('Bail Régie A B 2027-01-01.pdf');
        expect(suggestedFileName('Ticket', { issuer: null, date: null }, 'jpg')).toBe('Ticket.jpg');
    });
});

describe('lecture sans OCR (analyse au dépôt)', () => {
    it('photo : rien n’est lu, le moteur n’est pas chargé', async () => {
        const { readDocument } = await import('@/features/ocr/document');
        const openSession = vi.fn();
        const reading = await readDocument(new Blob(['x'], { type: 'image/jpeg' }), { locale: 'fr', ocr: false, openSession });
        expect(reading).toEqual({ pages: [{ page: 1, tokens: [] }], source: 'text', unread: true });
        expect(openSession).not.toHaveBeenCalled();
    });

    it('PDF en partie scanné : la couche texte est gardée, la page scannée reste vide', async () => {
        const { readDocument } = await import('@/features/ocr/document');
        const openSession = vi.fn();
        const reading = await readDocument(new Blob(['%PDF'], { type: 'application/pdf' }), { locale: 'fr', ocr: false, openSession });
        expect(reading.unread).toBe(true);
        expect(reading.source).toBe('text');
        expect(reading.pages[1].tokens).toEqual([]);
        expect(openSession).not.toHaveBeenCalled();
    });
});
