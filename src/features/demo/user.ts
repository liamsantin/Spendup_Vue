import type { Me } from '@/features/auth/types';

export const DEMO_USER_PUBLIC_ID = 'DEMO001';

/** Champs changés pendant la démo, gardés en mémoire. */
let changes: Partial<Me> = {};

export function updateDemoMe(next: Partial<Me>): void {
    changes = { ...changes, ...next };
}

export function resetDemoMe(): void {
    changes = {};
}

export function demoMe(): Me {
    return {
        userPublicId: DEMO_USER_PUBLIC_ID,
        email: 'sacha@demo.spendup.ch',
        username: 'sacha',
        firstName: 'Sacha',
        name: 'Démo',
        emailVerified: true,
        twoFactorEnabled: false,
        pendingEmail: null,
        phone: null,
        birthDate: null,
        street: null,
        streetNumber: null,
        countryId: null,
        canton: null,
        profilePicture: null,
        hasPassword: false,
        hasGoogle: false,
        ...changes
    };
}
