/** L'appelant est l'adulte désigné et n'a pas encore répondu. */
export function isAwaitingJoint(
    joint: string | null | undefined,
    partnerPublicId: string | null | undefined,
    myPublicId: string | null | undefined
): boolean {
    return joint === 'pending' && !!partnerPublicId && partnerPublicId === myPublicId;
}

/** Refus ou départ : le dossier ne s'édite plus. */
export function isJointFrozen(joint: string | null | undefined): boolean {
    return joint === 'refused' || joint === 'frozen';
}

/** Lecture seule : dossier figé, ou pas encore accepté par la personne désignée. L'API refuse alors toute écriture. */
export function isJointReadonly(
    joint: string | null | undefined,
    partnerPublicId: string | null | undefined,
    myPublicId: string | null | undefined
): boolean {
    return isJointFrozen(joint) || isAwaitingJoint(joint, partnerPublicId, myPublicId);
}

/** Un dossier commun figé ne se supprime plus ; ouvert, seul le responsable qui l'a créé le supprime. */
export function canRemoveJoint(
    joint: string | null | undefined,
    partnerPublicId: string | null | undefined,
    myPublicId: string | null | undefined
): boolean {
    return !joint || (!isJointFrozen(joint) && partnerPublicId !== myPublicId);
}
