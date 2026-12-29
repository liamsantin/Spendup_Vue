import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';

vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers);

import { useAuthStore } from '@/features/auth';
import { banksApi } from '@/features/banks/api';
import { dataImportsApi } from '@/features/data-imports/api';
import { useDataImportDraftStore } from '@/features/data-imports/stores/data-import-draft-store';
import { useDataImportsStore } from '@/features/data-imports/stores/data-imports-store';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import { markDemoSession } from '@/features/demo/session';
import { AppError } from '@/utils/errors/app-error';

const csv = (name: string, ...lines: string[]) => new File([lines.join('\n')], name, { type: 'text/csv' });

const EXPENSES = csv(
    'charges.csv',
    'Nom;Montant;Compte;Catégorie;Tiers;Début',
    'Abonnement fitness;59.90;Compte courant;Loisirs > Sport;Club Gym;2026-01-01',
    'Assurance vélo;12;Compte courant;Assurance vélo;Velosuisse;2026-01-01'
);

beforeAll(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
});

beforeEach(() => {
    createTestPinia();
    resetDemoDb();
    markDemoSession();
    useAuthStore().enterDemo();
});

const accountName = () => demoDb().accounts.find((item) => item.type === 'courant' && item.isActive && !item.isFamily)!.name;
const counts = () => {
    const db = demoDb();
    return {
        categories: db.categories.flatMap((root) => [root, ...root.children]).length,
        tiers: db.tiers.length,
        tags: db.tags.length,
        expenses: db.recurringExpenses.length,
        transactions: db.transactions.length
    };
};

/** Un fichier de charges qui cite un compte de la démo. */
async function openExpenses() {
    const draft = useDataImportDraftStore();
    const text = (await EXPENSES.text()).replaceAll('Compte courant', accountName());
    await draft.addFiles([csv('charges.csv', text)]);
    return draft;
}

describe('assistant', () => {
    it('lit, relit, enregistre, puis tout s’annule', async () => {
        const before = counts();
        const draft = await openExpenses();
        expect(draft.tables[0].mapping.type).toBe('recurringExpense');
        expect(draft.columnsReady).toBe(true);
        await draft.openReview();
        expect(draft.plan!.lines.filter((line) => line.status === 'error').map((line) => line.issues)).toEqual([]);

        await draft.submit();
        expect(draft.step).toBe('result');
        const result = draft.result!.dataImport;
        expect(result.fileName).toBe('charges.csv');
        expect(result.elements).toContainEqual({ type: 'recurringExpense', created: 2, updated: 0 });
        expect(counts().expenses).toBe(before.expenses + 2);
        const [fitness] = demoDb().recurringExpenses.filter((item) => item.name === 'Abonnement fitness');
        expect(demoDb().tiers.find((item) => item.publicId === fitness.tierPublicId)?.name).toBe('Club Gym');

        const history = useDataImportsStore();
        await history.load();
        expect(history.items.map((item) => item.publicId)).toEqual([result.publicId]);
        const reverted = await history.revert(result.publicId);
        expect(reverted.kept).toEqual([]);
        expect(counts()).toEqual(before);
        expect(history.items[0]).toMatchObject({ status: 'annule', revertableUntil: null });

        await history.remove(result.publicId);
        expect(history.items).toEqual([]);
        expect(history.totalCount).toBe(0);
    });

    it('garde ce qui a servi ou changé depuis', async () => {
        const draft = await openExpenses();
        await draft.openReview();
        await draft.submit();
        const db = demoDb();
        const gym = db.tiers.find((item) => item.name === 'Club Gym')!;
        db.transactions[0].tierPublicId = gym.publicId;
        const insurance = db.recurringExpenses.find((item) => item.name === 'Assurance vélo')!;
        insurance.updatedAt = '2099-01-01T00:00:00Z';

        const { kept, removed } = await useDataImportsStore().revert(draft.result!.dataImport.publicId);
        expect(kept.map(({ name, reason }) => `${name} ${reason}`)).toEqual(
            expect.arrayContaining(['Assurance vélo modified', 'Club Gym used', 'Velosuisse used'])
        );
        expect(removed.some((item) => item.type === 'recurringExpense')).toBe(true);
        expect(demoDb().tiers.some((item) => item.publicId === gym.publicId)).toBe(true);
    });

    it('une opération refusée n’enregistre rien', async () => {
        const before = counts();
        const draft = await openExpenses();
        await draft.openReview();
        // Un tag du même nom est créé ailleurs entre la revue et l'envoi.
        await draft.addFiles([csv('tags.csv', 'Tag', 'Sport')]);
        draft.setType(draft.tables[1].table.id, 'tag');
        handleDemoRequest('POST', '/api/tags', { name: 'Sport' });
        await expect(draft.submit()).rejects.toMatchObject({
            message: 'Un tag porte déjà ce nom.',
            details: { operation: expect.any(Number) }
        });
        expect(draft.step).toBe('review');
        expect(counts()).toEqual({ ...before, tags: before.tags + 1 });
        // La revue est à jour : le tag y est « déjà présent », un second essai passe.
        expect(draft.plan!.lines.find((line) => line.type === 'tag')?.status).toBe('present');
        await draft.submit();
        expect(draft.step).toBe('result');
    });

    it('une réponse perdue en route : le second essai ne crée rien en double', async () => {
        const draft = await openExpenses();
        await draft.openReview();
        const create = vi.spyOn(dataImportsApi, 'create').mockImplementationOnce(async (body) => {
            await handleDemoRequest('POST', '/api/data-imports', body);
            throw new AppError('Network error', 0);
        });
        await expect(draft.submit()).rejects.toMatchObject({ status: 0 });
        const once = counts();
        expect(draft.plan!.operations).toEqual([]);
        expect(draft.plan!.lines.map((line) => line.status)).toEqual(['present', 'present']);
        await draft.submit();
        expect(counts()).toEqual(once);
        create.mockRestore();
    });

    it('transactions : un relevé par compte, annulé avec l’import', async () => {
        const before = counts();
        const draft = useDataImportDraftStore();
        await draft.addFiles([
            csv(
                'historique.csv',
                'Date;Libellé;Montant;Compte;Catégorie',
                `2026-02-03;Boulangerie du coin;-14.50;${accountName()};Pain`,
                `2026-02-04;Vente vélo;120;${accountName()};Ventes`
            )
        ]);
        await draft.openReview();
        await draft.submit();
        expect(draft.result!.statements.map((item) => item.outcome)).toEqual([
            expect.objectContaining({ state: 'done', created: 2, duplicates: 0, toReview: 0, message: null })
        ]);
        expect(counts().transactions).toBe(before.transactions + 2);
        const bread = demoDb().transactions.find((tx) => tx.label === 'Boulangerie du coin')!;
        expect(demoDb().categories.find((item) => item.publicId === bread.categoryPublicId)?.name).toBe('Pain');

        const history = useDataImportsStore();
        await history.load();
        expect(history.items[0].statements).toEqual([expect.objectContaining({ status: 'valide', transactions: 2 })]);
        const { kept } = await history.revert(history.items[0].publicId);
        expect(kept).toEqual([]);
        expect(counts()).toEqual(before);
    });

    it('une seconde fois, les mêmes transactions attendent une décision', async () => {
        const file = () => csv('historique.csv', 'Date;Libellé;Montant;Compte', `2026-02-03;Boulangerie du coin;-14.50;${accountName()}`);
        const draft = useDataImportDraftStore();
        for (const known of [0, 1]) {
            draft.reset();
            await draft.addFiles([file()]);
            await draft.openReview();
            await draft.submit();
            expect(draft.result!.statements[0].outcome).toMatchObject({
                state: known ? 'review' : 'done',
                created: 1 - known,
                toReview: known
            });
        }
    });
});

describe('fichiers et colonnes', () => {
    it('un fichier illisible est signalé, les autres sont lus ; rouvrir le même fichier le remplace', async () => {
        const draft = useDataImportDraftStore();
        await draft.addFiles([new File([''], 'vide.csv'), csv('tags.csv', 'Tag;Couleur', 'Sport;#112233')]);
        expect(draft.failures.map(({ fileName, error }) => `${fileName} ${error.code}`)).toEqual(['vide.csv empty']);
        expect(draft.tables).toHaveLength(1);
        await draft.addFiles([csv('tags.csv', 'Tag', 'Sport', 'Vacances')]);
        expect(draft.tables).toHaveLength(1);
        expect(draft.plan!.lines).toHaveLength(2);
    });

    it('un modèle enregistré relit le prochain fichier qui a les mêmes colonnes', async () => {
        const draft = useDataImportDraftStore();
        const file = () => csv('banque.csv', 'Intitulé du poste;Teinte', 'Sport;#112233');
        await draft.addFiles([file()]);
        const { id } = draft.tables[0].table;
        draft.setType(id, 'tag');
        draft.setColumn(id, 'name', 0);
        draft.setColumn(id, 'color', 1);
        await draft.saveTemplate(id, 'Mon export');
        expect(draft.tables[0].template?.name).toBe('Mon export');

        draft.reset();
        await draft.addFiles([file()]);
        expect(draft.tables[0]).toMatchObject({
            template: { name: 'Mon export' },
            mapping: { type: 'tag', columns: { name: 0, color: 1 } }
        });

        const history = useDataImportsStore();
        await history.loadTemplates();
        await history.updateTemplate(history.templates[0], { isActive: false });
        draft.reset();
        await draft.addFiles([file()]);
        expect(draft.tables[0].template).toBeNull();
        await history.removeTemplate(history.templates[0].publicId);
        expect(history.templates).toEqual([]);
    });

    it('une colonne ne sert qu’à un champ, et une valeur inconnue se corrige', async () => {
        const draft = useDataImportDraftStore();
        await draft.addFiles([csv('categories.csv', 'Nom;Type;Autre', 'Jeux;Sorties;Fun', 'Bourse;Rentrées;Oui')]);
        const { id } = draft.tables[0].table;
        draft.setType(id, 'category');
        expect(draft.plan!.lines.map((line) => line.status)).toEqual(['error', 'error']);
        draft.setValue(id, 'type', 'Sorties', 'depense');
        draft.setValue(id, 'type', 'Rentrées', 'revenu');
        expect(draft.plan!.lines.map((line) => line.status)).toEqual(['new', 'new']);
        draft.setColumn(id, 'name', 2);
        expect(draft.plan!.lines.map((line) => line.title)).toEqual(['Fun', 'Oui']);
        draft.setColumn(id, 'color', 2);
        expect(draft.tables[0].mapping.columns).not.toHaveProperty('name');
        expect(draft.columnsReady).toBe(false);
    });

    it('banque du référentiel : cherchée une fois, puis reconnue', async () => {
        const draft = useDataImportDraftStore();
        await draft.addFiles([
            csv('comptes.csv', 'Nom;Type;Banque', 'Fonds vacances;Épargne;PostFinance', 'Réserve;Épargne;Banque Imaginaire')
        ]);
        await draft.openReview();
        const [known, unknown] = draft.plan!.lines;
        expect(known).toMatchObject({ status: 'new', issues: [] });
        expect(unknown.issues.map((item) => item.message.key)).toEqual(['dataImport.issues.bankUnknown']);
        await draft.correct(unknown.id, { bank: 'PostFinance' });
        expect(draft.plan!.lines[1].status).toBe('new');
    });

    it('banque d’un IBAN : retrouvée par son numéro de clearing, l’IBAN ne part pas', async () => {
        const draft = useDataImportDraftStore();
        const list = vi.spyOn(banksApi, 'list');
        const resolve = vi.spyOn(banksApi, 'resolve');
        await draft.addFiles([csv('comptes.csv', 'Nom;Type;IBAN', 'Compte commun;Courant;CH90 0024 0000 0000 1234 5')]);
        await draft.openReview();
        expect(draft.plan!.operations.map((item) => item.payload)).toMatchObject([{ institutionTierPublicId: 'TIERUBS' }]);
        expect(list.mock.calls.map(([query]) => query?.q)).toEqual(['00240']);
        expect(resolve).not.toHaveBeenCalled();
    });

    it('une déconnexion efface tout', async () => {
        const draft = await openExpenses();
        await useAuthStore().logout?.();
        useAuthStore().$patch({ user: null });
        await Promise.resolve();
        expect(draft.hasDraft).toBe(false);
        expect(draft.known).toBeNull();
    });
});
