import { describe, expect, it } from 'vitest';
import { buildCancellationLetter, contractLetterLangOf, senderBlockOf } from '@/features/contracts/letter';

const base = {
    contractName: 'Assurance ménage',
    contractNumber: '12.345.678',
    effectiveOn: '2027-03-31',
    place: 'Lausanne',
    date: '2026-12-12',
    senderName: 'Camille Rochat'
};

describe('lettre de résiliation', () => {
    it('compose la lettre en français avec la fin souhaitée et le numéro', () => {
        const letter = buildCancellationLetter({ ...base, lang: 'fr' });
        expect(letter.placeDate).toBe('Lausanne, le 12 décembre 2026');
        expect(letter.subject).toBe('Résiliation du contrat « Assurance ménage »');
        expect(letter.reference).toBe('N° de contrat ou de police : 12.345.678');
        expect(letter.body[0]).toContain('pour le 31 mars 2027');
        expect(letter.signature).toBe('Camille Rochat');
    });

    it('sans fin choisie ni numéro : prochaine échéance possible, pas de référence', () => {
        const letter = buildCancellationLetter({ ...base, lang: 'de', effectiveOn: null, contractNumber: ' ', place: '' });
        expect(letter.reference).toBeNull();
        expect(letter.body[0]).toContain('nächstmöglichen Termin');
        expect(letter.placeDate).toBe('12. Dezember 2026');
        expect(letter.closing).toBe('Freundliche Grüsse');
    });

    it('rédige en italien et en anglais', () => {
        expect(buildCancellationLetter({ ...base, lang: 'it' }).body[0]).toContain('31 marzo 2027');
        expect(buildCancellationLetter({ ...base, lang: 'en' }).body[0]).toContain('31 March 2027');
    });

    it('choisit la langue de l’interface, français par défaut', () => {
        expect(contractLetterLangOf('de-CH')).toBe('de');
        expect(contractLetterLangOf('es')).toBe('fr');
        expect(contractLetterLangOf(null)).toBe('fr');
    });

    it('propose l’expéditeur depuis le profil', () => {
        expect(senderBlockOf({ firstName: 'Camille', name: 'Rochat', street: 'Rue du Lac', streetNumber: '4' })).toBe(
            'Camille Rochat\nRue du Lac 4'
        );
        expect(senderBlockOf(null)).toBe('');
    });
});
