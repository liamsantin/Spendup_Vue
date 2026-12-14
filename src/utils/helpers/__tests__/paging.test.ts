import { describe, expect, it, vi } from 'vitest';
import { readAllPages } from '@/utils/helpers/paging';

describe('readAllPages', () => {
    it('lit les pages jusqu’au total annoncé', async () => {
        const fetchPage = vi.fn(async (page: number) => ({ items: page < 3 ? [page * 10, page * 10 + 1] : [30], totalCount: 5 }));
        await expect(readAllPages(fetchPage)).resolves.toEqual([10, 11, 20, 21, 30]);
        expect(fetchPage).toHaveBeenCalledTimes(3);
    });

    it('s’arrête sur une page vide et respecte le garde-fou', async () => {
        await expect(readAllPages(async () => ({ items: [], totalCount: 99 }))).resolves.toEqual([]);
        const endless = vi.fn(async () => ({ items: [1], totalCount: 1000 }));
        await expect(readAllPages(endless, 4)).resolves.toHaveLength(4);
    });
});
