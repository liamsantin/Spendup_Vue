import { describe, expect, it } from 'vitest';
import { dueSoonContracts } from '@/features/contracts/dashboard';
import type { Contract } from '@/features/contracts/types';

const contract = (publicId: string, status: Contract['status'], daysToDeadline: number | null) =>
    ({
        publicId,
        name: publicId,
        status,
        daysToDeadline,
        cancellationDeadline: daysToDeadline === null ? null : '2026-08-01'
    }) as Contract;

describe('dueSoonContracts', () => {
    it('garde les contrats actifs à résilier dans les 30 jours, le plus proche d’abord', () => {
        const items = [
            contract('loin', 'active', 31),
            contract('bientot', 'active', 12),
            contract('demain', 'active', 1),
            contract('limite', 'active', 30),
            contract('sans-date', 'active', null),
            contract('suspendu', 'suspendu', 3),
            contract('resilie', 'resilie', 3)
        ];
        expect(dueSoonContracts(items).map((c) => c.publicId)).toEqual(['demain', 'bientot', 'limite']);
    });

    it('limite le nombre de lignes', () => {
        const items = Array.from({ length: 8 }, (_, i) => contract(`c${i}`, 'active', i));
        expect(dueSoonContracts(items)).toHaveLength(5);
    });
});
