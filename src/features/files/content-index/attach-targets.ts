/**
 * Rattacher un document reconnu à un élément qui existe déjà (lot 4, phase 7) : opération, charge récurrente, compte,
 * dette ou déclaration d'impôt. Les éléments proposés viennent des listes habituelles ; le lien passe par l'endpoint
 * de justificatifs de chaque élément. Rien n'est lié sans clic.
 */
import { entityFilesApi } from '@/features/attachments/api';
import { formatAmountNumber } from '@/features/accounts/format';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import type { Account, AccountType } from '@/features/accounts/types';
import { liabilitiesApi } from '@/features/liabilities/api';
import type { DocumentGuess } from '@/features/ocr/classify';
import { recurringExpensesApi } from '@/features/recurring-payments/api';
import { taxApi } from '@/features/tax/api';
import { transactionsApi } from '@/features/transactions/api';
import type { DocumentTarget } from '@/features/files/content-index/destinations';

export interface AttachCandidate {
    publicId: string;
    label: string;
    /** Date, montant ou année, pour distinguer deux éléments de même nom. */
    hint: string | null;
}

export interface AttachTarget {
    /** Éléments proposés, les plus probables en premier. */
    candidates(guess: Pick<DocumentGuess, 'date'>): Promise<AttachCandidate[]>;
    attach(publicId: string, filePublicId: string): Promise<void>;
}

/** Au plus autant d'éléments proposés : au-delà, l'écran de l'élément reste le bon chemin. */
export const ATTACH_CANDIDATES_MAX = 50;

/** Opérations proposées autour de la date du document : payée un peu avant ou jusqu'à deux mois après. */
const TRANSACTION_DAYS_BEFORE = 15;
const TRANSACTION_DAYS_AFTER = 60;

export function shiftYmd(ymd: string, days: number): string {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function amountHint(amount: number | null, currency: string): string | null {
    return amount == null ? null : `${formatAmountNumber(amount)} ${currency}`;
}

const transactionTarget: AttachTarget = {
    async candidates({ date }) {
        const range = date ? { from: shiftYmd(date, -TRANSACTION_DAYS_BEFORE), to: shiftYmd(date, TRANSACTION_DAYS_AFTER) } : {};
        const result = await transactionsApi.list({ ...range, pageSize: ATTACH_CANDIDATES_MAX });
        return (result.items ?? []).map((tx) => ({
            publicId: tx.publicId,
            label: tx.label,
            hint: [tx.operationDate, amountHint(tx.amount, tx.currency)].filter(Boolean).join(' · ')
        }));
    },
    async attach(publicId, filePublicId) {
        await transactionsApi.attachFile(publicId, filePublicId);
    }
};

const recurringTarget: AttachTarget = {
    async candidates() {
        const result = await recurringExpensesApi.list({ isActive: true, pageSize: ATTACH_CANDIDATES_MAX });
        return (result.items ?? []).map((item) => ({
            publicId: item.publicId,
            label: item.name,
            hint: amountHint(item.plannedAmount, item.currency)
        }));
    },
    async attach(publicId, filePublicId) {
        await recurringExpensesApi.attachFile(publicId, filePublicId);
    }
};

/** Comptes possédés, ceux des types attendus en premier. */
function accountTarget(preferred: readonly AccountType[]): AttachTarget {
    return {
        async candidates() {
            const store = useAccountsStore();
            await store.loadAccounts();
            const owned = (store.accounts as Account[]).filter((account) => account.isOwned);
            const rank = (account: Account) => (preferred.includes(account.type) ? 0 : 1);
            return [...owned]
                .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
                .slice(0, ATTACH_CANDIDATES_MAX)
                .map((account) => ({ publicId: account.publicId, label: account.name, hint: account.currency }));
        },
        async attach(publicId, filePublicId) {
            await entityFilesApi.attach('account', publicId, filePublicId);
        }
    };
}

const liabilityTarget: AttachTarget = {
    async candidates() {
        const result = await liabilitiesApi.list();
        return (result.items ?? []).slice(0, ATTACH_CANDIDATES_MAX).map((item) => ({
            publicId: item.publicId,
            label: item.name,
            hint: item.lenderTierName
        }));
    },
    async attach(publicId, filePublicId) {
        await entityFilesApi.attach('liability', publicId, filePublicId);
    }
};

/**
 * Déclarations encore ouvertes ; celle de l'année du document, puis de l'année d'avant (une attestation de l'année N
 * arrive en N+1), en premier. Le document va dans les pièces de la déclaration, sans ligne.
 */
const taxTarget: AttachTarget = {
    async candidates({ date }) {
        const result = await taxApi.list();
        const year = date ? Number(date.slice(0, 4)) : null;
        const rank = (itemYear: number) => (year == null ? 0 : itemYear === year - 1 ? 0 : itemYear === year ? 1 : 2);
        return (result.items ?? [])
            .filter((item) => !item.locked)
            .sort((a, b) => rank(a.year) - rank(b.year) || b.year - a.year)
            .slice(0, ATTACH_CANDIDATES_MAX)
            .map((item) => ({ publicId: item.publicId, label: item.name || String(item.year), hint: `${item.year} · ${item.canton}` }));
    },
    async attach(publicId, filePublicId) {
        await taxApi.attachDocument(publicId, filePublicId, null);
    }
};

export const ATTACH_TARGETS: Record<DocumentTarget, AttachTarget> = {
    transaction: transactionTarget,
    recurring: recurringTarget,
    import: accountTarget(['courant', 'epargne', 'credit']),
    investment: accountTarget(['investissement', 'crypto']),
    liability: liabilityTarget,
    retirement: taxTarget,
    tax: taxTarget
};
