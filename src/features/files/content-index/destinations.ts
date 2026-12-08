/**
 * Écran où lire un document reconnu (lot 4, phase 7) : chaque type renvoie à la page qui porte son lecteur et
 * l'entité à créer ou compléter. Seulement une proposition : rien n'est ouvert ni créé sans clic.
 */
import type { DocumentKind } from '@/features/ocr/classify';

/** Entité que le document renseigne, pour le libellé de la proposition. */
export type DocumentTarget = 'transaction' | 'recurring' | 'import' | 'investment' | 'liability' | 'retirement' | 'tax';

export const DOCUMENT_TARGETS: Record<DocumentKind, DocumentTarget> = {
    qrBill: 'transaction',
    bill: 'transaction',
    receipt: 'transaction',
    benefitStatement: 'transaction',
    insurancePolicy: 'recurring',
    lease: 'recurring',
    accountStatement: 'import',
    securities: 'investment',
    loanContract: 'liability',
    lppCertificate: 'retirement',
    pillar3a: 'retirement',
    avsEstimate: 'retirement',
    salaryCertificate: 'tax',
    taxAttestation: 'tax',
    taxDecision: 'tax'
};

/** Route nommée de chaque entité (voir `router/AppRoutes.ts`). */
export const TARGET_ROUTES: Record<DocumentTarget, string> = {
    transaction: 'AppTransactions',
    recurring: 'AppRecurrencesCharges',
    import: 'AppImports',
    investment: 'AppInvestments',
    liability: 'AppLiabilities',
    retirement: 'AppRetirement',
    tax: 'AppTax'
};
