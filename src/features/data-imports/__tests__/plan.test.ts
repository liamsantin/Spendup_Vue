import { describe, expect, it } from 'vitest';
import { knownData, line, messages, planOf, table } from '@/features/data-imports/__tests__/known-data';

describe('import de données : plan', () => {
    it('crée un compte prêt à l’emploi à partir d’un seul classeur', () => {
        const plan = planOf([
            table(
                'Transactions',
                'Date;Libellé;Montant;Compte;Catégorie;Tiers',
                '02.06.2026;Courses;-45,30;Épargne vacances;Alimentation;Migros'
            ),
            table('Comptes', 'Nom;Type;Banque;Solde initial', "Épargne vacances;Épargne;PostFinance;1'250.40"),
            table('Budgets', 'Nom;Limite;Catégorie', 'Repas;600;Alimentation')
        ]);

        expect(plan.lines.filter((item) => item.status !== 'new')).toEqual([]);
        // Chaque opération ne cite que des éléments créés avant elle ; à l'écran, les comptes viennent avant les tiers.
        expect(plan.operations.map((item) => item.type)).toEqual(['category', 'tier', 'account', 'budget']);
        expect(plan.lines.map((item) => item.type)).toEqual(['category', 'account', 'tier', 'budget', 'transaction']);
        const [category, , account, budget] = plan.operations;
        expect(category.payload).toMatchObject({ name: 'Alimentation', type: 'depense' });
        expect(account.payload).toMatchObject({
            name: 'Épargne vacances',
            type: 'epargne',
            initialBalance: 1250.4,
            currency: 'CHF',
            isPrimary: false
        });
        expect(budget.payload).toMatchObject({ limitAmount: 600, categoryPublicId: `ref:${category.ref}`, startDate: '2026-06-01' });
        expect(plan.transactions).toEqual([
            {
                accountPublicId: `ref:${account.ref}`,
                accountName: 'Épargne vacances',
                rows: [
                    {
                        date: '2026-06-02',
                        valueDate: '',
                        label: 'Courses',
                        amount: -45.3,
                        category: 'Alimentation',
                        tier: 'Migros',
                        paymentMethod: ''
                    }
                ]
            }
        ]);
        expect(line(plan, 'Alimentation')).toMatchObject({ source: null, citedBy: 2 });
    });

    it('lit une catégorie principale avant ses sous-catégories, dans les deux écritures', () => {
        const plan = planOf(
            table(
                'Catégories',
                'Nom;Catégorie parente;Type',
                'Train;Transports;Dépense',
                'Transports;;Dépense',
                'Loisirs > Cinéma;;',
                'logement;;'
            )
        );
        const [transports, train, leisure, cinema] = plan.operations;
        expect(plan.operations).toHaveLength(4);
        expect(train.payload).toMatchObject({ name: 'Train', parentPublicId: `ref:${transports.ref}` });
        expect(cinema.payload).toMatchObject({ name: 'Cinéma', parentPublicId: `ref:${leisure.ref}` });
        expect(line(plan, 'logement')).toMatchObject({ status: 'present', existing: true });
    });

    it('déduit le type d’une catégorie que le fichier ne donne pas', () => {
        const plan = planOf(
            table(
                'Transactions',
                'Date;Libellé;Montant;Catégorie',
                '01.06.2026;Achat;-10;Courses',
                '02.06.2026;Remboursement;5;Courses',
                '03.06.2026;Dividende;20;Placements > Dividendes',
                '04.06.2026;Prime;30;Bonus'
            ),
            { mapping: { defaults: { accountPublicId: 'acc-main' } } }
        );
        const types = plan.operations.map(({ payload }) => payload as { name: string; type: string }).map(({ name, type }) => [name, type]);
        expect(types).toEqual([
            ['Courses', 'mixte'],
            ['Placements', 'revenu'],
            ['Dividendes', 'revenu'],
            ['Bonus', 'revenu']
        ]);
    });

    it('laisse vide une catégorie qui n’accepte pas ce sens, et refuse le budget qui la suit', () => {
        const plan = planOf([
            table('Transactions', 'Date;Libellé;Montant;Compte;Catégorie', '01.06.2026;Retour;12;Compte privé;Loyer'),
            table('Budgets', 'Nom;Limite;Catégorie', 'Paie;100;Salaire')
        ]);
        expect(messages(line(plan, 'Retour'))).toEqual(['warning categoryPublicId categoryNotIncome']);
        expect(plan.transactions[0].rows[0].category).toBe('');
        expect(line(plan, 'Paie').status).toBe('error');
        expect(messages(line(plan, 'Paie'))).toEqual(['error categoryPublicId categoryNotExpense']);
    });

    it('un compte de plus de 2 000 transactions est servi en plusieurs relevés', () => {
        const rows = (count: number) => Array.from({ length: count }, (_, i) => `2026-01-05;Achat ${i};-1;Compte privé`);
        const plan = planOf([
            table('2024', 'Date;Libellé;Montant;Compte', ...rows(1500)),
            table('2025', 'Date;Libellé;Montant;Compte', ...rows(1500))
        ]);
        expect(plan.transactions.map((batch) => [batch.accountPublicId, batch.rows.length])).toEqual([
            [plan.transactions[0].accountPublicId, 2000],
            [plan.transactions[0].accountPublicId, 1000]
        ]);
    });

    describe('élément déjà présent', () => {
        const source = () => table('Catégories', 'Nom;Couleur;Icône', 'LOGEMENT;#aa0000;home', 'Loyer;#00bb00;');

        it('n’y touche pas sans qu’on le demande', () => {
            const plan = planOf(source());
            expect(plan.operations).toEqual([]);
            expect(plan.lines.map((item) => item.status)).toEqual(['present', 'present']);
        });

        it('complète ce qui est vide, sans renommer', () => {
            const plan = planOf(source(), { choices: { policy: 'fill' } });
            expect(line(plan, 'LOGEMENT').changes).toEqual([{ field: 'icone', before: '', after: 'home' }]);
            expect(plan.operations[0]).toMatchObject({
                publicId: 'cat-housing',
                payload: { name: 'Logement', color: '#336699', icone: 'home' },
                previous: { name: 'Logement', color: '#336699', icone: null }
            });
        });

        it('remplace, élément par élément si besoin', () => {
            const tables = source();
            const plan = planOf(tables, { choices: { policies: { [`${tables.id}:2`]: 'overwrite' } } });
            expect(plan.operations).toHaveLength(1);
            expect(line(plan, 'LOGEMENT').changes.map((change) => change.field)).toEqual(['color', 'icone']);
        });

        it('n’efface rien avec une cellule vide', () => {
            const plan = planOf(table('Catégories', 'Nom;Couleur', 'Logement;'), { choices: { policy: 'overwrite' } });
            expect(plan.operations).toEqual([]);
        });
    });

    it('ne crée qu’une fois un élément écrit deux fois', () => {
        const plan = planOf(table('Tags', 'Nom', 'Noël', 'noel'));
        expect(plan.operations).toHaveLength(1);
        expect(line(plan, 'noel').status).toBe('present');
        expect(line(plan, 'noel').issues[0].message.params).toEqual({ row: 2 });
    });

    it('ne recrée pas un élément que l’utilisateur a écarté', () => {
        const source = table('Transactions', 'Date;Libellé;Montant;Compte;Tiers', '01.06.2026;Pain;-3;Compte privé;Boulangerie');
        const id = planOf(source).lines.find((item) => item.type === 'tier')?.id as string;
        const plan = planOf(source, { choices: { excluded: new Set([id]) } });
        expect(plan.operations).toEqual([]);
        expect(line(plan, 'Boulangerie').status).toBe('excluded');
        expect(messages(line(plan, 'Pain'))).toEqual(['warning tierPublicId linkRefused']);
        expect(plan.transactions[0].rows).toHaveLength(1);
    });

    it('dit ce qui manque, puis accepte la ligne corrigée', () => {
        const source = table(
            'Charges récurrentes',
            'Nom;Montant;Compte;Fréquence;Début',
            'Loyer;-1650;Compte inconnu;chaque mois;1.1.2026',
            'Assurance;abc;Compte privé;de temps en temps;'
        );
        const plan = planOf(source);
        expect(messages(line(plan, 'Loyer'))).toEqual(['error accountPublicId linkMissing']);
        expect(messages(line(plan, 'Assurance'))).toEqual(['error plannedAmount amountInvalid', 'error expenseFrequency choiceUnknown']);

        const fixed = planOf(source, {
            choices: {
                edits: {
                    [`${source.id}:2`]: { accountPublicId: 'Compte privé' },
                    [`${source.id}:3`]: { plannedAmount: '80', expenseFrequency: 'Annuel' }
                }
            }
        });
        expect(fixed.operations.map((item) => item.payload)).toMatchObject([
            { name: 'Loyer', plannedAmount: 1650, frequency: 'mensuel', startDate: '2026-01-01', accountPublicId: 'acc-main' },
            { name: 'Assurance', plannedAmount: 80, frequency: 'annuel', startDate: '2026-06-15' }
        ]);
    });

    it('reconnaît un compte par son IBAN et refuse une banque inconnue', () => {
        const plan = planOf(
            table('Comptes', 'Nom;Type;IBAN;Banque', 'Mon compte;Courant;CH93 0076 2011 6238 5295 7;', 'Pro;Courant;;Banque de la Lune')
        );
        expect(line(plan, 'Mon compte')).toMatchObject({ status: 'present', existing: true });
        expect(messages(line(plan, 'Pro'))).toEqual(['error bank bankUnknown']);
    });

    it('un compte a pour banque un tiers du même fichier, créé avant lui', () => {
        const accounts = table('Comptes', 'Nom;Type;Banque', 'Privé;Courant;banque du bourg', 'Épargne;Épargne;PostFinance');
        const plan = planOf([accounts, table('Tiers', 'Nom;BIC', 'Banque du Bourg;BOURCH22XXX', 'PostFinance AG;')]);
        expect(plan.lines.map((item) => item.status)).toEqual(['new', 'new', 'new', 'new']);
        expect(plan.operations.map(({ type, ref, payload }) => ({ type, ref, payload }))).toMatchObject([
            { type: 'tier', ref: '1', payload: { name: 'Banque du Bourg', bank: { bic: 'BOURCH22XXX' }, roles: ['banque'] } },
            { type: 'tier', ref: '2', payload: { name: 'PostFinance AG', bank: null } },
            { type: 'account', payload: { name: 'Privé', institutionTierPublicId: 'ref:1' } },
            { type: 'account', payload: { name: 'Épargne', bankPublicId: 'bank-pf' } }
        ]);

        // Sans BIC ni numéro de clearing, rien ne dit que ce tiers est une banque.
        const unknown = planOf([accounts, table('Tiers', 'Nom', 'Banque du Bourg')]);
        expect(messages(line(unknown, 'Privé'))).toEqual(['error bank bankUnknown']);
    });

    it('sans banque écrite, celle de l’IBAN est envoyée ; une autre banque est signalée', () => {
        const banks = new Map(knownData().banks).set('00240', { kind: 'registry', bankPublicId: 'bank-ubs', name: 'UBS Switzerland AG' });
        const read = (bank: string) =>
            planOf(table('Comptes', 'Nom;Type;IBAN;Banque', `Privé;Courant;CH90 0024 0000 0000 1234 5;${bank}`), {
                known: knownData({ banks })
            });
        expect(read('').operations.map((item) => item.payload)).toMatchObject([{ name: 'Privé', bankPublicId: 'bank-ubs' }]);
        expect(messages(line(read('PostFinance'), 'Privé'))).toEqual(['error bank bankIbanMismatch']);
    });

    it('un compte dont l’IBAN est illisible sur cet appareil ne se modifie pas', () => {
        const [account] = knownData().account;
        const plan = planOf(table('Comptes', 'Nom;Couleur', 'Compte privé;#112233'), {
            known: knownData({ account: [{ ...account, iban: 'enc:v1:abc' }] }),
            choices: { policy: 'overwrite' }
        });
        expect(messages(line(plan, 'Compte privé'))).toEqual(['error iban ibanUnreadable']);
        expect(plan.operations).toEqual([]);
    });

    it('suit le nom du fichier pour un élément reconnu à son IBAN ou à son numéro', () => {
        const tables = [
            table('Comptes', 'Nom;Type;IBAN', 'Mon compte;Courant;CH93 0076 2011 6238 5295 7'),
            table('Moyens de paiement', 'Libellé;Compte;Type;4 derniers chiffres', 'Ma carte;Mon compte;Carte;4242'),
            table('Transactions', 'Date;Libellé;Montant;Compte;Moyen de paiement', '02.06.2026;Pain;-4,50;Mon compte;Ma carte')
        ];
        const plan = planOf(tables);
        expect(line(plan, 'Mon compte')).toMatchObject({ status: 'present', knownAs: 'Compte privé' });
        expect(line(plan, 'Ma carte')).toMatchObject({ status: 'present', knownAs: 'Visa' });
        expect(plan.operations).toEqual([]);
        expect(plan.transactions).toMatchObject([{ accountPublicId: 'acc-main', rows: [{ label: 'Pain', paymentMethod: 'Visa' }] }]);

        // Un autre compte porte déjà ce nom : rien n'est deviné.
        const known = knownData();
        known.account.push({ ...known.account[0], publicId: 'acc-other', name: 'Mon compte', iban: null });
        expect(messages(line(planOf(tables, { known }), 'Pain'))).toContain('error accountPublicId linkAmbiguous');
    });

    it('rattache un moyen de paiement à son compte', () => {
        const plan = planOf(
            table(
                'Moyens de paiement',
                'Libellé;Compte;Type;4 derniers chiffres;Expiration',
                'Visa;Compte privé;Carte;4242;',
                'TWINT;compte prive;twint;7;08/28'
            )
        );
        expect(line(plan, 'Visa').status).toBe('present');
        expect(plan.operations.map((item) => item.payload)).toMatchObject([
            { label: 'TWINT', accountPublicId: 'acc-main', type: 'twint', expirationDate: '2028-08-31' }
        ]);
    });

    it('refuse une transaction future, nulle, ou dans une autre devise que son compte', () => {
        const plan = planOf(
            table(
                'Transactions',
                'Date;Libellé;Débit;Crédit;Compte;Devise',
                '16.06.2026;Demain;5;;Compte privé;',
                '01.06.2026;Rien;0;0;Compte privé;',
                '01.06.2026;Euros;5;;Compte privé;EUR',
                '01.06.2026;Paie;;2500;Compte privé;CHF'
            )
        );
        expect(messages(line(plan, 'Demain'))).toEqual(['error date dateFuture']);
        expect(messages(line(plan, 'Rien'))).toEqual(['error debit amountZero']);
        expect(messages(line(plan, 'Euros'))).toEqual(['error currency currencyMismatch']);
        expect(plan.transactions[0].rows).toMatchObject([{ label: 'Paie', amount: 2500 }]);
    });

    it('ne modifie pas les données reçues', () => {
        const known = knownData();
        const before = structuredClone(known);
        planOf(
            [
                table('Catégories', 'Nom;Catégorie parente;Couleur', 'Charges;Logement;#123456', 'Logement;;#654321'),
                table('Transactions', 'Date;Libellé;Montant;Compte;Catégorie', '01.06.2026;x;1;Compte privé;Nouveau')
            ],
            { known, choices: { policy: 'overwrite' } }
        );
        expect(known).toEqual(before);
    });

    it('reste rapide avec un fichier au plafond', () => {
        const rows = Array.from({ length: 2000 }, (_, index) => `Contact ${index};contact${index}@exemple.ch`);
        const started = performance.now();
        const plan = planOf(table('Tiers', 'Nom;E-mail', ...rows));
        expect(plan.operations).toHaveLength(2000);
        expect(performance.now() - started).toBeLessThan(8000);
    });
});
