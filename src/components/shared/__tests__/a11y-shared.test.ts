import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));
vi.mock('@/app/composables/useBreakpoints', () => ({ useBreakpoints: () => ({ smAndDown: { value: true } }) }));

import AppDataTable from '@/components/shared/data-table/AppDataTable.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import AppChartData from '@/components/shared/chart/AppChartData.vue';
import { axeViolations } from '@/test/axe';

describe('AppDataTable — accessibilité', () => {
    const columns = [
        { key: 'name', label: 'Nom', sortable: true },
        { key: 'amount', label: 'Montant (CHF)', sortable: true, align: 'right' as const },
        { key: 'note', label: 'Note' }
    ];

    it('rend une seule table avec caption, scope et aria-sort', () => {
        const wrapper = mount(AppDataTable, {
            props: { columns, caption: 'Fichiers', sortKey: 'amount', sortDirection: 'desc' },
            slots: { default: '<tr><td>a</td><td>1</td><td>x</td></tr>', 'head-end': '' }
        });
        expect(wrapper.findAll('table')).toHaveLength(1);
        expect(wrapper.find('caption').text()).toBe('Fichiers');
        const ths = wrapper.findAll('th');
        expect(ths.every((th) => th.attributes('scope') === 'col')).toBe(true);
        expect(ths[0].attributes('aria-sort')).toBe('none');
        expect(ths[1].attributes('aria-sort')).toBe('descending');
        expect(ths[2].attributes('aria-sort')).toBeUndefined();
        expect(ths[3].text()).toBe('common.actions');
        expect(wrapper.find('[role="region"]').attributes('aria-label')).toBe('Fichiers');
    });

    it('ne garde qu’un arrêt clavier par colonne triable', async () => {
        const wrapper = mount(AppDataTable, { props: { columns, sortKey: 'name', sortDirection: 'asc' } });
        const arrows = wrapper.findAll('.app-data-table__arrow');
        expect(arrows.every((a) => a.attributes('tabindex') === '-1')).toBe(true);
        await wrapper.findAll('button.app-data-table__label')[0].trigger('click');
        expect(wrapper.emitted('sort')?.[0]).toEqual([{ key: 'name', direction: 'desc' }]);
    });
});

describe('AppSelect — combobox', () => {
    const items = [
        { title: 'Logement', value: 'home' },
        { title: 'Transport', value: 'car' }
    ];

    function mountSelect(props: Record<string, unknown> = {}, attachTo?: HTMLElement) {
        return mount(AppSelect, {
            attachTo,
            props: { modelValue: 'home', items, label: 'Catégorie', ...props },
            global: {
                stubs: {
                    AppMenu: {
                        props: ['modelValue'],
                        template:
                            '<div><slot name="activator" :props="{ \'aria-expanded\': \'false\', onClick: () => {} }" /><slot v-if="modelValue" /></div>'
                    },
                    AppSheet: { template: '<div><slot /></div>' },
                    PerfectScrollbar: { template: '<div><slot /></div>' }
                }
            }
        });
    }

    it('expose le rôle combobox et le libellé', () => {
        const wrapper = mountSelect();
        const input = wrapper.find('input');
        expect(input.attributes('role')).toBe('combobox');
        expect(input.attributes('aria-expanded')).toBe('false');
        expect(input.attributes('aria-label')).toBe('Catégorie');
        expect(wrapper.find('label').attributes('for')).toBe(input.attributes('id'));
        expect(wrapper.find('.app-select__control').attributes('aria-expanded')).toBeUndefined();
    });

    it('annonce l’option active au clavier', async () => {
        const wrapper = mountSelect();
        const input = wrapper.find('input');
        await input.trigger('keydown', { key: 'ArrowDown' });
        const listbox = wrapper.find('[role="listbox"]');
        expect(input.attributes('aria-controls')).toBe(listbox.attributes('id'));
        const active = input.attributes('aria-activedescendant');
        expect(active).toBeTruthy();
        expect(wrapper.find(`[id="${active}"]`).text()).toBe('Transport');
    });

    it('sans libellé dans le champ, la liste prend celui du `<label for>` qui le vise', async () => {
        const label = document.createElement('label');
        label.htmlFor = 'ressort';
        label.textContent = 'Ressort';
        document.body.append(label);
        const wrapper = mountSelect({ label: undefined, id: 'ressort' }, document.body);
        await wrapper.find('input').trigger('keydown', { key: 'ArrowDown' });
        expect(wrapper.find('[role="listbox"]').attributes('aria-label')).toBe('Ressort');
        wrapper.unmount();
        label.remove();
    });

    it('à l’ouverture, l’option active est la valeur choisie, même changée depuis', async () => {
        const wrapper = mountSelect();
        await wrapper.setProps({ modelValue: 'car' });
        const input = wrapper.find('input');
        await input.trigger('focus');
        expect(wrapper.find('.app-select-menu__option.is-active').text()).toBe('Transport');
        expect(wrapper.find(`[id="${input.attributes('aria-activedescendant')}"]`).text()).toBe('Transport');
    });

    it('relie le message d’erreur au champ', () => {
        const wrapper = mountSelect({ errorMessages: 'Choisissez une catégorie.' });
        const input = wrapper.find('input');
        expect(input.attributes('aria-invalid')).toBe('true');
        const described = wrapper.find(`[id="${input.attributes('aria-describedby')}"]`);
        expect(described.attributes('aria-live')).toBe('polite');
        expect(described.text()).toBe('Choisissez une catégorie.');
    });
});

describe('AppTextField, AppTextarea — erreur annoncée', () => {
    it.each([
        ['AppTextField', AppTextField, 'input'],
        ['AppTextarea', AppTextarea, 'textarea']
    ])('%s : le champ en erreur est annoncé invalide, puis redevient normal', async (_name, component, selector) => {
        const wrapper = mount(component, { props: { modelValue: '', errorMessages: 'Le nom est obligatoire.' } });
        expect(wrapper.find(selector).attributes('aria-invalid')).toBe('true');
        await wrapper.setProps({ errorMessages: undefined });
        expect(wrapper.find(selector).attributes('aria-invalid')).toBeUndefined();
    });
});

describe('axe-core — composants partagés', () => {
    it('AppDataTable, AppSelect et AppChartData sans violation', async () => {
        const table = mount(AppDataTable, {
            attachTo: document.body,
            props: { columns: [{ key: 'name', label: 'Nom', sortable: true }], caption: 'Fichiers', sortKey: 'name', sortDirection: 'asc' },
            slots: { default: '<tr><td>a</td></tr>' }
        });
        const chart = mount(AppChartData, {
            attachTo: document.body,
            props: { caption: 'Patrimoine', columns: ['Mois', 'Valeur'], rows: [['oct. 26', '1 000 CHF']] }
        });
        const select = mount(AppSelect, {
            attachTo: document.body,
            props: { modelValue: 'home', items: [{ title: 'Logement', value: 'home' }], label: 'Catégorie', errorMessages: 'Requis' },
            global: {
                stubs: {
                    AppMenu: { template: '<div><slot name="activator" :props="{}" /></div>' },
                    AppSheet: true,
                    PerfectScrollbar: { template: '<div><slot /></div>' }
                }
            }
        });
        expect(await axeViolations(document.body)).toEqual([]);
        table.unmount();
        chart.unmount();
        select.unmount();
    });
});
