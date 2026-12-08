import { describe, expect, it } from 'vitest';
import { looksLikeSecret, secretHintsOf } from '@/features/legacy/secret-check';

const SEED_12 = 'abandon ability able about above absent absorb abstract absurd abuse access accident';
const SEED_24 = `${SEED_12} account accuse achieve acid acoustic acquire across act action actor actress actual`;

describe('looksLikeSecret — mot de passe et code PIN suivis d’une valeur', () => {
    it.each([
        ['fr', 'Mot de passe : Soleil2024!'],
        ['fr', 'mdp du wifi = maison-77'],
        ['fr', 'Code PIN de la carte : 4821'],
        ['fr', 'code d’accès du portail 7731AB'],
        ['en', 'Password: hunter2'],
        ['en', 'my email password is Tr0ub4dor'],
        ['en', 'PIN 0457'],
        ['de', 'Passwort: Sommer2024!'],
        ['de', 'Das Kennwort lautet Berg_Haus9'],
        ['de', 'Geheimzahl 1234'],
        ['it', 'password: Ciao2024'],
        ['it', 'codice PIN 9876'],
        ['it', 'parola d’ordine del conto: Roma!2023']
    ])('%s : « %s »', (_lang, text) => {
        expect(looksLikeSecret(text)).toContain('password');
    });

    it.each([
        ['fr', 'Le mot de passe est dans le gestionnaire, accès d’urgence pour Marc.'],
        ['fr', 'Le code PIN de la carte est rangé dans le tiroir.'],
        ['fr', 'Mot de passe : voir 1Password, accès d’urgence configuré.'],
        ['fr', 'Mot de passe changé en 2024.'],
        ['en', 'The password is in my password manager.'],
        ['de', 'Das Passwort ist im Tresor im Keller.'],
        ['it', 'La password è nel cassetto della scrivania.'],
        ['fr', 'Testament olographe, classeur bleu du bureau.']
    ])('%s : « %s » ne déclenche rien', (_lang, text) => {
        expect(looksLikeSecret(text)).toEqual([]);
    });
});

describe('looksLikeSecret — phrase de récupération', () => {
    it('repère 12 et 24 mots minuscules, numérotés ou sur plusieurs lignes', () => {
        expect(looksLikeSecret(SEED_12)).toEqual(['recoveryPhrase']);
        expect(looksLikeSecret(SEED_24)).toEqual(['recoveryPhrase']);
        const numbered = SEED_12.split(' ')
            .map((word, i) => `${i + 1}. ${word}`)
            .join('\n');
        expect(looksLikeSecret(numbered)).toEqual(['recoveryPhrase']);
    });

    it('ignore 11 mots, une phrase ordinaire et un texte accentué', () => {
        expect(looksLikeSecret(SEED_12.split(' ').slice(0, 11).join(' '))).toEqual([]);
        expect(looksLikeSecret('Appeler Marc en premier, il a la clé du coffre et connaît le notaire de la famille.')).toEqual([]);
        expect(looksLikeSecret('les clés sont chez marie qui habite près de la gare avec son frère et leurs deux enfants')).toEqual([]);
    });
});

describe('looksLikeSecret — IBAN et jeton', () => {
    it('repère un IBAN valide, avec ou sans espaces, mais pas un numéro dont la clé est fausse', () => {
        expect(looksLikeSecret('Compte : CH93 0076 2011 6238 5295 7 chez PostFinance')).toEqual(['iban']);
        expect(looksLikeSecret('CH9300762011623852957')).toEqual(['iban']);
        expect(looksLikeSecret('DE89 3704 0044 0532 0130 00')).toEqual(['iban']);
        expect(looksLikeSecret('CH93 0076 2011 6238 5295 8')).toEqual([]);
    });

    it('repère une clé d’API et une clé hexadécimale, pas une URL ni une référence de police', () => {
        expect(looksLikeSecret('clé : sk_live_51HxQe2KdT9vYp8LmZr3Wq7')).toEqual(['token']);
        expect(looksLikeSecret('9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08')).toEqual(['token']);
        expect(looksLikeSecret('https://www.example.ch/documents/ConditionsGenerales2024.pdf')).toEqual([]);
        expect(looksLikeSecret('Police POL-2024-000123456789')).toEqual([]);
    });

    it('cumule les indices dans un ordre stable, sans doublon', () => {
        expect(looksLikeSecret(`PIN 4821 et ${SEED_12} et CH9300762011623852957`)).toEqual(['password', 'recoveryPhrase', 'iban']);
        expect(secretHintsOf(['PIN 4821', null, 'Passwort: Sommer2024!', 'CH9300762011623852957'])).toEqual(['password', 'iban']);
        expect(looksLikeSecret('')).toEqual([]);
        expect(looksLikeSecret(null)).toEqual([]);
    });
});
