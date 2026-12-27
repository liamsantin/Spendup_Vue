import { describe, expect, it } from 'vitest';
import {
    buildRulePayload,
    emptyRuleFormFields,
    matchesRuleSearch,
    ruleFormFromSeed,
    ruleToFormFields,
    suggestLabelPattern,
    type RuleFormFields
} from '@/features/categorization-rules/payload';
import type { CategorizationRule } from '@/features/categorization-rules/types';

function fields(patch: Partial<RuleFormFields>): RuleFormFields {
    return { ...emptyRuleFormFields(), name: 'Migros', labelContains: 'migros', categoryPublicId: 'cat-1', ...patch };
}

const rule: CategorizationRule = {
    publicId: 'r1',
    name: 'Pharmacie',
    labelContains: 'pharmacie',
    minAmount: 10,
    maxAmount: null,
    sens: 'debit',
    categoryPublicId: null,
    tierPublicId: 'tier-1',
    taxNature: 'medicalExpense',
    priority: 5,
    isActive: false,
    createdAt: '2026-12-04T10:00:00Z',
    updatedAt: '2026-12-04T10:00:00Z'
};

describe('buildRulePayload', () => {
    it('normalise la saisie et convertit montants et priorité', () => {
        const built = buildRulePayload(fields({ name: ' Migros ', labelContains: ' migros ', minAmount: "1'000,5", priority: '' }));
        expect(built).toEqual({
            ok: true,
            payload: {
                name: 'Migros',
                labelContains: 'migros',
                minAmount: 1000.5,
                maxAmount: null,
                sens: 'tous',
                categoryPublicId: 'cat-1',
                tierPublicId: null,
                taxNature: null,
                priority: 0,
                isActive: true
            }
        });
    });

    it('règle du foyer : annoncée à la création seulement', () => {
        expect(buildRulePayload(fields({ family: true }), { create: true })).toMatchObject({ ok: true, payload: { family: true } });
        expect(buildRulePayload(fields({}), { create: true })).not.toHaveProperty('payload.family');
        expect(ruleToFormFields({ ...rule, isFamily: true }).family).toBe(true);
        expect(buildRulePayload(ruleToFormFields({ ...rule, isFamily: true }))).not.toHaveProperty('payload.family');
        const seed = { label: 'Régie', type: 'depense', categoryPublicId: 'c', tierPublicId: null };
        expect(ruleFormFromSeed({ ...seed, family: true }).family).toBe(true);
        expect(ruleFormFromSeed(seed).family).toBe(false);
    });

    it('refuse une saisie incomplète ou incohérente', () => {
        expect(buildRulePayload(fields({ name: ' ' }))).toMatchObject({ ok: false, code: 'nameRequired' });
        expect(buildRulePayload(fields({ labelContains: ' - ! ' }))).toMatchObject({ ok: false, code: 'labelRequired' });
        expect(buildRulePayload(fields({ minAmount: 'abc' }))).toMatchObject({ ok: false, code: 'amountInvalid', field: 'minAmount' });
        expect(buildRulePayload(fields({ minAmount: '50', maxAmount: '10' }))).toMatchObject({ ok: false, code: 'amountOrder' });
        expect(buildRulePayload(fields({ priority: '1001' }))).toMatchObject({ ok: false, code: 'priorityInvalid' });
        expect(buildRulePayload(fields({ categoryPublicId: '' }))).toMatchObject({ ok: false, code: 'actionRequired' });
        expect(buildRulePayload(fields({ categoryPublicId: '', taxNature: 'donation' }))).toMatchObject({ ok: true });
    });

    it('relit une règle existante sans perte', () => {
        const built = buildRulePayload(ruleToFormFields(rule));
        expect(built).toMatchObject({ ok: true, payload: { minAmount: 10, maxAmount: null, sens: 'debit', priority: 5, isActive: false } });
    });
});

describe('règle depuis une transaction', () => {
    it('garde les mots significatifs du libellé', () => {
        expect(suggestLabelPattern('MIGROS GENEVE 1201 CARTE 1234')).toBe('MIGROS');
        expect(suggestLabelPattern('SBB CFF 12.07.2026')).toBe('SBB CFF');
        expect(suggestLabelPattern('12.07 4421')).toBe('');
    });

    it('déduit le sens du type et reprend catégorie et tier', () => {
        expect(ruleFormFromSeed({ label: 'Pharmacie du Lac', type: 'depense', categoryPublicId: 'c', tierPublicId: 't' })).toMatchObject({
            name: 'Pharmacie',
            labelContains: 'Pharmacie',
            sens: 'debit',
            categoryPublicId: 'c',
            tierPublicId: 't'
        });
        expect(ruleFormFromSeed({ label: 'Salaire ACME', type: 'revenu', categoryPublicId: null, tierPublicId: null }).sens).toBe('credit');
    });
});

describe('matchesRuleSearch', () => {
    it('cherche dans le nom et le texte, accents ignorés', () => {
        expect(matchesRuleSearch(rule, 'PHARMA')).toBe(true);
        expect(matchesRuleSearch({ ...rule, name: 'Santé' }, 'sante')).toBe(true);
        expect(matchesRuleSearch(rule, 'coop')).toBe(false);
    });
});
