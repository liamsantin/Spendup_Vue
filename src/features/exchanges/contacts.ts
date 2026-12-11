import { familyApi } from '@/features/family';
import { getFriendDisplayName, getFriendDisplayNameFromItem } from '@/features/friends';
import { listAllFriends } from '@/features/friends/list-all';
import type { FriendItem } from '@/features/friends/types';
import type { FamilyMember } from '@/features/family/types';

/** Personne avec qui j’ai un fil : ami, membre du foyer, ou les deux. */
export type ExchangeContact = {
    publicId: string;
    name: string;
    profilePicture: string | null;
    kind: 'friend' | 'member' | 'both';
};

/** Amis puis membres du foyer (hors moi), sans doublon ; un ami du foyer est marqué `both`. */
export function buildExchangeContacts(friends: FriendItem[], members: FamilyMember[]): ExchangeContact[] {
    const memberIds = new Set(members.filter((member) => !member.isMe).map((member) => member.user.publicId));
    const byId = new Map<string, ExchangeContact>();
    for (const friend of friends) {
        const id = friend.user.publicId;
        if (!id || byId.has(id)) continue;
        byId.set(id, {
            publicId: id,
            name: getFriendDisplayNameFromItem(friend),
            profilePicture: friend.user.profilePicture ?? null,
            kind: memberIds.has(id) ? 'both' : 'friend'
        });
    }
    for (const member of members) {
        const id = member.user.publicId;
        if (member.isMe || !id || byId.has(id)) continue;
        byId.set(id, { publicId: id, name: getFriendDisplayName(member.user), profilePicture: member.user.profilePicture, kind: 'member' });
    }
    return [...byId.values()];
}

/** Ceux qui attendent une réponse d’abord, puis par nom. */
export function sortExchangeContacts(
    contacts: ExchangeContact[],
    badgeFor: (publicId: string) => number,
    locale?: string
): ExchangeContact[] {
    return [...contacts].sort((a, b) => badgeFor(b.publicId) - badgeFor(a.publicId) || a.name.localeCompare(b.name, locale));
}

/** Amis et membres du foyer ; une source en échec n’empêche pas l’autre. */
export async function loadExchangeContacts(): Promise<ExchangeContact[]> {
    const [friends, members] = await Promise.all([
        listAllFriends().catch(() => [] as FriendItem[]),
        familyApi
            .get()
            .then((family) => (family ? familyApi.members() : null))
            .then((list) => list?.members ?? [])
            .catch(() => [] as FamilyMember[])
    ]);
    return buildExchangeContacts(friends, members);
}
