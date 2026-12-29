import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import type {
    Account,
    AccountBalanceSnapshot,
    AccountBalanceSnapshotsListResult,
    AccountShare,
    AccountsListResult,
    AccountSharesListResult,
    CreateAccountPayload,
    CreateBalanceSnapshotPayload,
    IncomingAccountSharesResult,
    InviteAccountSharePayload,
    ListBalanceSnapshotsQuery,
    PointTransactionsPayload,
    Reconciliation,
    ReconciliationSummary,
    UpdateAccountPayload,
    UpdateAccountShareRolePayload,
    UpdateBalanceSnapshotPayload
} from '@/features/accounts/types';

/** Relevé de solde `snapshotPublicId` du compte ; `suffix` : pointage, verrou, query. */
function snapshotPath(accountPublicId: string, snapshotPublicId: string, suffix = ''): string {
    return `/api/accounts/${encodeURIComponent(accountPublicId)}/balance-snapshots/${encodeURIComponent(snapshotPublicId)}${suffix}`;
}

export const accountsApi = {
    list() {
        return fetchWrapper.get('/api/accounts') as Promise<AccountsListResult>;
    },

    get(publicId: string) {
        return fetchWrapper.get(`/api/accounts/${encodeURIComponent(publicId)}`) as Promise<Account>;
    },

    create(body: CreateAccountPayload) {
        return fetchWrapper.post('/api/accounts', body) as Promise<Account>;
    },

    update(publicId: string, body: UpdateAccountPayload) {
        return fetchWrapper.put(`/api/accounts/${encodeURIComponent(publicId)}`, body) as Promise<Account>;
    },

    /**
     * Met un compte personnel en commun. `recurrences` convertit ou détache chaque récurrence qui le retient ; `opened` porte les
     * champs du Coffre déchiffrés (`openForFamily`).
     */
    moveToFamily(
        publicId: string,
        recurrences: { publicId: string; action: 'convertir' | 'detacher' }[] = [],
        opened: { iban?: string; accountNumber?: string } = {}
    ) {
        const fields = { ...(recurrences.length ? { recurrences } : {}), ...opened };
        const body = Object.keys(fields).length ? fields : undefined;
        return fetchWrapper.post(`/api/accounts/${encodeURIComponent(publicId)}/family`, body) as Promise<Account>;
    },

    setPrimary(publicId: string) {
        return fetchWrapper.post(`/api/accounts/${encodeURIComponent(publicId)}/primary`) as Promise<Account>;
    },

    archive(publicId: string, undoId?: string) {
        return fetchWrapper.post(`/api/accounts/${encodeURIComponent(publicId)}/archive`, undefined, { undoId }) as Promise<Account>;
    },

    restore(publicId: string, undoId?: string) {
        return fetchWrapper.post(`/api/accounts/${encodeURIComponent(publicId)}/restore`, undefined, { undoId }) as Promise<Account>;
    },

    remove(publicId: string) {
        return fetchWrapper.delete(`/api/accounts/${encodeURIComponent(publicId)}`) as Promise<void>;
    },

    listShares(accountPublicId: string) {
        return fetchWrapper.get(`/api/accounts/${encodeURIComponent(accountPublicId)}/shares`) as Promise<AccountSharesListResult>;
    },

    inviteShare(accountPublicId: string, body: InviteAccountSharePayload) {
        return fetchWrapper.post(`/api/accounts/${encodeURIComponent(accountPublicId)}/shares`, body) as Promise<AccountShare>;
    },

    updateShareRole(accountPublicId: string, userPublicId: string, body: UpdateAccountShareRolePayload) {
        return fetchWrapper.put(
            `/api/accounts/${encodeURIComponent(accountPublicId)}/shares/${encodeURIComponent(userPublicId)}`,
            body
        ) as Promise<AccountShare>;
    },

    revokeShare(accountPublicId: string, userPublicId: string) {
        return fetchWrapper.delete(
            `/api/accounts/${encodeURIComponent(accountPublicId)}/shares/${encodeURIComponent(userPublicId)}`
        ) as Promise<void>;
    },

    leaveShare(accountPublicId: string) {
        return fetchWrapper.post(`/api/accounts/${encodeURIComponent(accountPublicId)}/shares/leave`) as Promise<void>;
    },

    listIncomingShares() {
        return fetchWrapper.get('/api/accounts/shares/incoming') as Promise<IncomingAccountSharesResult>;
    },

    acceptShare(sharePublicId: string) {
        return fetchWrapper.post(`/api/accounts/shares/${encodeURIComponent(sharePublicId)}/accept`) as Promise<AccountShare>;
    },

    refuseShare(sharePublicId: string) {
        return fetchWrapper.post(`/api/accounts/shares/${encodeURIComponent(sharePublicId)}/refuse`) as Promise<void>;
    },

    listBalanceSnapshots(accountPublicId: string, query: ListBalanceSnapshotsQuery = {}) {
        const page = query.page ?? 1;
        const pageSize = Math.min(query.pageSize ?? 50, 200);
        const params = new URLSearchParams({
            page: String(page),
            pageSize: String(pageSize)
        });
        return fetchWrapper.get(
            `/api/accounts/${encodeURIComponent(accountPublicId)}/balance-snapshots?${params}`
        ) as Promise<AccountBalanceSnapshotsListResult>;
    },

    createBalanceSnapshot(accountPublicId: string, body: CreateBalanceSnapshotPayload) {
        return fetchWrapper.post(
            `/api/accounts/${encodeURIComponent(accountPublicId)}/balance-snapshots`,
            body
        ) as Promise<AccountBalanceSnapshot>;
    },

    updateBalanceSnapshot(accountPublicId: string, snapshotPublicId: string, body: UpdateBalanceSnapshotPayload) {
        return fetchWrapper.put(snapshotPath(accountPublicId, snapshotPublicId), body) as Promise<AccountBalanceSnapshot>;
    },

    /** `unlockPeriod` confirme la suppression d'un relevé qui ferme ou ouvre une période verrouillée. */
    deleteBalanceSnapshot(accountPublicId: string, snapshotPublicId: string, unlockPeriod = false) {
        return fetchWrapper.delete(
            snapshotPath(accountPublicId, snapshotPublicId, unlockPeriod ? '?unlockPeriod=true' : '')
        ) as Promise<void>;
    },

    /** Opérations entre ce relevé et le précédent, pointées ou non. */
    getReconciliation(accountPublicId: string, snapshotPublicId: string, page: number, pageSize: number) {
        return fetchWrapper.get(
            snapshotPath(accountPublicId, snapshotPublicId, `/reconciliation?page=${page}&pageSize=${pageSize}`)
        ) as Promise<Reconciliation>;
    },

    pointTransactions(accountPublicId: string, snapshotPublicId: string, body: PointTransactionsPayload) {
        return fetchWrapper.put(
            snapshotPath(accountPublicId, snapshotPublicId, '/reconciliation/points'),
            body
        ) as Promise<ReconciliationSummary>;
    },

    lockReconciliation(accountPublicId: string, snapshotPublicId: string) {
        return fetchWrapper.post(snapshotPath(accountPublicId, snapshotPublicId, '/reconciliation/lock')) as Promise<ReconciliationSummary>;
    },

    unlockReconciliation(accountPublicId: string, snapshotPublicId: string) {
        return fetchWrapper.delete(
            snapshotPath(accountPublicId, snapshotPublicId, '/reconciliation/lock')
        ) as Promise<ReconciliationSummary>;
    }
};
