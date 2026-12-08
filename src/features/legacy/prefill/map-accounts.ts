/** Comptes et positions de placement → partie « comptes ». Fonctions pures. */
import type { Account } from '@/features/accounts/types';
import type { Position } from '@/features/investments/types';
import { compact, legacyProposal } from '@/features/legacy/prefill/proposal';
import type { LegacyProposal } from '@/features/legacy/prefill/types';

/** Comptes actifs, possédés ou du foyer (un compte seulement partagé avec moi n'est pas le mien). */
export function mapAccounts(accounts: readonly Account[]): LegacyProposal[] {
    return compact(
        accounts
            .filter((account) => account.isActive !== false && (account.isOwned !== false || account.isFamily === true))
            .map((account) =>
                legacyProposal('account', account.publicId, 'accounts', {
                    name: account.name,
                    institution: account.institutionName ?? account.bank?.name ?? null,
                    reference: account.iban ?? account.accountNumber ?? null,
                    amount: account.hiddenFields?.includes('balance') ? null : account.currentBalance,
                    currency: account.currency
                })
            )
    );
}

/**
 * Identifiant stable d'une position : l'API n'en expose pas (une position = un compte × un instrument). Hachage
 * déterministe des deux identifiants, au format d'un GUID (36 caractères `[0-9a-f-]`, règle du lien).
 */
export function positionEntityId(accountPublicId: string, instrumentPublicId: string): string {
    const input = `${accountPublicId}|${instrumentPublicId}`;
    let h1 = 0x6a09e667,
        h2 = 0xbb67ae85,
        h3 = 0x3c6ef372,
        h4 = 0xa54ff53a;
    for (let i = 0; i < input.length; i += 1) {
        const k = input.charCodeAt(i);
        h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
        h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
        h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
        h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    const hex = [h1 ^ h2 ^ h3 ^ h4, h2 ^ h1, h3 ^ h1, h4 ^ h1].map((part) => (part >>> 0).toString(16).padStart(8, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/** Positions ouvertes d'un compte de placement. */
export function mapInvestmentPositions(account: Pick<Account, 'publicId' | 'name' | 'institutionName'>, positions: readonly Position[]) {
    return compact(
        positions
            .filter((position) => position.quantity > 0 && position.instrument?.publicId)
            .map((position) =>
                legacyProposal('investmentPosition', positionEntityId(account.publicId, position.instrument.publicId), 'accounts', {
                    name: position.instrument.name || position.instrument.symbol,
                    institution: account.institutionName,
                    reference: position.instrument.isin,
                    amount: position.marketValue,
                    currency: position.instrument.currency,
                    details: { account: account.name, symbol: position.instrument.symbol, quantity: position.quantity }
                })
            )
    );
}
