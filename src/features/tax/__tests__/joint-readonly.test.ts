import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createTestPinia } from '@/test/pinia';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, te: () => false, locale: ref('fr') })
}));
vi.mock('vue-router', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-router')>()),
    useRoute: () => ({ path: '/app/planning/impots/R1', params: { publicId: 'R1' }, query: {} }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() })
}));

const joint = { status: 'frozen' as string | null, partner: 'PARTNER', locked: true };
const declaration = () => ({
    publicId: 'R1',
    year: 2025,
    canton: 'VD',
    couple: true,
    status: joint.locked ? 'deposee' : 'enCours',
    locked: joint.locked,
    submissionDate: joint.locked ? '2026-03-01' : null,
    taxationMode: 'ordinaire',
    joint: joint.status,
    partnerPublicId: joint.partner,
    person1: {},
    person2: {},
    checklist: [{ code: 'c1', label: 'Certificat', required: true, received: false }],
    documents: [
        { publicId: 'D1', filePublicId: 'F1', fileName: 'salaire.pdf', lineCode: null, label: 'Salaire' },
        { publicId: 'D2', filePublicId: '', fileName: 'Prime', lineCode: null, label: 'Prime' }
    ],
    corrections: [],
    gaps: [],
    subtotals: [],
    entries: [{ publicId: 'E1', kind: 'child', person: '1', title: 'Léa', detail: null, amount: null, secondaryAmount: null }],
    sections: [
        {
            code: 'income',
            label: 'Revenus',
            lines: [
                {
                    code: 'income.employed',
                    label: 'Salaire',
                    splitsCompetence: false,
                    values: [{ person: '1', competence: 'both', amount: 5 }]
                }
            ]
        }
    ]
});
vi.mock('@/features/tax/api', () => ({
    taxApi: new Proxy({} as Record<string, unknown>, {
        get: (_target, name) => {
            if (name === 'get') return async () => declaration();
            if (name === 'installments')
                return async () => ({
                    items: [
                        {
                            publicId: 'I1',
                            competence: 'cantonal',
                            dueDate: '2026-04-30',
                            amount: 100,
                            paidAmount: 0,
                            status: 'planned',
                            transactions: []
                        }
                    ],
                    planned: 100,
                    paid: 0,
                    remaining: 100
                });
            if (name === 'assessments') return async () => ({ items: [], status: 'deposee', settleSuggested: false });
            if (name === 'installmentCandidates') return async () => [];
            return async () => ({ items: [] });
        }
    })
}));
vi.mock('@/utils/helpers/fetch-helpers', () => ({
    fetchWrapper: { get: vi.fn().mockResolvedValue({ items: [] }), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));

import { useAuthStore } from '@/features/auth';
import type { Me } from '@/features/auth/types';
import AppTaxPage from '@/views/app/analyses/AppTaxPage.vue';
import { canRemoveJoint, isJointReadonly } from '@/features/tax/joint';

async function open(me: string) {
    useAuthStore().user = { userPublicId: me } as Me;
    const wrapper = mount(AppTaxPage, {
        global: {
            stubs: {
                AppPageShell: { template: '<div><slot name="tabs" /><div class="page"><slot name="actions" /><slot /></div></div>' },
                AppMenu: { template: '<div><slot name="activator" :props="{}" /><slot /></div>' },
                AppModalBase: true,
                AppConfirmationModal: true,
                TransactionFilePreviewModal: {
                    props: ['modelValue', 'file'],
                    template: '<i v-if="modelValue" class="viewer">{{ file.publicId }}</i>'
                }
            }
        }
    });
    await flushPromises();
    return wrapper;
}

/** Libellés des boutons proposés, toutes étapes confondues (hors navigation entre étapes). */
async function actions(me: string) {
    const wrapper = await open(me);
    const fields = wrapper.findAll('.tax-form input, .tax-form textarea').length;
    const frozen = wrapper.findAll('.tax-form :is(input, textarea):is([readonly], [disabled])').length;
    const seen = new Set<string>(fields === frozen ? ['(champs figés)'] : []);
    const steps = wrapper.findAll('.tax-steps button').length;
    for (let index = 0; index < steps; index++) {
        await wrapper.findAll('.tax-steps button')[index].trigger('click');
        await flushPromises();
        for (const button of wrapper.findAll('.page button.su-btn, .page .tax-actions-menu button'))
            if (button.text()) seen.add(button.text());
    }
    return [...seen];
}

describe('déclaration commune en lecture seule', () => {
    beforeEach(() => {
        createTestPinia();
        vi.stubGlobal(
            'ResizeObserver',
            class {
                observe() {}
                unobserve() {}
                disconnect() {}
            }
        );
        Element.prototype.scrollIntoView = () => undefined;
    });

    it('figée : ni correction, ni annulation du dépôt, ni fiche, pièce, tranche, décision ou suppression', async () => {
        Object.assign(joint, { status: 'frozen', locked: true });
        expect(await actions('OPENER')).toEqual(['(champs figés)', 'taxPage.back', 'taxPage.actions.export']);
    });

    it.each(['pending', 'accepted', 'frozen'])(
        '%s : l’autre adulte ouvre une pièce ; sans fichier, il n’en reste que le nom',
        async (status) => {
            Object.assign(joint, { status, locked: false });
            const wrapper = await open('PARTNER');
            const pieces = wrapper.findAll('[data-test="tax-document-open"]');
            expect(pieces.map((piece) => piece.text())).toEqual(['salaire.pdf']);
            expect(wrapper.text()).toContain('taxPage.documentGone');
            await pieces[0].trigger('click');
            expect(wrapper.find('.viewer').text()).toBe('F1');
        }
    );

    it('en attente de ma réponse : seulement accepter ou refuser', async () => {
        Object.assign(joint, { status: 'pending', locked: false });
        expect(await actions('PARTNER')).toEqual([
            '(champs figés)',
            'taxPage.back',
            'taxPage.actions.export',
            'taxPage.joint.accept',
            'taxPage.joint.refuse'
        ]);
    });

    it('acceptée : tout reste proposé, la suppression à celui qui l’a ouverte', async () => {
        Object.assign(joint, { status: 'accepted', locked: true });
        const offered = await actions('OPENER');
        expect(offered).not.toContain('(champs figés)');
        expect(offered).toEqual(
            expect.arrayContaining([
                'taxPage.actions.unfile',
                'taxPage.actions.correct',
                'taxPage.installments.add',
                'taxPage.actions.delete'
            ])
        );
        expect(isJointReadonly('accepted', 'PARTNER', 'PARTNER')).toBe(false);
        expect(canRemoveJoint('accepted', 'PARTNER', 'PARTNER')).toBe(false);
        expect(canRemoveJoint(null, null, 'OPENER')).toBe(true);
    });
});
