import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { i18n } from '@/plugins/i18n';
import { axeViolations } from '@/test/axe';
import { createTestPinia } from '@/test/pinia';

/** Accueil guidé sur les données de démo, sans réseau. */
vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers);

import { useAuthStore } from '@/features/auth';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { clearDemoSession, markDemoSession } from '@/features/demo/session';
import DashboardGettingStartedCard from '@/features/onboarding/components/DashboardGettingStartedCard.vue';
import OnboardingFlow from '@/features/onboarding/components/OnboardingFlow.vue';
import { useOnboarding } from '@/features/onboarding/composables/useOnboarding';
import { firstPendingStep, onboardingDoneCount, onboardingProgress, pendingStepAfter } from '@/features/onboarding/progress';
import { resolveHomePagePath } from '@/features/user-settings/home-page';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';

const MODALS = ['AccountFormModal', 'CategoryPlanModal', 'ImportUploadModal', 'TransactionFormModal', 'BudgetFormModal'];

async function render(component: Parameters<typeof mount>[0], props: Record<string, unknown> = {}) {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { template: '<div />' } }] });
    await router.push('/');
    const wrapper = mount(component, {
        props,
        attachTo: document.body,
        global: { plugins: [i18n, router], stubs: Object.fromEntries(MODALS.map((name) => [name, true])) }
    }) as VueWrapper;
    await vi.waitFor(() => expect(wrapper.find('[role=status] .su-spin').exists()).toBe(false));
    const button = (label: string) => {
        const found = wrapper.findAll('button').find((item) => item.text() === label);
        if (!found) throw new Error(`« ${label} » absent`);
        return found;
    };
    return {
        wrapper,
        router,
        text: () => wrapper.text().replace(/\s+/g, ' '),
        button,
        click: async (label: string) => {
            await button(label).trigger('click');
            await flushPromises();
        },
        openTitle: () => wrapper.find('[aria-expanded=true] .onboarding__title').text(),
        opened: (name: string) => wrapper.findComponent({ name }).props('modelValue')
    };
}

function emptyAccount() {
    Object.assign(demoDb(), { accounts: [], categories: [], transactions: [], budgets: [] });
}

let wrappers: VueWrapper[] = [];

beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
    createTestPinia();
    resetDemoDb();
    markDemoSession();
    useAuthStore().enterDemo();
    wrappers = [];
});

afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    clearDemoSession();
    vi.unstubAllGlobals();
});

describe('étapes faites, d’après les données', () => {
    const none = { countryId: null, accountCount: 0, categoryCount: 0, transactionCount: 0, budgetCount: 0 };

    it('compte vide : tout est à faire, dans l’ordre', () => {
        const progress = onboardingProgress(none);
        expect(onboardingDoneCount(progress)).toBe(0);
        expect(firstPendingStep(progress)).toBe('region');
        expect(pendingStepAfter('region', progress)).toBe('account');
        expect(pendingStepAfter('budget', progress)).toBeNull();
    });

    it('une étape déjà faite est sautée', () => {
        const progress = onboardingProgress({ ...none, countryId: 1, accountCount: 2, categoryCount: 8 });
        expect(firstPendingStep(progress)).toBe('transactions');
        expect(pendingStepAfter('region', progress)).toBe('transactions');
    });
});

describe('ouverture après la connexion', () => {
    it('la première fois : l’accueil guidé ; ensuite : la page d’accueil des réglages', async () => {
        Object.assign(demoDb().settings, { onboardingSeen: false, homePage: 'calendar' });
        expect(await resolveHomePagePath()).toBe('/app/bienvenue');

        await useUserSettingsStore().patchSettings({ onboardingSeen: true });
        expect(await resolveHomePagePath()).toBe('/app/calendrier');
    });
});

describe('page de bienvenue', () => {
    async function open(props: Record<string, unknown> = {}) {
        await useUserSettingsStore().ensureLoaded();
        const screen = await render(OnboardingFlow, props);
        wrappers.push(screen.wrapper);
        return screen;
    }

    it('pays et canton enregistrés dans le profil, sans vider les autres champs', async () => {
        const { wrapper, text, click, openTitle } = await open();
        expect(text()).toContain('4 étapes faites sur 5');
        expect(openTitle()).toBe('Langue et canton');
        // la Suisse est proposée, donc le canton aussi
        await vi.waitFor(() => expect(wrapper.find('#onboarding-canton').exists()).toBe(true));
        wrapper.findAllComponents({ name: 'AppSelect' })[1].vm.$emit('update:modelValue', 'VD');
        await click('Enregistrer et continuer');

        expect(useAuthStore().user).toMatchObject({ firstName: 'Sacha', countryId: 1, canton: 'VD' });
        expect(text()).toContain('5 étapes faites sur 5');
        expect(text()).toContain('Tout est en place.');
        expect(document.activeElement?.textContent).toBe('C’est prêt');
    });

    it('chaque étape se passe, et le clavier suit', async () => {
        emptyAccount();
        const { text, click, openTitle, button, wrapper } = await open();
        expect(text()).toContain('0 étape faite sur 5');
        const titles = ['Langue et canton', 'Premier compte', 'Catégories', 'Premières transactions', 'Premier budget'];
        for (const [index, title] of titles.entries()) {
            expect(openTitle()).toBe(title);
            if (index > 0) expect(document.activeElement?.textContent).toContain(title);
            // sans compte, ni import ni saisie
            if (title === 'Premières transactions') expect(button('Importer un relevé').attributes('disabled')).toBeDefined();
            await click('Passer cette étape');
        }
        expect(text()).toContain('« Pour bien démarrer »');
        expect(wrapper.find('[aria-expanded=true]').exists()).toBe(false);
    });

    it('chaque étape ouvre la fenêtre de sa page', async () => {
        demoDb().transactions = [];
        const { click, opened, wrapper, router } = await open({ requestedStep: 'transactions' });
        await click('Importer un relevé');
        expect(opened('ImportUploadModal')).toBe(true);
        await click('Saisir une transaction');
        expect(opened('TransactionFormModal')).toBe(true);

        wrapper.findComponent({ name: 'ImportUploadModal' }).vm.$emit('created', { publicId: 'IMP1' });
        await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/app/finances/imports/IMP1'));
    });

    it('accessible (axe), étape ouverte', async () => {
        const { wrapper } = await open();
        expect(await axeViolations(wrapper.element as Element)).toEqual([]);
    });
});

describe('« Pour bien démarrer » du tableau de bord', () => {
    async function card() {
        await useUserSettingsStore().ensureLoaded();
        await useOnboarding().load();
        const screen = await render(DashboardGettingStartedCard);
        wrappers.push(screen.wrapper);
        return screen;
    }

    it('rien tant que les listes ne sont pas chargées', async () => {
        const { wrapper } = await render(DashboardGettingStartedCard);
        wrappers.push(wrapper);
        expect(wrapper.find('section').exists()).toBe(false);
    });

    it('chaque étape à faire mène à l’accueil guidé, celles faites sont cochées', async () => {
        demoDb().budgets = [];
        const { wrapper, text } = await card();
        expect(text()).toContain('3 sur 5');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toEqual([
            '/app/bienvenue?etape=region',
            '/app/bienvenue?etape=budget'
        ]);
        expect(wrapper.findAll('.is-done')).toHaveLength(3);
    });

    it('« Masquer » l’ajoute aux blocs masqués, sans toucher aux autres', async () => {
        demoDb().settings.dashboardHiddenWidgets = ['spending'];
        const { click } = await card();
        await click('Masquer cette liste');
        expect(demoDb().settings.dashboardHiddenWidgets).toEqual(['spending', 'getting-started']);
    });
});
