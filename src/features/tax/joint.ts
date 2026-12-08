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
