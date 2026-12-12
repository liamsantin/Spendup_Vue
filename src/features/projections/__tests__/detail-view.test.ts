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
        const wrapper = mount(ProjectionDetailView, { props: { projection: p } });
        expect(wrapper.findAll('.pj-table tbody > tr').length).toBe(3);
        expect(wrapper.text()).toContain('projections.detail.inflows');
        expect(wrapper.text()).toContain('projections.detail.outflows');
        expect(wrapper.text()).toContain('projections.detail.negativeFrom');
        expect(wrapper.text()).toContain('projections.line.importedFrom');
        expect(wrapper.find('svg[role="img"]').exists()).toBe(true);
    });

    it('déplie les occurrences d’un mois au clic', async () => {
        const wrapper = mount(ProjectionDetailView, { props: { projection: detail() } });
        const toggle = wrapper.find('.pj-table__toggle');
        expect(toggle.attributes('aria-expanded')).toBe('false');
        await toggle.trigger('click');
        expect(toggle.attributes('aria-expanded')).toBe('true');
        expect(wrapper.findAll('.pj-occ__item').length).toBe(2);
    });

    it('relaie ajout, modification et suppression d’une ligne', async () => {
        const wrapper = mount(ProjectionDetailView, { props: { projection: detail() } });
        await wrapper.find('.su-section__head .su-btn').trigger('click');
        const actions = wrapper.findAll('.pj-line__actions button');
        await actions[0].trigger('click');
        await actions[1].trigger('click');
        expect(wrapper.emitted('addLine')).toHaveLength(1);
        expect((wrapper.emitted('editLine')?.[0]?.[0] as ProjectionLine).publicId).toBe('sal');
        expect((wrapper.emitted('deleteLine')?.[0]?.[0] as ProjectionLine).publicId).toBe('sal');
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
