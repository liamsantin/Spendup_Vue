import type { Me, UpdateProfilePayload } from '@/features/auth';

export type ProfileSnapshot = {
    firstName: string | null;
    name: string | null;
    phone: string | null;
    birthDate: string | null;
    street: string | null;
    streetNumber: string | null;
    countryId: number | null;
    canton: string | null;
};

export function emptyToNull(value: string): string | null {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
}

export function buildProfilePayload(fields: {
    firstName: string;
    name: string;
    phone: string;
    birthDate: string;
    street: string;
    streetNumber: string;
    countryId: number | null;
    canton: string | null;
}): UpdateProfilePayload {
    return {
        firstName: emptyToNull(fields.firstName),
        name: emptyToNull(fields.name),
        phone: emptyToNull(fields.phone),
        birthDate: emptyToNull(fields.birthDate),
        street: emptyToNull(fields.street),
        streetNumber: emptyToNull(fields.streetNumber),
        countryId: fields.countryId,
        canton: fields.countryId === null ? null : fields.canton
    };
}

/** Profil actuel avec quelques champs changés : `PUT /profile` remplace tout, un champ absent serait vidé. */
export function profilePayloadWith(user: Me, changes: Partial<UpdateProfilePayload>): UpdateProfilePayload {
    return {
        firstName: user.firstName,
        name: user.name,
        phone: user.phone,
        birthDate: user.birthDate,
        street: user.street,
        streetNumber: user.streetNumber,
        countryId: user.countryId,
        canton: user.canton ?? null,
        ...changes
    };
}

export function takeProfileSnapshot(fields: {
    firstName: string;
    name: string;
    phone: string;
    birthDate: string;
    street: string;
    streetNumber: string;
    countryId: number | null;
    canton: string | null;
}): ProfileSnapshot {
    return {
        firstName: emptyToNull(fields.firstName),
        name: emptyToNull(fields.name),
        phone: emptyToNull(fields.phone),
        birthDate: emptyToNull(fields.birthDate),
        street: emptyToNull(fields.street),
        streetNumber: emptyToNull(fields.streetNumber),
        countryId: fields.countryId,
        canton: fields.countryId === null ? null : fields.canton
    };
}

export function isProfileDirty(current: ProfileSnapshot, baseline: ProfileSnapshot | null): boolean {
    if (!baseline) return false;
    return (
        current.firstName !== baseline.firstName ||
        current.name !== baseline.name ||
        current.phone !== baseline.phone ||
        current.birthDate !== baseline.birthDate ||
        current.street !== baseline.street ||
        current.streetNumber !== baseline.streetNumber ||
        current.countryId !== baseline.countryId ||
        current.canton !== baseline.canton
    );
}

/** Règles MDP alignées sur l'API : 8 caractères, une lettre, un chiffre, un caractère spécial. */
export function isValidAccountPassword(password: string): boolean {
    return password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password) && /[^A-Za-z0-9]/.test(password);
}
