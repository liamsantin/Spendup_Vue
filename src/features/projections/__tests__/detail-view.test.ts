import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

// `locale` est un vrai ref : le template le déballe comme avec vue-i18n.
vi.mock('vue-i18n', async (importOriginal) => {
    const { ref } = await import('vue');
    const locale = ref('fr');
    return {
        ...(await importOriginal<typeof import('vue-i18n')>()),
        useI18n: () => ({ t: (key: string) => key, locale })
    };
});

import ProjectionCard from '@/features/projections/components/ProjectionCard.vue';
import ProjectionDetailView from '@/features/projections/components/ProjectionDetailView.vue';
import { computeProjection } from '@/features/projections/engine';
import type { ProjectionDetail, ProjectionLine, ProjectionSummary } from '@/features/projections/types';

/** `AppSwitch` remplacé par une case native (Vuetify n'est pas monté ici). */
const switchStub = {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', !modelValue)" />'
};

function line(overrides: Partial<ProjectionLine>): ProjectionLine {
    return {
        publicId: 'l',
        label: 'L',
        amount: 10,
        isInflow: false,
        firstDate: '2027-01-01',
        recurrence: 'mensuel',
        intervalMonths: null,
        endDate: null,
        isEnabled: true,
        origin: 'manual',
        originPublicId: null,
        originLabel: null,
        sortOrder: 0,
        ...overrides
    };
}

/** Fiche dont le résultat vient du moteur front (même calcul que l'API). */
function detail(): ProjectionDetail {
    const lines = [
        line({
            publicId: 'sal',
            label: 'Salaire',
            amount: 5200,
            isInflow: true,
            firstDate: '2027-01-25',
            sortOrder: 0,
            origin: 'recurringIncome',
            originLabel: 'Salaire'
        }),
        line({ publicId: 'loy', label: 'Loyer', amount: 1850, firstDate: '2027-01-01', sortOrder: 1 }),
        line({
            publicId: 'dem',
            label: 'Déménagement',
            amount: 6000,
            recurrence: 'aucun',
            firstDate: '2027-02-10',
            sortOrder: 2,
            isEnabled: true
        })
    ];
    const result = computeProjection({
        startDate: '2027-01-01',
        horizonMonths: 3,
        startBalance: 1000,
        lines: lines.map((l) => ({ ...l, id: l.publicId }))
    });
    return {
        publicId: 'P1',
        name: 'Si je déménage',
        description: null,
        currency: 'CHF',
        startDate: '2027-01-01',
        horizonMonths: 3,
        endDate: result.endDate,
        isPast: false,
        startBalance: { source: 'manual', amount: 1000, capturedAt: null, accounts: [] },
        lines,
        result,
        createdAt: '2026-12-12T10:00:00Z',
        updatedAt: null
    };
}

describe('ProjectionDetailView', () => {
    it('affiche les mois, groupe les lignes et signale le passage sous zéro', () => {
        const p = detail();
        expect(p.result.firstNegativeDate).toBe('2027-01-01');
        const wrapper = mount(ProjectionDetailView, { props: { projection: p }, global: { stubs: { AppSwitch: switchStub } } });
        expect(wrapper.findAll('.pj-table tbody > tr').length).toBe(3);
        expect(wrapper.text()).toContain('projections.detail.inflows');
        expect(wrapper.text()).toContain('projections.detail.outflows');
        expect(wrapper.text()).toContain('projections.detail.negativeFrom');
        expect(wrapper.text()).toContain('projections.line.importedFrom');
        expect(wrapper.find('svg[role="img"]').exists()).toBe(true);
    });

    it('déplie les occurrences d’un mois au clic', async () => {
        const wrapper = mount(ProjectionDetailView, { props: { projection: detail() }, global: { stubs: { AppSwitch: switchStub } } });
        const toggle = wrapper.find('.pj-table__toggle');
        expect(toggle.attributes('aria-expanded')).toBe('false');
        await toggle.trigger('click');
        expect(toggle.attributes('aria-expanded')).toBe('true');
        expect(wrapper.findAll('.pj-occ__item').length).toBe(2);
    });

    it('relaie ajout, import, modification, duplication et suppression d’une ligne', async () => {
        const wrapper = mount(ProjectionDetailView, { props: { projection: detail() }, global: { stubs: { AppSwitch: switchStub } } });
        const head = wrapper.findAll('.pj-detail__line-actions button');
        await head[0].trigger('click');
        await head[1].trigger('click');
        const actions = wrapper.findAll('.pj-line__actions button');
        await actions[0].trigger('click');
        await actions[1].trigger('click');
        await actions[2].trigger('click');
        expect(wrapper.emitted('importLines')).toHaveLength(1);
        expect(wrapper.emitted('addLine')).toHaveLength(1);
        expect((wrapper.emitted('editLine')?.[0]?.[0] as ProjectionLine).publicId).toBe('sal');
        expect((wrapper.emitted('duplicateLine')?.[0]?.[0] as ProjectionLine).publicId).toBe('sal');
        expect((wrapper.emitted('deleteLine')?.[0]?.[0] as ProjectionLine).publicId).toBe('sal');
    });

    it('relaie l’interrupteur actif d’une ligne', async () => {
        const wrapper = mount(ProjectionDetailView, { props: { projection: detail() }, global: { stubs: { AppSwitch: switchStub } } });
        const toggle = wrapper.find('[data-test="toggle-loy"]');
        expect((toggle.element as HTMLInputElement).checked).toBe(true);
        await toggle.trigger('change');
        expect((wrapper.emitted('toggleLine')?.[0]?.[0] as ProjectionLine).publicId).toBe('loy');
    });

    it('propose de prendre le solde des comptes, ou de le reprendre', async () => {
        const manual = mount(ProjectionDetailView, { props: { projection: detail() }, global: { stubs: { AppSwitch: switchStub } } });
        const open = manual.find('[data-test="capture-open"]');
        expect(open.text()).toContain('projections.source.captureFirst');
        await open.trigger('click');
        expect(manual.emitted('captureBalance')).toHaveLength(1);

        const p = detail();
        p.startBalance = { source: 'accounts', amount: 1000, capturedAt: '2027-01-01T08:00:00Z', accounts: [] };
        const accounts = mount(ProjectionDetailView, { props: { projection: p }, global: { stubs: { AppSwitch: switchStub } } });
        expect(accounts.find('[data-test="capture-open"]').text()).toContain('projections.source.recapture');
    });

    it('passe d’un onglet à l’autre (mobile)', async () => {
        const wrapper = mount(ProjectionDetailView, { props: { projection: detail() }, global: { stubs: { AppSwitch: switchStub } } });
        expect(wrapper.find('.pj-detail').classes()).toContain('is-tab-result');
        await wrapper.find('[data-test="tab-lines"]').trigger('click');
        expect(wrapper.find('.pj-detail').classes()).toContain('is-tab-lines');
        expect(wrapper.find('[data-test="tab-lines"]').attributes('aria-pressed')).toBe('true');
    });
});

describe('ProjectionCard', () => {
    const summary: ProjectionSummary = {
        publicId: 'P1',
        name: 'Avec le 13e',
        description: null,
        currency: 'CHF',
        startDate: '2027-01-01',
        horizonMonths: 6,
        endDate: '2027-06-30',
        isPast: false,
        startBalance: 4250,
        startBalanceSource: 'accounts',
        finalBalance: 13163.35,
        lowestBalance: 1980,
        lowestDate: '2027-01-05',
        firstNegativeDate: null,
        lineCount: 4,
        monthEndBalances: [7180, 10110, 13040, 11330, 12245, 13163.35],
        createdAt: '2026-12-12T10:00:00Z',
        updatedAt: null
    };

    it('montre la durée, les soldes et une mini-courbe', () => {
        const wrapper = mount(ProjectionCard, { props: { projection: summary } });
        expect(wrapper.text()).toContain('Avec le 13e');
        expect(wrapper.text()).toContain('projections.card.span');
        expect(wrapper.find('.pj-card__spark-line').attributes('d')).toMatch(/^M/);
        expect(wrapper.find('.pj-card__spark-zero').exists()).toBe(false);
    });

    it('signale le passage sous zéro et ouvre la fiche', async () => {
        const wrapper = mount(ProjectionCard, {
            props: { projection: { ...summary, lowestBalance: -200, firstNegativeDate: '2027-03-01', monthEndBalances: [500, -200, 300] } }
        });
        expect(wrapper.find('.pj-card__head').classes()).toContain('is-danger');
        expect(wrapper.find('.pj-card__spark-zero').exists()).toBe(true);
        await wrapper.find('.su-card-open').trigger('click');
        expect(wrapper.emitted('open')).toHaveLength(1);
    });
});
