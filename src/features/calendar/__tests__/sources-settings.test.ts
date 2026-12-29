import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
    sources: vi.fn(),
    updateSource: vi.fn(),
    setSourceProfile: vi.fn(),
    occurrences: vi.fn()
}));

vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));
const accounts = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('@/features/accounts/api', () => ({ accountsApi: accounts }));
vi.mock('@/features/categories/api', () => ({ categoriesApi: { list: vi.fn().mockResolvedValue({ items: [] }) } }));
vi.mock('vue-i18n', () => ({
    useI18n: () => ({ t: (key: string, params?: { n?: number }) => (params?.n != null ? `${key}:${params.n}` : key) })
}));

import CalendarSourcesSettings from '@/features/calendar/components/settings/CalendarSourcesSettings.vue';

const source = {
    key: 'recurringExpense',
    label: 'Dépenses récurrentes',
    color: '#000',
    isEnabled: true,
    displayMode: 'detailed',
    minAmount: null,
    isCustom: false,
    includeInFeed: false,
    shareWithFamily: false
};

const SwitchStub = {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: `<input type="checkbox" class="sw" :checked="modelValue" @change="$emit('update:modelValue', $event.target.checked)" />`
};

function mountSettings() {
    return mount(CalendarSourcesSettings, {
        global: { stubs: { AppSwitch: SwitchStub, AppSelect: true, AppTextField: true, AppSelectField: true } }
    });
}

describe('onglet Sources', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.sources.mockResolvedValue({ profile: 'equilibre', items: [source] });
        accounts.list.mockResolvedValue({ items: [] });
    });

    it('ne filtre que sur ses comptes et ceux du foyer, pas sur un compte prêté par un ami', async () => {
        accounts.list.mockResolvedValue({
            items: [
                { publicId: 'mine', name: 'Le mien', isActive: true, isOwned: true, isFamily: false },
                { publicId: 'joint', name: 'Commun', isActive: true, isOwned: false, isFamily: true },
                { publicId: 'lent', name: 'Prêté', isActive: true, isOwned: false, isFamily: false },
                { publicId: 'old', name: 'Archivé', isActive: false, isOwned: true, isFamily: false }
            ]
        });
        const wrapper = mountSettings();
        await flushPromises();
        const filter = wrapper
            .findAllComponents({ name: 'AppSelectField' })
            .find((field) => field.attributes('id') === 'cal-source-accounts-recurringExpense');
        expect(filter?.props()).toMatchObject({
            items: [
                { title: 'Le mien', value: 'mine' },
                { title: 'Commun', value: 'joint' }
            ]
        });
    });

    it('partage une source avec la famille', async () => {
        api.updateSource.mockResolvedValue({ ...source, shareWithFamily: true });
        const wrapper = mountSettings();
        await flushPromises();
        await wrapper.find('[data-test="cal-source-family-recurringExpense"]').setValue(true);
        await flushPromises();
        expect(api.updateSource).toHaveBeenCalledWith('recurringExpense', { shareWithFamily: true });
    });

    it('montre un aperçu des 30 prochains jours de la source', async () => {
        api.occurrences.mockResolvedValue({
            from: '',
            to: '',
            items: [
                { id: 'a', title: 'Loyer', sourceKey: 'recurringExpense', startDate: '2027-01-01', startUtc: null },
                { id: 'b', title: 'Assurance', sourceKey: 'recurringExpense', startDate: '2027-01-05', startUtc: null }
            ]
        });
        const wrapper = mountSettings();
        await flushPromises();
        await wrapper.find('[data-test="cal-source-preview-recurringExpense"]').trigger('click');
        await flushPromises();
        expect(api.occurrences).toHaveBeenCalledWith(expect.objectContaining({ layers: 'recurringExpense' }));
        expect(wrapper.find('[data-test="cal-source-preview-count-recurringExpense"]').text()).toBe(
            'calendarPage.settings.sourcePreview.count:2'
        );
        expect(wrapper.text()).toContain('2027-01-01 · Loyer');
    });
});
