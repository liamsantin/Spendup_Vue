import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/plugins/i18n';
import { flatDialogs } from '@/test/flat-dialogs';
import { createTestPinia } from '@/test/pinia';

/** Import sur un compte commun, à l'écran : la démo répond à la place de l'API. */
vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers);

import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import type { Account } from '@/features/accounts/types';
import type { Category } from '@/features/categories/types';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import { clearDemoSession, markDemoSession } from '@/features/demo/session';
import ImportLineEditModal from '@/features/imports/components/modals/ImportLineEditModal.vue';
import { useImportsStore } from '@/features/imports/stores/imports-store';
import type { Import } from '@/features/imports/types';

const post = <T>(path: string, body: unknown) => handleDemoRequest('POST', path, body) as T;

/** Compte du foyer, sa catégorie, et une ligne dont la catégorie du fichier n'existe pas. */
async function openLine(options: { manager: boolean; common?: boolean }) {
    const common = options.common ?? true;
    const account = post<Account>('/api/accounts', { name: 'Commun', type: 'courant', initialBalance: 0, family: common });
    post<Category>('/api/categories', { name: 'Courses du ménage', type: 'depense', family: true });
    if (!options.manager) {
        const [me, other] = demoDb().family!.members;
        me.role = 'membre';
        other.role = 'chef';
        demoDb().accounts.find((item) => item.publicId === account.publicId)!.familyCanManage = false;
    }
    const form = new FormData();
    form.append('file', new File(['Date;Libellé;Montant;Catégorie\r\n02.11.2026;Achat;-12.00;Inconnue\r\n'], 'releve.csv'));
    form.append('accountPublicId', account.publicId);
    const { publicId } = (await handleDemoRequest('POST', '/api/imports', form)) as Import;

    await useAccountsStore().loadAccounts();
    const store = useImportsStore();
    await store.openImport(publicId);
    const wrapper = mount(ImportLineEditModal, {
        props: { modelValue: false, line: store.lines[0], accountPublicId: account.publicId, currency: 'CHF' },
        global: { plugins: [i18n], stubs: { ...flatDialogs, RouterLink: true, TierPicker: true, CategoryFormModal: true } }
    });
    await wrapper.setProps({ modelValue: true });
    await flushPromises();
    const category = wrapper.findAllComponents({ name: 'AppSelect' }).find((select) => select.props('label') === 'Catégorie')!;
    return {
        wrapper,
        titles: (category.props('items') as { title: string }[]).map((item) => item.title),
        createLabel: category.props('createLabel') as string | undefined,
        createButton: wrapper.findAll('button').some((button) => button.text() === 'Créer « Inconnue »'),
        tierPlan: wrapper.getComponent({ name: 'TierPicker' }).props('family') as boolean | undefined,
        newCategoryPlan: wrapper.getComponent({ name: 'CategoryFormModal' }).props('defaultFamily') as boolean | undefined
    };
}

describe('correction d’une ligne sur un compte commun', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date(2026, 10, 14, 12), toFake: ['Date'] });
        vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
        markDemoSession();
        createTestPinia();
        resetDemoDb();
    });
    afterEach(() => {
        clearDemoSession();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('un responsable choisit et crée dans le plan du foyer', async () => {
        const screen = await openLine({ manager: true });
        expect(screen.titles).toEqual(['Aucune catégorie', 'Courses du ménage']);
        expect(screen.tierPlan).toBe(true);
        expect(screen.newCategoryPlan).toBe(true);
        expect(screen.createLabel).toBeTruthy();
        expect(screen.createButton).toBe(true);
    });

    it('un simple membre choisit dans le plan du foyer, sans pouvoir le compléter', async () => {
        const screen = await openLine({ manager: false });
        expect(screen.titles).toEqual(['Aucune catégorie', 'Courses du ménage']);
        expect(screen.createLabel).toBeUndefined();
        expect(screen.createButton).toBe(false);
    });

    it('sur un compte personnel, rien du foyer', async () => {
        const screen = await openLine({ manager: true, common: false });
        expect(screen.titles).not.toContain('Courses du ménage');
        expect(screen.titles.length).toBeGreaterThan(2);
        expect(screen.tierPlan).toBe(false);
        expect(screen.newCategoryPlan).toBe(false);
    });
});
