import { describe, expect, it } from 'vitest';
import { defaultEndTime, parseNaturalEntry } from '@/features/calendar/natural-entry';

// 2026-07-15 est un mercredi
const today = '2026-07-15';

describe('saisie en langage naturel (phase 7)', () => {
    it.each([
        ['Dîner chez Léa demain 19h30', { title: 'Dîner chez Léa', date: '2026-07-16', time: '19:30', endTime: null }],
        ['Sport lundi prochain de 18h à 19h', { title: 'Sport', date: '2026-07-20', time: '18:00', endTime: '19:00' }],
        ['Dentist friday 9am-10:30am', { title: 'Dentist', date: '2026-07-17', time: '09:00', endTime: '10:30' }],
        ['Vacances 12.08', { title: 'Vacances', date: '2026-08-12', time: null, endTime: null }],
        ['Anniversaire le 3 mars', { title: 'Anniversaire', date: '2027-03-03', time: null, endTime: null }],
        ['Arzt übermorgen um 14 Uhr', { title: 'Arzt', date: '2026-07-17', time: '14:00', endTime: null }],
        ['Cena domani alle 20:00', { title: 'Cena', date: '2026-07-16', time: '20:00', endTime: null }],
        ['Réunion mercredi à 10h', { title: 'Réunion', date: '2026-07-22', time: '10:00', endTime: null }],
        ['Lunch August 20 at 12pm', { title: 'Lunch', date: '2026-08-20', time: '12:00', endTime: null }],
        ['Appeler la banque', { title: 'Appeler la banque', date: null, time: null, endTime: null }]
    ])('%s', (input, expected) => {
        expect(parseNaturalEntry(input, today)).toEqual(expected);
    });

    it('rejette une date ou une heure impossible', () => {
        expect(parseNaturalEntry('Fête 31.02', today).date).toBeNull();
        expect(parseNaturalEntry('Train 25h', today).time).toBeNull();
    });

    it('fin par défaut une heure après, bornée à la journée', () => {
        expect(defaultEndTime('19:30')).toBe('20:30');
        expect(defaultEndTime('23:30')).toBe('23:59');
    });
});
