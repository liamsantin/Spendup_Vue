import { beforeEach, describe, expect, it } from 'vitest';
import type { CategorizationRule } from '@/features/categorization-rules/types';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import type { Tag } from '@/features/tags/types';

const refused = (status: number) => expect.objectContaining({ status });

beforeEach(() => resetDemoDb());

describe('tags de la démo', () => {
    it('se créent, se renomment et se suppriment, sans deux fois le même nom', () => {
        const tag = handleDemoRequest('POST', '/api/tags', { name: ' Été ', color: '#112233' }) as Tag;
        expect(tag).toMatchObject({ name: 'Été', color: '#112233', transactionCount: 0 });
        expect(() => handleDemoRequest('POST', '/api/tags', { name: 'été' })).toThrow(refused(400));
        expect(() => handleDemoRequest('POST', '/api/tags', { name: ' ' })).toThrow(refused(400));

        handleDemoRequest('PUT', `/api/tags/${tag.publicId}`, { name: 'Hiver', color: null });
        expect(demoDb().tags.at(-1)).toMatchObject({ name: 'Hiver', color: null });

        handleDemoRequest('DELETE', `/api/tags/${tag.publicId}`);
        expect(demoDb().tags.some((item) => item.publicId === tag.publicId)).toBe(false);
        expect(() => handleDemoRequest('DELETE', `/api/tags/${tag.publicId}`)).toThrow(refused(404));
    });

    it('un tag supprimé quitte ses transactions', () => {
        const used = () => demoDb().transactions.flatMap((item) => item.tagPublicIds);
        const [publicId] = used();
        handleDemoRequest('DELETE', `/api/tags/${publicId}`);
        expect(used()).not.toContain(publicId);
    });
});

describe('règles de la démo', () => {
    it('une valeur absente est gardée, une valeur vide est retirée', () => {
        const category = demoDb().categories[0].publicId;
        const rule = handleDemoRequest('POST', '/api/categorization-rules', {
            name: 'Kiosque',
            labelContains: 'KIOSQUE',
            categoryPublicId: category,
            minAmount: 2
        }) as CategorizationRule;
        const url = `/api/categorization-rules/${rule.publicId}`;

        handleDemoRequest('PUT', url, { name: 'Kiosques' });
        expect(demoDb().categorizationRules.at(-1)).toMatchObject({ name: 'Kiosques', categoryPublicId: category, minAmount: 2 });
        handleDemoRequest('PUT', url, { minAmount: null });
        expect(demoDb().categorizationRules.at(-1)).toMatchObject({ categoryPublicId: category, minAmount: null });
    });
});
