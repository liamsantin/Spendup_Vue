import { describe, expect, it } from 'vitest';
import { table } from '@/features/data-imports/__tests__/known-data';
import { DEFINITIONS, fieldsOf, TYPE_NAMES } from '@/features/data-imports/definitions';
import { matchKey } from '@/features/data-imports/definitions/world';
import {
    applyStoredMapping,
    columnsOf,
    detectMapping,
    mappingFor,
    missingFields,
    parseStoredMapping,
    toStoredMapping,
    unknownValues
} from '@/features/data-imports/mapping';
import { DATA_TYPES } from '@/features/data-imports/types';

describe('import de données : reconnaissance des colonnes', () => {
    it.each(['fr', 'en', 'de', 'it'].flatMap((locale, index) => DATA_TYPES.map((type) => [type, locale, index] as const)))(
        'reconnaît les colonnes de %s en %s, quel que soit leur ordre',
        (type, _locale, index) => {
            const fields = [...fieldsOf(type)].reverse();
            const source = table(TYPE_NAMES[type].labels[index], fields.map((field) => field.labels[index]).join(';'), 'x;y');
            const mapping = detectMapping(source);
            expect(mapping.type).toBe(type);
            expect(mapping.columns).toEqual(Object.fromEntries(fields.map((field, at) => [field.key, at])));
        }
    );

    it('cherche l’en-tête sous un titre et des lignes vides', () => {
        const source = table('export', 'Mes comptes au 01.06.2026', '', 'Nom du compte;Type de compte;Solde (CHF)', 'Épargne;Épargne;12');
        const mapping = detectMapping(source);
        expect(mapping).toMatchObject({ type: 'account', columns: { name: 0, type: 1, initialBalance: 2 } });
        expect(source.rows[mapping.headerRow as number].cells[0]).toBe('Nom du compte');
    });

    it('reconnaît un export de transactions d’une autre application', () => {
        const mapping = detectMapping(
            table('Register', 'Account,Date,Payee,Category Group/Category,Memo,Outflow,Inflow', 'Checking,2026-01-02,Coop,Food,,12.50,0.00')
        );
        expect(mapping.type).toBe('transaction');
        expect(mapping.columns).toMatchObject({ accountPublicId: 0, date: 1, tierPublicId: 2, categoryPublicId: 3, debit: 5, credit: 6 });
        expect(missingFields(mapping)).toEqual([]);
    });

    it('laisse de côté une feuille dont rien n’est reconnu', () => {
        expect(detectMapping(table('Divers', 'a;b;c', '1;2;3')).type).toBeNull();
    });

    it('dit quels champs obligatoires n’ont ni colonne ni valeur par défaut', () => {
        const mapping = mappingFor(table('comptes', 'Nom;Solde', 'Épargne;12'), 'account');
        expect(missingFields(mapping).map((field) => field.key)).toEqual(['type']);
        expect(missingFields({ ...mapping, defaults: { type: 'epargne' } })).toEqual([]);
    });

    it('décrit les colonnes avec leurs premières valeurs, avec ou sans en-tête', () => {
        const source = table('tags', 'Nom;Couleur', 'Vacances;#112233', 'Vacances;', 'Noël;#445566');
        expect(columnsOf(source, detectMapping(source))).toEqual([
            { index: 0, header: 'Nom', samples: ['Vacances', 'Noël'] },
            { index: 1, header: 'Couleur', samples: ['#112233', '#445566'] }
        ]);
        expect(columnsOf(source, mappingFor(source, 'tag', null))[0]).toEqual({
            index: 0,
            header: null,
            samples: ['Nom', 'Vacances', 'Noël']
        });
    });

    it('relève les valeurs qu’une liste fermée ne reconnaît pas', () => {
        const source = table('Tiers', 'Nom;Nature;Rôles', 'A;Boutique;Banque, Copain', 'B;boutique;Copain', 'C;Entreprise;');
        expect(unknownValues(source, detectMapping(source))).toEqual([
            { field: 'nature', text: 'Boutique', count: 2 },
            { field: 'roles', text: 'Copain', count: 2 }
        ]);
    });

    it('garde deux libellés de colonnes distincts dans chaque langue', () => {
        for (const type of DATA_TYPES) {
            for (let index = 0; index < 4; index++) {
                const headers = fieldsOf(type).map((field) => matchKey(field.labels[index]));
                expect(new Set(headers).size, `${type} ${index}`).toBe(headers.length);
            }
        }
        for (const definition of Object.values(DEFINITIONS)) {
            const keys = definition.fields.map((field) => field.key);
            expect(new Set(keys).size).toBe(keys.length);
        }
    });
});

describe('import de données : modèles', () => {
    const source = table('banque', 'Compte;Sorte;Avoir', 'Principal;Privé;12');
    const mapping = {
        ...mappingFor(source, 'account', 0),
        columns: { name: 0, type: 1, initialBalance: 2 },
        values: { type: { prive: 'courant' } }
    };
    const stored = toStoredMapping(source, { ...mapping, type: 'account' });

    it('retrouve les colonnes d’un autre fichier par leur en-tête', () => {
        const next = table('banque-juin', 'Relevé', 'Avoir;Compte;Remarque;Sorte', '15;Principal;;Privé');
        expect(applyStoredMapping(next, stored)).toMatchObject({
            type: 'account',
            headerRow: 1,
            columns: { name: 1, type: 3, initialBalance: 0 },
            values: { type: { prive: 'courant' } }
        });
    });

    it('ne s’applique pas à un fichier qui n’a pas ses colonnes', () => {
        expect(applyStoredMapping(table('x', 'Compte;Avoir', 'a;1'), stored)).toBeNull();
    });

    it('se relit après un passage par l’API, et refuse ce qui n’est pas une correspondance', () => {
        expect(parseStoredMapping(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
        expect(parseStoredMapping({ type: 'account' })).toBeNull();
        expect(parseStoredMapping({ type: 'inconnu', columns: {} })).toBeNull();
        expect(parseStoredMapping({ type: 'account', columns: { name: { index: 0 }, intrus: { index: 1 }, type: 'x' } })?.columns).toEqual({
            name: { header: null, index: 0 }
        });
    });

    it.each([
        ['Date;Libellé;Montant', '03.02.2026;Boulangerie;-14.50', 'transaction', ['date', 'label', 'amount']],
        [
            'Date;Libellé;Montant;Compte',
            '03.02.2026;Boulangerie;-14.50;Privé',
            'transaction',
            ['date', 'label', 'amount', 'accountPublicId']
        ],
        ['Date;Description;Amount', '2026-02-03;Bakery;-14.50', 'transaction', ['date', 'label', 'amount']],
        [
            'Datum;Buchungstext;Betrag;Konto',
            '03.02.2026;Bäckerei;-14.50;Privat',
            'transaction',
            ['date', 'label', 'amount', 'accountPublicId']
        ],
        ['Data;Descrizione;Importo', '03.02.2026;Panetteria;-14.50', 'transaction', ['date', 'label', 'amount']],
        [
            'Date;Payee;Category;Memo;Outflow;Inflow',
            '03/02/2026;Bakery;Food;Bread;14.50;',
            'transaction',
            ['date', 'tierPublicId', 'categoryPublicId', 'label', 'debit', 'credit']
        ],
        ['Date;Libellé;Débit en CHF;Crédit en CHF', '03.02.2026;Boulangerie;14.50;', 'transaction', ['date', 'label', 'debit', 'credit']],
        ['Nom;Montant;Compte', 'Loyer;1650;Privé', 'recurringExpense', ['name', 'plannedAmount', 'accountPublicId']],
        ['Nom;Prix;Fréquence', 'Netflix;19.90;Mensuel', 'recurringExpense', ['name', 'plannedAmount', 'expenseFrequency']],
        ['Catégorie;Montant', 'Courses;600', 'budget', ['categoryPublicId', 'limitAmount']],
        ['Catégorie;Budget', 'Courses;600', 'budget', ['categoryPublicId', 'limitAmount']],
        ['Budget;Montant;Période', 'Courses;600;Mensuel', 'budget', ['limitAmount', 'name', 'periode']],
        ['Nom;Objectif;Date cible', 'Vacances;3000;30.06.2027', 'goal', ['name', 'targetAmount', 'targetDate']],
        ['Nom;Type', 'Loisirs;Dépense', 'category', ['name', 'type']],
        ['Nom;Type', 'Privé;Épargne', 'account', ['name', 'type']],
        ['Nom;Type;Solde', 'Privé;Courant;1200', 'account', ['name', 'type', 'initialBalance']],
        ['Nom;Couleur', 'Vacances;#112233', 'tag', ['name', 'color']],
        ['Nom;IBAN;Banque', 'Régie;CH93 0076 2011 6238 5295 7;UBS', 'account', ['name', 'iban', 'bank']],
        ['Nom;E-mail;Téléphone', 'Régie;a@b.ch;021 000 00 00', 'tier', ['name', 'email', 'phone']],
        ['Carte;Compte;Fin de validité', 'Visa;Privé;08/28', 'paymentMethod', ['label', 'accountPublicId', 'expirationDate']]
    ])('« %s » → %s', (header, row, type, fields) => {
        const mapping = detectMapping(table('Feuille1', header, row));
        expect({ type: mapping.type, fields: Object.keys(mapping.columns).sort() }).toEqual({ type, fields: [...fields].sort() });
    });

    it('une feuille sans rapport reste de côté', () => {
        expect(detectMapping(table('Feuille1', 'Nom;Ville;Âge;Loisir', 'Anna;Lausanne;34;Vélo')).type).toBeNull();
        expect(detectMapping(table('Feuille1', 'Notes', 'Penser à la facture')).type).toBeNull();
    });
});
