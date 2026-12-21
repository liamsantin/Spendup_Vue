import type { BenchRoute } from '../index';
import type {
    Account,
    AccountBalanceSnapshot,
    AccountBank,
    AccountShare,
    AccountSharesListResult,
    AccountsListResult,
    CreateBalanceSnapshotPayload,
    IncomingAccountShare,
    IncomingAccountSharesResult
} from '@/features/accounts/types';
import type { AttachmentFilesResult } from '@/features/attachments/api';
import { handleDemoRequest } from '@/features/demo/handle';
import { DEMO_USER_PUBLIC_ID } from '@/features/demo/user';
import type { Import, ImportLineRecurringDue } from '@/features/imports/types';
import type { TransactionFile } from '@/features/transactions/types';
import { AppError } from '@/utils/errors/app-error';

/**
 * Banc visuel — réponses simulées de la zone « finances ». Données fixes (aucune date du jour, aucun hasard).
 *
 * Relevés de solde : la démo liste un historique vide et verrouille l'ajout. Le banc accepte l'ajout et
 * renvoie le relevé saisi (solde, date et note du formulaire, date figée par l'horloge du banc) : la fiche
 * compte montre alors la synthèse et l'historique. L'identifiant dérive du jour et du solde, sans hasard.
 *
 * Jeux de données (`replaces`, actifs seulement avec `test.use({ benchData: [...] })`) : la démo répond 200 avec
 * des listes vides pour les partages ; ces jeux remplissent les écrans correspondants.
 * - `finances-invitations` : invitations de partage reçues (onglet Invitations des comptes) ;
 * - `finances-partages` : partages d'un compte de Sacha (onglet Partage de la fiche) ;
 * - `finances-comptes-partages` : comptes partagés avec Sacha, compte commun du foyer et compte archivé, en plus
 *   des quatre comptes de la démo (liste et fiches) ;
 * - `finances-justificatifs` : justificatifs d'un compte et d'un revenu récurrent (la démo n'a aucun fichier) ;
 * - `finances-suppression-impossible` : suppression d'un compte refusée comme par l'API pour un compte qui a des
 *   mouvements (400), d'où la modale « Suppression impossible » ; rien n'est supprimé ;
 * - `finances-echeances-import` : échéances récurrentes candidates d'une ligne d'import (la démo n'en propose aucune) ;
 * - `finances-import-classeur` : l'import du relevé d'exemple lu comme un classeur Excel à deux feuilles (la démo
 *   n'accepte que le CSV), d'où la liste « Feuille » de la vue « Colonnes ».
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

/** Invitations reçues : éditeur, lecteur avec champs masqués, lecteur sans champ masqué (amis de la démo). */
const INCOMING_SHARES: IncomingAccountShare[] = [
    {
        publicId: 'SHRIN01',
        accountPublicId: 'ACCMRC1',
        accountName: 'Compte vacances',
        accountType: 'courant',
        currency: 'CHF',
        ownerPublicId: 'FRDMARC',
        ownerDisplayName: 'Marc Engel',
        ownerPhotoUrl: '/avatar/user-1',
        role: 'pending',
        invitedRole: 'editor',
        hiddenFields: [],
        createdAt: '2026-12-11T17:20:00.000Z'
    },
    {
        publicId: 'SHRIN02',
        accountPublicId: 'ACCCHL1',
        accountName: 'Épargne colocation',
        accountType: 'epargne',
        currency: 'CHF',
        ownerPublicId: 'FRDCHLO',
        ownerDisplayName: 'Chloé Nguyen',
        ownerPhotoUrl: '/avatar/user-2',
        role: 'pending',
        invitedRole: 'viewer',
        hiddenFields: ['iban', 'accountNumber'],
        createdAt: '2026-12-03T08:45:00.000Z'
    },
    {
        publicId: 'SHRIN03',
        accountPublicId: 'ACCADM1',
        accountName: 'Portefeuille titres',
        accountType: 'investissement',
        currency: 'EUR',
        ownerPublicId: 'FRDADAM',
        ownerDisplayName: 'Adam Rossi',
        ownerPhotoUrl: '/avatar/user-3',
        role: 'pending',
        invitedRole: 'viewer',
        hiddenFields: [],
        createdAt: '2026-11-27T12:05:00.000Z'
    }
];

/** Partages d'un compte de Sacha : éditeur, lecteur (IBAN et n° masqués), invitation en attente (soldes masqués). */
const ACCOUNT_SHARES: AccountShare[] = [
    {
        publicId: 'SHR0001',
        userPublicId: 'FRDMARC',
        displayName: 'Marc Engel',
        photoUrl: '/avatar/user-1',
        role: 'editor',
        invitedRole: null,
        hiddenFields: [],
        createdAt: '2026-09-14T09:12:00.000Z',
        updatedAt: '2026-09-15T18:40:00.000Z'
    },
    {
        publicId: 'SHR0002',
        userPublicId: 'FRDCHLO',
        displayName: 'Chloé Nguyen',
        photoUrl: '/avatar/user-2',
        role: 'viewer',
        invitedRole: null,
        hiddenFields: ['iban', 'accountNumber'],
        createdAt: '2026-10-02T16:30:00.000Z',
        updatedAt: '2026-10-02T16:30:00.000Z'
    },
    {
        publicId: 'SHR0003',
        userPublicId: 'FRDADAM',
        displayName: 'Adam Rossi',
        photoUrl: '/avatar/user-3',
        role: 'pending',
        invitedRole: 'viewer',
        hiddenFields: ['balance'],
        createdAt: '2026-12-12T07:55:00.000Z',
        updatedAt: '2026-12-12T07:55:00.000Z'
    }
];

const POSTFINANCE_MARC: AccountBank = {
    tierPublicId: 'TIERMPF',
    name: 'PostFinance',
    bankPublicId: 'bank-09000',
    bankName: 'PostFinance AG',
    bic: 'POFICHBEXXX',
    iid: '09000'
};

const RAIFFEISEN_CHLOE: AccountBank = {
    tierPublicId: 'TIERCRF',
    name: 'Raiffeisen Lausanne',
    bankPublicId: 'bank-80808',
    bankName: 'Banque Raiffeisen',
    bic: 'RAIFCH22XXX',
    iid: '80808'
};

const BCV: AccountBank = {
    tierPublicId: 'TIERBCV',
    name: 'BCV',
    bankPublicId: 'bank-00788',
    bankName: 'Banque Cantonale Vaudoise',
    bic: 'BCVLCH2LXXX',
    iid: '00788'
};

function fixtureAccount(input: Partial<Account> & Pick<Account, 'publicId' | 'name' | 'type' | 'myRole' | 'isOwned'>): Account {
    return {
        currency: 'CHF',
        initialBalance: 0,
        currentBalance: 0,
        iban: null,
        accountNumber: null,
        color: null,
        institutionTierPublicId: input.bank?.tierPublicId ?? null,
        institutionName: input.bank?.name ?? null,
        bank: null,
        isPrimary: false,
        isActive: true,
        createdAt: '2026-03-02T10:00:00.000Z',
        updatedAt: null,
        hiddenFields: [],
        ...input
    };
}

/**
 * Comptes ajoutés à ceux de la démo : partagé en édition (Marc), partagé en lecture avec soldes, IBAN et n° masqués
 * (Chloé), compte commun du foyer (Sacha en est titulaire, comme dans la démo) et compte archivé.
 */
const EXTRA_ACCOUNTS: Account[] = [
    fixtureAccount({
        publicId: 'ACCSHM1',
        name: 'Compte ménage',
        type: 'courant',
        initialBalance: 900,
        currentBalance: 1385.6,
        iban: 'CH56 0900 0000 1520 4871 3',
        color: '#F59E0B',
        bank: POSTFINANCE_MARC,
        isOwned: false,
        myRole: 'editor'
    }),
    fixtureAccount({
        publicId: 'ACCSHC1',
        name: 'Épargne voyage',
        type: 'epargne',
        initialBalance: null,
        currentBalance: null,
        color: '#8B5CF6',
        bank: RAIFFEISEN_CHLOE,
        isOwned: false,
        myRole: 'viewer',
        hiddenFields: ['iban', 'accountNumber', 'balance']
    }),
    fixtureAccount({
        publicId: 'ACCFAM1',
        name: 'Compte commun',
        type: 'courant',
        initialBalance: 1500,
        currentBalance: 2310.25,
        iban: 'CH18 0076 7000 K512 3456 7',
        color: '#10B981',
        bank: BCV,
        isOwned: true,
        myRole: 'owner',
        isFamily: true,
        familyCanManage: true
    }),
    fixtureAccount({
        publicId: 'ACCARC1',
        name: 'Ancien compte jeunesse',
        type: 'epargne',
        initialBalance: 0,
        currentBalance: 0,
        accountNumber: '15-482917-3',
        color: '#64748B',
        bank: POSTFINANCE_MARC,
        isOwned: true,
        myRole: 'owner',
        isActive: false,
        createdAt: '2019-08-20T10:00:00.000Z',
        updatedAt: '2026-06-30T15:00:00.000Z'
    })
];

/** Justificatifs : relevé PDF, contrat PDF et photo de carte (tailles en octets, unités ko et Mo visibles). */
const ATTACHED_FILES: TransactionFile[] = [
    { publicId: 'FILACC1', nameOriginal: 'releve-novembre-2026.pdf', sizeBytes: 184_320, mimeType: 'application/pdf' },
    { publicId: 'FILACC2', nameOriginal: 'contrat-ouverture-compte.pdf', sizeBytes: 912_384, mimeType: 'application/pdf' },
    { publicId: 'FILACC3', nameOriginal: 'carte-debit-recto.jpg', sizeBytes: 1_248_000, mimeType: 'image/jpeg' }
];

/** Échéances candidates d'une ligne d'import : charges de la démo sur le compte courant, en retard et à venir. */
const IMPORT_RECURRING_DUES: ImportLineRecurringDue[] = [
    {
        kind: 'expense',
        recurringPublicId: 'REXSWC1',
        duePublicId: null,
        name: 'Swisscom',
        scheduledAt: '2026-11-15',
        plannedAmount: 79.9
    },
    {
        kind: 'expense',
        recurringPublicId: 'REXCFF1',
        duePublicId: null,
        name: 'Abonnement CFF',
        scheduledAt: '2026-12-08',
        plannedAmount: 175
    },
    {
        kind: 'expense',
        recurringPublicId: 'REXNFL1',
        duePublicId: null,
        name: 'Netflix',
        scheduledAt: '2026-12-12',
        plannedAmount: 18.9
    }
];

/** Feuilles du classeur simulé : la première est celle lue. */
const WORKBOOK_SHEETS = ['Relevé', 'Synthèse'];

/** Import de la démo présenté comme un classeur Excel (`.xlsx`, feuille « Relevé », sans encodage ni séparateur). */
function asWorkbook(item: Import): Import {
    const mapping = item.analysis.mapping
        ? { ...item.analysis.mapping, encoding: null, separator: null, sheetName: WORKBOOK_SHEETS[0] }
        : null;
    return {
        ...item,
        fileName: item.fileName.replace(/\.csv$/, '.xlsx'),
        sourceType: 'excel',
        analysis: { ...item.analysis, encoding: null, separator: null, sheetNames: WORKBOOK_SHEETS, sheetName: WORKBOOK_SHEETS[0], mapping }
    };
}

export const routes: BenchRoute[] = [
    {
        method: 'POST',
        pattern: '/api/accounts/:accountPublicId/balance-snapshots',
        respond: (params, _query, body) => createdSnapshot(params.accountPublicId, body)
    },
    {
        method: 'GET',
        pattern: '/api/accounts/shares/incoming',
        replaces: 'finances-invitations',
        respond: (): IncomingAccountSharesResult => ({ items: INCOMING_SHARES })
    },
    {
        method: 'GET',
        pattern: '/api/accounts/:accountPublicId/shares',
        replaces: 'finances-partages',
        respond: (): AccountSharesListResult => ({ items: ACCOUNT_SHARES })
    },
    {
        method: 'GET',
        pattern: '/api/accounts',
        replaces: 'finances-comptes-partages',
        respond: (): AccountsListResult => {
            const demo = handleDemoRequest('GET', '/api/accounts') as AccountsListResult;
            return { items: [...demo.items, ...EXTRA_ACCOUNTS] };
        }
    },
    {
        method: 'GET',
        pattern: '/api/accounts/:accountPublicId',
        replaces: 'finances-comptes-partages',
        respond: (params) =>
            EXTRA_ACCOUNTS.find((account) => account.publicId === params.accountPublicId) ??
            handleDemoRequest('GET', `/api/accounts/${encodeURIComponent(params.accountPublicId)}`)
    },
    {
        method: 'GET',
        pattern: '/api/attachments/account/:accountPublicId/files',
        replaces: 'finances-justificatifs',
        respond: (): AttachmentFilesResult => ({ items: ATTACHED_FILES, totalCount: ATTACHED_FILES.length })
    },
    {
        method: 'GET',
        pattern: '/api/attachments/recurringIncome/:recurringPublicId/files',
        replaces: 'finances-justificatifs',
        respond: (): AttachmentFilesResult => ({ items: ATTACHED_FILES.slice(0, 2), totalCount: 2 })
    },
    {
        method: 'DELETE',
        pattern: '/api/accounts/:accountPublicId',
        replaces: 'finances-suppression-impossible',
        respond: () => {
            // Réponse de l'API pour un compte qui a des mouvements (même message que la démo).
            throw new AppError('Ce compte a des transactions.', 400);
        }
    },
    {
        method: 'GET',
        pattern: '/api/imports/:importPublicId/lines/:linePublicId/recurring-dues',
        replaces: 'finances-echeances-import',
        respond: (): ImportLineRecurringDue[] => IMPORT_RECURRING_DUES
    },
    {
        method: 'GET',
        pattern: '/api/imports/:importPublicId',
        replaces: 'finances-import-classeur',
        respond: (params) => asWorkbook(handleDemoRequest('GET', `/api/imports/${encodeURIComponent(params.importPublicId)}`) as Import)
    }
];
