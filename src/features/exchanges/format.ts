import { getFriendDisplayName } from '@/features/friends/display-name';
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
