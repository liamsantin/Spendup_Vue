/** Personne choisissable comme débiteur : ami accepté, membre du foyer, ou les deux. */
export type DebtorKind = 'friend' | 'member' | 'both';

export type DebtorPerson = {
    publicId: string;
    name: string;
};

export type DebtorChoice = DebtorPerson & {
    kind: DebtorKind;
};

/**
 * Amis d'abord, puis les membres du foyer qui ne sont pas déjà amis.
 * Une personne des deux listes n'apparaît qu'une fois, marquée `both`.
 */
export function buildDebtorChoices(friends: DebtorPerson[], members: DebtorPerson[]): DebtorChoice[] {
    const memberIds = new Set(members.map((member) => member.publicId).filter(Boolean));
    const seen = new Set<string>();
    const choices: DebtorChoice[] = [];

    for (const friend of friends) {
        if (!friend.publicId || seen.has(friend.publicId)) continue;
        seen.add(friend.publicId);
        choices.push({ ...friend, kind: memberIds.has(friend.publicId) ? 'both' : 'friend' });
    }

    for (const member of members) {
        if (!member.publicId || seen.has(member.publicId)) continue;
        seen.add(member.publicId);
        choices.push({ ...member, kind: 'member' });
    }

    return choices;
}
