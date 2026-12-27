import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { i18n } from '@/plugins/i18n';
import { axeViolations } from '@/test/axe';
import { flatDialogs } from '@/test/flat-dialogs';
import { createTestPinia } from '@/test/pinia';

/** Import de données à l'écran, du fichier au résultat : la démo répond à la place de l'API. */
vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers);
vi.mock('@/utils/helpers/save-blob', () => ({ saveBlob: vi.fn() }));

import DataImportsDirectory from '@/features/data-imports/components/DataImportsDirectory.vue';
import DataTemplatesSection from '@/features/data-imports/components/DataTemplatesSection.vue';
import { importsApi } from '@/features/imports/api';
import { useDataImportDraftStore } from '@/features/data-imports/stores/data-import-draft-store';
import { demoSnapshot } from '@/features/demo/undo';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { clearDemoSession, markDemoSession } from '@/features/demo/session';
import { saveBlob } from '@/utils/helpers/save-blob';
import AppDataImportPage from '@/views/app/finances/imports/AppDataImportPage.vue';

const opened: VueWrapper[] = [];

async function render(component: Parameters<typeof mount>[0]) {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { template: '<div />' } }] });
    await router.push('/');
    const wrapper = mount(component, { attachTo: document.body, global: { plugins: [i18n, router], stubs: flatDialogs } }) as VueWrapper;
    opened.push(wrapper);
    await flushPromises();
    const named = (label: string) =>
        [...document.querySelectorAll<HTMLElement>('button, a')].filter((item) =>
            [item.textContent?.replace(/\s+/g, ' ').trim(), item.getAttribute('aria-label')].includes(label)
        );
    return {
        wrapper,
        router,
        named,
        text: () => (document.body.textContent ?? '').replace(/\s+/g, ' '),
        click: async (label: string) => {
            const target = named(label).at(-1);
            if (!target) throw new Error(`« ${label} » absent`);
            target.click();
            await flushPromises();
        },
        select: async (label: string, value: string) => {
            const field = wrapper.findAllComponents({ name: 'AppSelect' }).find((item) => item.props('label') === label);
            if (!field) throw new Error(`Liste « ${label} » absente`);
            field.vm.$emit('update:modelValue', value);
            await flushPromises();
        }
    };
}

async function openWith(name: string, content: string) {
    const screen = await render(AppDataImportPage);
    await useDataImportDraftStore().addFiles([new File([content], name)]);
    await flushPromises();
    return screen;
}

describe('import de données à l’écran', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date(2026, 10, 14, 12), toFake: ['Date'] });
        vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
        vi.stubGlobal(
            'ResizeObserver',
            class {
                observe() {}
                unobserve() {}
                disconnect() {}
            }
        );
        markDemoSession();
        createTestPinia();
        resetDemoDb();
    });
    afterEach(() => {
        opened.splice(0).forEach((wrapper) => wrapper.unmount());
        clearDemoSession();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('fichier d’exemple : revue, correction, import, puis tout annuler', async () => {
        const before = demoSnapshot();
        const { wrapper, click, text } = await render(AppDataImportPage);
        await click('Utiliser le fichier d’exemple');
        await vi.waitFor(() => expect(text()).toContain('mon-budget.xlsx'));
        expect(text()).toContain('4 feuilles · 13 lignes');
        expect(await axeViolations(wrapper.element)).toEqual([]);

        await click('Continuer');
        await vi.waitFor(() => expect(useDataImportDraftStore().step).toBe('review'));
        expect(text()).toContain('« environ 40 » n’est pas un montant.');
        expect(text()).toContain('1 ligne à corriger ne sera pas importée.');
        expect(await axeViolations(wrapper.element)).toEqual([]);

        await click('Actions pour Anniversaire de Léa');
        await click('Corriger la ligne');
        const amount = wrapper
            .findAll('[data-test="dialog"] input')
            .find((input) => (input.element as HTMLInputElement).value === 'environ 40');
        await amount!.setValue('-40');
        await click('Appliquer');
        expect(text()).not.toContain('à corriger');
        expect(useDataImportDraftStore().plan!.lines.filter((line) => line.status === 'error')).toEqual([]);

        await click('Actions pour Vente d’un vélo');
        await click('Ne pas importer');
        const { operations, transactions } = useDataImportDraftStore().plan!;
        const rows = transactions.reduce((sum, batch) => sum + batch.rows.length, 0);
        expect(rows).toBe(5);

        await click(`Importer ${operations.length + rows} éléments`);
        await vi.waitFor(() => expect(text()).toContain('Import enregistré'));
        await vi.waitFor(() => expect(text()).not.toContain('Enregistrement…'));
        expect(demoDb().accounts.map((account) => account.name)).toContain('Épargne vacances');
        expect(demoDb().budgets.map((budget) => budget.name)).toContain('Loisirs');
        expect(await axeViolations(wrapper.element)).toEqual([]);

        await click('Annuler cet import');
        await wrapper.find('[data-test="confirmation"] button').trigger('click');
        await vi.waitFor(() => expect(text()).toContain('Import annulé. Tout est revenu à l’état d’avant.'));
        for (const key of ['accounts', 'categories', 'tiers', 'budgets', 'recurringExpenses', 'transactions'] as const) {
            const ids = (data: Record<string, unknown>) => (data[key] as { publicId: string }[]).map((item) => item.publicId);
            expect(ids(demoDb()), key).toEqual(ids(before));
        }
    }, 20_000);

    it('un relevé refusé se renvoie seul ; un relevé déjà importé se relit dans son écran', async () => {
        const account = demoDb().accounts.find((item) => item.type === 'courant' && item.isActive && !item.isFamily)!.name;
        const content = `Date;Libellé;Montant;Compte\r\n2026-02-03;Boulangerie du coin;-14.50;${account}`;
        const { click, text, named } = await openWith('historique.csv', content);
        await click('Continuer');
        // La date du fichier est montrée comme ailleurs dans l'application, le montant à deux décimales.
        expect(text()).toContain(`3 févr. 2026 · −14.50 · ${account}`);
        vi.spyOn(importsApi, 'create').mockRejectedValueOnce(new Error('Connexion perdue'));
        await click('Importer 1 élément');
        await vi.waitFor(() => expect(text()).toContain('Connexion perdue'));
        await click('Réessayer');
        await vi.waitFor(() => expect(text()).toContain('1 transaction ajoutée'));

        await click('Nouvel import');
        await useDataImportDraftStore().addFiles([new File([content], 'historique.csv')]);
        await flushPromises();
        await click('Continuer');
        await click('Importer 1 élément');
        await vi.waitFor(() => expect(named('Vérifier')[0]?.getAttribute('href')).toMatch(/^\/app\/finances\/imports\/.+/));
    });

    it('une période pointée et verrouillée se confirme, à l’import comme à l’annulation', async () => {
        const locked = { ...demoDb().balanceSnapshots.find((item) => item.lockedTo)! };
        const snapshot = () => demoDb().balanceSnapshots.find((item) => item.publicId === locked.publicId)!;
        const account = demoDb().accounts.find((item) => item.publicId === locked.accountPublicId)!.name;
        const before = demoDb().transactions.length;
        const { click, text } = await openWith(
            'historique.csv',
            `Date;Libellé;Montant;Compte\r\n${locked.lockedTo};Boulangerie du coin;-14.50;${account}`
        );
        await click('Continuer');
        await click('Importer 1 élément');
        await vi.waitFor(() => expect(text()).toContain('Cette opération touche une période pointée et verrouillée.'));
        await click('Continuer');
        await vi.waitFor(() => expect(text()).toContain('Modifier une période verrouillée ?'));
        await click('Continuer');
        await vi.waitFor(() => expect(text()).toContain('1 transaction ajoutée'));
        expect(snapshot().lockedTo).toBeNull();

        // Verrou remis entre-temps : l'annulation le demande aussi.
        Object.assign(snapshot(), locked);
        await click('Annuler cet import');
        await click('Annuler cet import');
        await vi.waitFor(() => expect(text()).toContain('Modifier une période verrouillée ?'));
        expect(demoDb().transactions).toHaveLength(before + 1);
        await click('Continuer');
        await vi.waitFor(() => expect(text()).toContain('Import annulé. Tout est revenu à l’état d’avant.'));
        expect(demoDb().transactions).toHaveLength(before);
    });

    it('plus de 2 000 éléments : l’import attend d’être réduit', async () => {
        const { click, text, named } = await render(AppDataImportPage);
        const names = (from: number) => Array.from({ length: 1200 }, (_, i) => `Tag ${from + i}`).join('\n');
        await useDataImportDraftStore().addFiles([
            new File([`Tag\n${names(0)}`], 'tags-1.csv'),
            new File([`Tag\n${names(1200)}`], 'tags-2.csv')
        ]);
        await flushPromises();
        await click('Continuer');
        expect(text()).toContain('au plus 2000 éléments');
        expect(named('Importer 2400 éléments')[0]).toHaveProperty('disabled', true);
    });

    it('un fichier inconnu se règle à la main : contenu, colonnes, valeur commune, valeurs à associer', async () => {
        const { wrapper, click, select, text, named } = await openWith('truc.csv', 'Truc;Sorte\r\nCaisse;bizarre\r\nTirelire;cash');
        await click('Continuer');
        expect(useDataImportDraftStore().step).toBe('columns');
        expect((named('Continuer')[0] as HTMLButtonElement).disabled).toBe(true);
        expect(text()).toContain('Choisissez au moins un contenu');

        await select('Contenu', 'account');
        await select('Destination de la colonne Truc', 'name');
        expect(text()).toContain('Colonnes obligatoires absentes');
        await select('Destination de la colonne Sorte', 'type');
        expect(text()).not.toContain('Colonnes obligatoires absentes');
        expect(await axeViolations(wrapper.element)).toEqual([]);

        await select('Type : « bizarre »', 'cash');
        expect(useDataImportDraftStore().needsColumns).toBe(false);
        await click('Continuer');
        await vi.waitFor(() => expect(useDataImportDraftStore().step).toBe('review'));
        expect(useDataImportDraftStore().plan!.lines.map((line) => [line.title, line.status])).toEqual([
            ['Caisse', 'new'],
            ['Tirelire', 'new']
        ]);
    });

    it('une colonne obligatoire absente prend la même valeur partout', async () => {
        const { click, select, text } = await openWith('achats.csv', 'Date;Libellé;Montant\r\n01.10.2026;Kiosque;-4.50');
        await click('Continuer');
        expect(useDataImportDraftStore().step).toBe('columns');
        expect(text()).toContain('Colonnes obligatoires absentes');
        await select('Compte *', 'ACCCOUR');
        expect(text()).toContain('Même valeur pour toutes les lignes');
        await click('Continuer');
        await vi.waitFor(() => expect(useDataImportDraftStore().step).toBe('review'));
        expect(useDataImportDraftStore().plan!.transactions).toMatchObject([{ accountPublicId: 'ACCCOUR', rows: [{ amount: -4.5 }] }]);
    });

    it('un fichier illisible le dit, sans gêner les autres', async () => {
        const { text } = await render(AppDataImportPage);
        await useDataImportDraftStore().addFiles([new File([''], 'vide.csv'), new File(['Nom\r\nVacances'], 'tags.csv')]);
        await flushPromises();
        expect(text()).toContain('vide.csv : Ce fichier est vide.');
        expect(text()).toContain('tags.csv');
    });

    it('un élément déjà présent se complète ou se remplace, ligne par ligne', async () => {
        const { click, text, select } = await openWith('tiers.csv', 'Nom;Notes\r\nMigros;Supermarché');
        await useDataImportDraftStore().setType(useDataImportDraftStore().tables[0].table.id, 'tier');
        await click('3. Revue');
        await vi.waitFor(() => expect(text()).toContain('Rien à importer'));
        await click('Actions pour Migros');
        await click('Remplacer par le fichier');
        expect(text()).toContain('Notes : — → Supermarché');
        expect(text()).toContain('Importer 1 élément');
        await select('Éléments déjà présents', 'fill');
        expect(useDataImportDraftStore().policies).toEqual({});
    });

    it('onglet Données : fichiers à remplir, export, historique, annulation, retrait', async () => {
        await openWith('tags.csv', 'Nom de tag\r\nVacances\r\nTravail');
        const draft = useDataImportDraftStore();
        draft.setType(draft.tables[0].table.id, 'tag');
        draft.setColumn(draft.tables[0].table.id, 'name', 0);
        await draft.openReview();
        await draft.submit();
        opened.splice(0).forEach((wrapper) => wrapper.unmount());

        const { wrapper, click, text } = await render(DataImportsDirectory);
        await vi.waitFor(() => expect(text()).toContain('tags.csv'));
        expect(text()).toContain('Tags 2');
        expect(await axeViolations(wrapper.element)).toEqual([]);

        await click('Télécharger');
        await click('Exporter');
        await vi.waitFor(() => expect(saveBlob).toHaveBeenCalledTimes(2));
        expect(vi.mocked(saveBlob).mock.calls.map(([, name]) => name)).toEqual([
            'Spend.Up - fichier à remplir.xlsx',
            'Spend.Up - mes données.xlsx'
        ]);

        await click('Annuler');
        await wrapper.find('[data-test="confirmation"] button').trigger('click');
        await vi.waitFor(() => expect(text()).toContain('Import annulé. Tout est revenu à l’état d’avant.'));
        expect(demoDb().tags.map((tag) => tag.name)).not.toContain('Travail');

        await click('Retirer tags.csv de l’historique');
        await wrapper.find('[data-test="confirmation"] button').trigger('click');
        await vi.waitFor(() => expect(text()).toContain('Aucun import de données pour l’instant.'));
    });

    it('modèle : enregistré pendant l’import, réappliqué, renommé, désactivé, supprimé', async () => {
        const first = await openWith('perso.csv', 'Truc;Sorte\r\nCaisse;cash');
        await first.click('Continuer');
        await first.select('Contenu', 'account');
        await first.select('Destination de la colonne Truc', 'name');
        await first.select('Destination de la colonne Sorte', 'type');
        await first.click('Enregistrer comme modèle');
        await first.click('Enregistrer');
        await vi.waitFor(() => expect(first.text()).toContain('Modèle : perso'));

        const draft = useDataImportDraftStore();
        draft.reset();
        await draft.addFiles([new File(['Truc;Sorte\r\nBocal;cash'], 'autre.csv')]);
        expect(draft.tables[0]).toMatchObject({ template: { name: 'perso' }, mapping: { type: 'account', columns: { name: 0, type: 1 } } });
        opened.splice(0).forEach((wrapper) => wrapper.unmount());

        const { wrapper, click, text } = await render(DataTemplatesSection);
        await vi.waitFor(() => expect(text()).toContain('perso'));
        expect(await axeViolations(wrapper.element)).toEqual([]);
        await click('Renommer perso');
        await wrapper.find('[data-test="dialog"] input').setValue('Ma banque');
        await click('Enregistrer');
        await vi.waitFor(() => expect(demoDb().dataTemplates[0].name).toBe('Ma banque'));
        wrapper.findComponent({ name: 'AppSwitch' }).vm.$emit('update:modelValue', false);
        await vi.waitFor(() => expect(text()).toContain('désactivé'));
        await click('Supprimer Ma banque');
        await wrapper.find('[data-test="confirmation"] button').trigger('click');
        await vi.waitFor(() => expect(demoDb().dataTemplates).toEqual([]));
    });
});
