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
        expect(parseNaturalEntry(input, today)).toEqual({ repeat: null, lieu: null, ...expected });
    });

    it.each([
        ['Yoga tous les lundis 18h', { title: 'Yoga', date: '2026-07-20', time: '18:00', repeat: 'weekly', lieu: null }],
        ['Standup every weekday 9am', { title: 'Standup', date: null, time: '09:00', repeat: 'weekdays', lieu: null }],
        ['Loyer tous les mois le 1er', { title: 'Loyer le 1er', repeat: 'monthly', lieu: null }],
        ['Réunion demain 10h @ Salle 3', { title: 'Réunion', date: '2026-07-16', time: '10:00', repeat: null, lieu: 'Salle 3' }],
        ['Café au Café du Commerce vendredi', { title: 'Café', date: '2026-07-17', repeat: null, lieu: 'Café du Commerce' }],
        ['Meeting in Zürich jeden Montag', { title: 'Meeting', date: '2026-07-20', repeat: 'weekly', lieu: 'Zürich' }],
        ['Dîner chez Léa demain', { title: 'Dîner chez Léa', repeat: null, lieu: null }],
        ['Sortie au parc', { title: 'Sortie au parc', lieu: null }]
    ])('répétition et lieu : %s', (input, expected) => {
        expect(parseNaturalEntry(input, today)).toMatchObject(expected);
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
