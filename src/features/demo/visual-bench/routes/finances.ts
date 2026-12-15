import type { BenchRoute } from '../index';
import type { AccountBalanceSnapshot, CreateBalanceSnapshotPayload } from '@/features/accounts/types';
import { DEMO_USER_PUBLIC_ID } from '@/features/demo/user';

/**
 * Banc visuel — réponses simulées des appels verrouillés par la démo (zone « finances »). Données fixes.
 *
 * Relevés de solde : la démo liste un historique vide et verrouille l'ajout. Le banc accepte l'ajout et
 * renvoie le relevé saisi (solde, date et note du formulaire, date figée par l'horloge du banc) : la fiche
 * compte montre alors la synthèse et l'historique. L'identifiant dérive du jour et du solde, sans hasard.
 */
function createdSnapshot(accountPublicId: string, body: unknown): AccountBalanceSnapshot {
    const payload = body as CreateBalanceSnapshotPayload;
    const day = payload.snapshotAt.slice(0, 10).replace(/-/g, '');
    return {
        publicId: `SNP${day}${Math.round(Math.abs(payload.balance) * 100)}`,
        accountPublicId,
        balance: payload.balance,
        snapshotAt: payload.snapshotAt,
        source: 'manual',
        note: payload.note?.trim() ? payload.note.trim() : null,
        createdAt: payload.snapshotAt,
        updatedAt: null,
        createdByUserPublicId: DEMO_USER_PUBLIC_ID,
        createdByDisplayName: 'Sacha Démo',
        createdByPhotoUrl: null,
        computedBalance: null
    };
}

export const routes: BenchRoute[] = [
    {
        method: 'POST',
        pattern: '/api/accounts/:accountPublicId/balance-snapshots',
        respond: (params, _query, body) => createdSnapshot(params.accountPublicId, body)
    }
];
