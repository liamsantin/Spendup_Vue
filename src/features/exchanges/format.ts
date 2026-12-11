import { getFriendDisplayName } from '@/features/friends/display-name';
import type { FileDto } from '@/features/files/types';
import type { ExchangeEntry, ExchangePerson, ExchangeSummaryItem } from '@/features/exchanges/types';

/** Nom affiché d’une personne du fil : surnom, sinon nom de profil. */
export function exchangePersonName(person: ExchangePerson): string {
    return getFriendDisplayName(
        {
            publicId: person.publicId,
            username: person.username,
            firstName: person.firstName,
            name: person.name,
            profilePicture: person.profilePicture
        },
        person.nickname
    );
}

/** Lien affiché : « ami », « foyer », les deux, ou aucun (fil en lecture seule). */
export function exchangeRelationKeys(person: ExchangePerson): ('friend' | 'household')[] {
    const keys: ('friend' | 'household')[] = [];
    if (person.isFriend) keys.push('friend');
    if (person.isHouseholdMember) keys.push('household');
    return keys;
}

/** Nombre d’éléments qui attendent ma réponse pour cette personne (pastille). */
export function exchangeBadgeCount(item: ExchangeSummaryItem | null | undefined): number {
    if (!item) return 0;
    return Math.max(0, item.pendingCount) + Math.max(0, item.repaymentsToConfirm);
}

/** Clé i18n du texte d’une entrée, selon sa nature et son sens. */
export function exchangeEntryMessageKey(entry: Pick<ExchangeEntry, 'kind' | 'direction'>): string {
    return `exchanges.entry.${entry.kind}.${entry.direction}`;
}

/** Fusionne une page du fil sans doublon, plus récent d’abord. */
export function mergeExchangeEntries(current: ExchangeEntry[], incoming: ExchangeEntry[]): ExchangeEntry[] {
    const byId = new Map(current.map((entry) => [entry.publicId, entry]));
    incoming.forEach((entry) => byId.set(entry.publicId, entry));
    return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Fichier envoyable : en ligne et hors coffre (le serveur refuse les autres). */
export function isSendableFile(file: Pick<FileDto, 'encrypted' | 'contentLocation'>): boolean {
    return !file.encrypted && file.contentLocation !== 'local_only';
}

/**
 * Clé i18n du statut d’un envoi sorti de l’attente, selon le sens ; null pour un envoi en attente ou un signal. Une
 * fiche tiers acceptée dit où elle est arrivée, ou que rien n’a été créé (nom déjà pris, « ne rien créer »).
 */
export function exchangeStatusKey(
    entry: Pick<ExchangeEntry, 'status' | 'direction'> & Partial<Pick<ExchangeEntry, 'kind' | 'copiedRefPublicId'>>
): string | null {
    if (entry.status === 'pending' || entry.status === 'sent') return null;
    if (entry.status === 'accepted' && entry.direction === 'received' && entry.kind === 'tier')
        return entry.copiedRefPublicId ? 'exchanges.status.accepted.receivedTier' : 'exchanges.status.accepted.receivedTierSkipped';
    return `exchanges.status.${entry.status}.${entry.direction}`;
}
