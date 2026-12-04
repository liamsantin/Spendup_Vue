/** Virement interne d'une transaction (miroir des contrats de l'API). */

/** Une jambe : la contrepartie reliée ou une candidate. `accountPublicId` est null si le compte n'est pas visible. */
export type InternalTransferLeg = {
    publicId: string;
    label: string;
    operationDate: string;
    amount: number;
    accountPublicId: string | null;
};

/** Contrepartie reliée, sinon les candidates probables (même titulaire, sens opposé, même montant, autre compte). */
export type TransactionInternalTransfer = {
    publicId: string;
    counterpart: InternalTransferLeg | null;
    candidates: InternalTransferLeg[];
};

export type DetectInternalTransfersResult = {
    linked: number;
};

/** Une jambe de virement interne n'est ni une dépense ni un revenu : elle sort des budgets et de « Mon mois ». */
export function isInternalTransferLeg(transaction: { internalTransferPublicId?: string | null }): boolean {
    return !!transaction.internalTransferPublicId;
}
