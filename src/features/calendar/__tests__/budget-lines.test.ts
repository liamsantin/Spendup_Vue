import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarEventBudget } from '@/features/calendar/types';

const api = vi.hoisted(() => ({
    eventBudget: vi.fn(),
    budgetSuggestions: vi.fn(),
    addBudgetLine: vi.fn(),
    updateBudgetLine: vi.fn(),
    deleteBudgetLine: vi.fn(),
    setBudgetTransactionLine: vi.fn()
}));

vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));
const categories = vi.hoisted(() => ({
    initialized: true,
    loadList: vi.fn(),
    items: [
        {
            publicId: 'C-FOOD',
            name: 'Alimentation',
            type: 'depense',
            children: [{ publicId: 'C-RESTO', name: 'Restaurant', type: 'depense', children: [] }]
        },
        { publicId: 'C-SALARY', name: 'Salaire', type: 'revenu', children: [] }
    ]
}));
vi.mock('@/features/categories/stores/categories-store', () => ({ useCategoriesStore: () => categories }));
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({
        t: (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key),
        locale: { value: 'fr' }
    })
}));

import BudgetSection from '@/features/calendar/components/forms/CalendarEventBudget.vue';

const stubs = {
    AppSelect: true,
    AppAlert: { template: '<div class="alert"><slot /></div>' },
    CalendarEventSplit: { template: '<div />', methods: { reload: () => Promise.resolve() } },
    CalendarEventGoal: true
};

const base: CalendarEventBudget = {
    eventType: 'vacances',
    plannedBudget: 1000,
    currency: 'CHF',
    notes: null,
    spent: 700,
    remaining: 300,
    percent: 70,
    exceeded: false,
    transactions: [
        { publicId: 'T1', label: 'Hôtel', operationDate: '2026-08-03', amount: 700, currency: 'CHF', transactionType: 'depense' }
    ],
    lines: [],
    unassignedSpent: 700,
    linesExceedPlanned: false
};

const lodging = {
    publicId: 'L1',
    label: 'Logement',
    plannedAmount: 600,
    spent: 0,
    remaining: 600,
    percent: 0,
    exceeded: false,
    count: 0
};

describe('CalendarEventBudget — postes', () => {
    beforeEach(() => vi.clearAllMocks());

    it('ajoute un poste, classe une dépense, signale dépassement et postes au-delà du budget', async () => {
        api.eventBudget.mockResolvedValue(base);
        api.budgetSuggestions.mockResolvedValue({ items: [] });
        api.addBudgetLine.mockResolvedValue({ ...base, lines: [lodging] });
        api.setBudgetTransactionLine.mockResolvedValue({
            ...base,
            transactions: [{ ...base.transactions[0]!, linePublicId: 'L1' }],
            lines: [{ ...lodging, spent: 700, remaining: -100, percent: 116.7, exceeded: true, count: 1 }],
            unassignedSpent: 0,
            linesExceedPlanned: true
        });
        const wrapper = mount(BudgetSection, { props: { eventPublicId: 'EVT' }, global: { stubs } });
        await flushPromises();

        // Sans poste : pas de sélecteur sur les dépenses.
        expect(wrapper.text()).toContain('calendarPage.budget.lines.hint');
        expect(wrapper.find('select.cal-budget__line').exists()).toBe(false);

        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'calendarPage.budget.lines.add')!
            .trigger('click');
        await wrapper.find('input.cal-lines__input-label').setValue(' Logement ');
        await wrapper.find('input.cal-lines__input-amount').setValue('600,5');
        await wrapper.find('form.cal-lines__form').trigger('submit');
        await flushPromises();
        expect(api.addBudgetLine).toHaveBeenCalledWith('EVT', {
            label: 'Logement',
            plannedAmount: 600.5,
            categoryPublicId: null,
            extraCategoryPublicIds: [],
            warningThreshold: null
        });
        expect(wrapper.text()).toContain('Logement');

        await wrapper.find('select.cal-budget__line').setValue('L1');
        await flushPromises();
        expect(api.setBudgetTransactionLine).toHaveBeenCalledWith('EVT', 'T1', 'L1');
        expect(wrapper.find('.cal-lines__figures').classes()).toContain('cal-lines__over');
        expect(wrapper.text()).toContain('calendarPage.budget.lines.exceedPlanned');
        expect(wrapper.text()).not.toContain('calendarPage.budget.lines.unassigned');
    });

    it('signale un budget et un poste presque atteints (80 %)', async () => {
        api.eventBudget.mockResolvedValue({
            ...base,
            spent: 850,
            remaining: 150,
            percent: 85,
            warning: true,
            lines: [{ ...lodging, spent: 500, remaining: 100, percent: 83.3, count: 1, warning: true }]
        });
        api.budgetSuggestions.mockResolvedValue({ items: [] });
        const wrapper = mount(BudgetSection, { props: { eventPublicId: 'EVT' }, global: { stubs } });
        await flushPromises();

        expect(wrapper.find('.cal-budget__warn').text()).toContain('calendarPage.budget.nearlyReached');
        expect(wrapper.find('.cal-lines__figures').classes()).toContain('cal-lines__near');
    });

    it('choisit la catégorie de classement automatique d’un poste (dépenses seulement)', async () => {
        const withLine = { ...base, lines: [lodging] };
        api.eventBudget.mockResolvedValue(withLine);
        api.budgetSuggestions.mockResolvedValue({ items: [] });
        api.updateBudgetLine.mockResolvedValue({ ...withLine, lines: [{ ...lodging, categoryPublicId: 'C-RESTO' }] });
        const wrapper = mount(BudgetSection, { props: { eventPublicId: 'EVT' }, global: { stubs } });
        await flushPromises();

        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'calendarPage.budget.lines.edit')!
            .trigger('click');
        const select = wrapper.find('select.cal-lines__input-category');
        expect(select.findAll('option').map((o) => o.attributes('value'))).toEqual(['', 'C-FOOD', 'C-RESTO']);
        await select.setValue('C-RESTO');
        await wrapper.find('form.cal-lines__form').trigger('submit');
        await flushPromises();
        expect(api.updateBudgetLine).toHaveBeenCalledWith('EVT', 'L1', {
            label: 'Logement',
            plannedAmount: 600,
            categoryPublicId: 'C-RESTO',
            extraCategoryPublicIds: [],
            warningThreshold: null
        });
        expect(wrapper.find('.cal-lines__category').text()).toBe('Restaurant');
    });

    it('poste avec d’autres catégories et un seuil d’alerte propre', async () => {
        const withLine = { ...base, lines: [lodging] };
        api.eventBudget.mockResolvedValue(withLine);
        api.budgetSuggestions.mockResolvedValue({ items: [] });
        api.updateBudgetLine.mockResolvedValue({
            ...withLine,
            lines: [{ ...lodging, categoryPublicId: 'C-FOOD', extraCategoryPublicIds: ['C-RESTO'], warningThreshold: 60 }]
        });
        const wrapper = mount(BudgetSection, { props: { eventPublicId: 'EVT' }, global: { stubs } });
        await flushPromises();
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'calendarPage.budget.lines.edit')!
            .trigger('click');
        await wrapper.find('select.cal-lines__input-category').setValue('C-FOOD');
        const extra = wrapper.find('[data-test="cal-line-extra"]');
        expect(extra.findAll('option').map((o) => o.attributes('value'))).toEqual(['C-RESTO']);
        (extra.element as HTMLSelectElement).options[0]!.selected = true;
        await extra.trigger('change');
        await wrapper.find('[data-test="cal-line-threshold-input"]').setValue('40');
        expect(wrapper.find('form.cal-lines__form button[type="submit"]').attributes('disabled')).toBeDefined(); // 40 % < 50 %
        await wrapper.find('[data-test="cal-line-threshold-input"]').setValue('60');
        await wrapper.find('form.cal-lines__form').trigger('submit');
        await flushPromises();
        expect(api.updateBudgetLine).toHaveBeenCalledWith('EVT', 'L1', {
            label: 'Logement',
            plannedAmount: 600,
            categoryPublicId: 'C-FOOD',
            extraCategoryPublicIds: ['C-RESTO'],
            warningThreshold: 60
        });
        expect(wrapper.find('[data-test="cal-line-threshold"]').text()).toContain('calendarPage.budget.lines.thresholdShort');
    });

    it('modifie et supprime un poste', async () => {
        const withLine = { ...base, lines: [lodging] };
        api.eventBudget.mockResolvedValue(withLine);
        api.budgetSuggestions.mockResolvedValue({ items: [] });
        api.updateBudgetLine.mockResolvedValue({ ...withLine, lines: [{ ...lodging, label: 'Hôtels', plannedAmount: 800 }] });
        api.deleteBudgetLine.mockResolvedValue(base);
        const wrapper = mount(BudgetSection, { props: { eventPublicId: 'EVT' }, global: { stubs } });
        await flushPromises();

        expect(wrapper.text()).toContain('calendarPage.budget.lines.unassigned');
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'calendarPage.budget.lines.edit')!
            .trigger('click');
        expect((wrapper.find('input.cal-lines__input-label').element as HTMLInputElement).value).toBe('Logement');
        await wrapper.find('input.cal-lines__input-label').setValue('Hôtels');
        await wrapper.find('input.cal-lines__input-amount').setValue('800');
        await wrapper.find('form.cal-lines__form').trigger('submit');
        await flushPromises();
        expect(api.updateBudgetLine).toHaveBeenCalledWith('EVT', 'L1', {
            label: 'Hôtels',
            plannedAmount: 800,
            categoryPublicId: null,
            extraCategoryPublicIds: [],
            warningThreshold: null
        });
        expect(wrapper.text()).toContain('Hôtels');

        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'calendarPage.budget.lines.remove')!
            .trigger('click');
        await flushPromises();
        expect(api.deleteBudgetLine).toHaveBeenCalledWith('EVT', 'L1');
        expect(wrapper.find('select.cal-budget__line').exists()).toBe(false);
    });
});
