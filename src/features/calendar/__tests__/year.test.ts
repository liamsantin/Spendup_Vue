import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { heatLevel, heatScale, monthTotals, yearMonthCells } from '@/features/calendar/year';
import type { CalendarYear } from '@/features/calendar/types';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({
        t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key),
        locale: { value: 'fr-CH' }
    })
}));

import CalendarYearGrid from '@/features/calendar/components/year/CalendarYearGrid.vue';

const data: CalendarYear = {
    year: 2026,
    currency: 'CHF',
    maxOutgoing: 400,
    otherCurrencies: ['EUR'],
    days: [
        { date: '2026-01-05', count: 2, outgoing: 400, incoming: 0 },
        { date: '2026-01-20', count: 1, outgoing: 100, incoming: 0 },
        { date: '2026-03-25', count: 1, outgoing: 0, incoming: 5000 }
    ]
};

describe('vue Année : calculs', () => {
    it('niveaux selon le sortant, puis selon le nombre sans montant', () => {
        const byAmount = heatScale(data);
        expect(byAmount).toEqual({ byAmount: true, max: 400 });
        expect(heatLevel(data.days[0], byAmount)).toBe(4);
        expect(heatLevel(data.days[1], byAmount)).toBe(1);
        expect(heatLevel(data.days[2], byAmount)).toBe(0);
        expect(heatLevel(undefined, byAmount)).toBe(0);

        const discreet = { ...data, currency: null, maxOutgoing: 0, days: data.days.map((d) => ({ ...d, outgoing: 0, incoming: 0 })) };
        const byCount = heatScale(discreet);
        expect(byCount).toEqual({ byAmount: false, max: 2 });
        expect(heatLevel(discreet.days[1], byCount)).toBe(2);
    });

    it('cases du mois et totaux mensuels', () => {
        // Janvier 2026 commence un jeudi : 3 cases vides en semaine du lundi, 4 en semaine du dimanche.
        const monday = yearMonthCells(2026, 0, 1);
        expect(monday.slice(0, 4)).toEqual([null, null, null, '2026-01-01']);
        expect(monday.filter(Boolean)).toHaveLength(31);
        expect(yearMonthCells(2026, 0, 7).indexOf('2026-01-01')).toBe(4);
        expect(yearMonthCells(2028, 1).filter(Boolean)).toHaveLength(29);

        const totals = monthTotals(data);
        expect(totals[0]).toEqual({ outgoing: 500, incoming: 0, count: 3 });
        expect(totals[2]).toEqual({ outgoing: 0, incoming: 5000, count: 1 });
        expect(totals[11]).toEqual({ outgoing: 0, incoming: 0, count: 0 });
    });
});

describe('vue Année : carte', () => {
    it('affiche 12 mois, colore les jours et renvoie jour et mois au clic', async () => {
        const wrapper = mount(CalendarYearGrid, {
            props: { year: 2026, data, today: '2026-01-20', weekStartsOn: 1, label: '2026' }
        });
        expect(wrapper.findAll('.cal-year__month')).toHaveLength(12);
        expect(wrapper.findAll('.cal-year__day')).toHaveLength(365);

        await wrapper.find('[data-test="cal-year-amounts"]').setValue('actual');
        expect(wrapper.emitted('update:amounts')?.[0]).toEqual(['actual']);

        const big = wrapper.find('[data-date="2026-01-05"]');
        expect(big.classes()).toContain('lv-4');
        expect(big.attributes('aria-label')).toContain('calendarPage.year.out');
        expect(wrapper.find('[data-date="2026-01-20"]').classes()).toEqual(expect.arrayContaining(['lv-1', 'is-today']));
        expect(wrapper.find('[data-date="2026-03-25"]').classes()).toEqual(expect.arrayContaining(['lv-0', 'has-items']));
        expect(wrapper.text()).toContain('calendarPage.year.otherCurrencies');

        await big.trigger('click');
        expect(wrapper.emitted('day')).toEqual([['2026-01-05']]);
        await wrapper.findAll('.cal-year__month-head')[2]!.trigger('click');
        expect(wrapper.emitted('month')).toEqual([[2]]);
    });

    it('année vide : message, sans total', () => {
        const wrapper = mount(CalendarYearGrid, {
            props: {
                year: 2030,
                data: { year: 2030, currency: null, maxOutgoing: 0, otherCurrencies: [], days: [] },
                today: '2026-01-01',
                label: '2030'
            }
        });
        expect(wrapper.text()).toContain('calendarPage.year.empty');
        expect(wrapper.find('.cal-year__day:not(.lv-0)').exists()).toBe(false);
        expect(wrapper.text()).not.toContain('calendarPage.year.totalOut');
    });
});
