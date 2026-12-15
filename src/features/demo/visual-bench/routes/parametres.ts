import type { BenchRoute } from '../index';
import type { StepUpRequiredDetails } from '@/features/auth/types';
import type { CalendarIcsImportResult, CalendarInfo } from '@/features/calendar/types';
import { AppError } from '@/utils/errors/app-error';

/**
 * Banc visuel — réponses simulées des appels verrouillés par la démo (zone « parametres »). Données fixes.
 *
 * - Coffre (`POST /api/vault`) : sans preuve, l'API demande une confirmation d'identité (step-up) ; le dialogue
 *   global « Confirmation requise » s'ouvre alors depuis « Définir une phrase de Coffre » (Sécurité). Variante
 *   la plus complète (mot de passe et code à 6 chiffres). Avec une preuve, la création reste verrouillée comme en démo.
 * - Calendrier Famille (`POST /api/calendars`) : le calendrier créé est renvoyé (nom saisi, identifiant fixe), la
 *   liste « Calendriers Famille » du foyer de la démo s'affiche.
 * - Import `.ics` : compte rendu fixe (importés, déjà présents, non lus) affiché sous le formulaire.
 */

const VAULT_STEP_UP: StepUpRequiredDetails = {
    requiresPassword: true,
    requiresOtp: true,
    requiresGoogleIdToken: false,
    acceptedMethods: ['password', 'otp']
};

function createVault(body: unknown): never {
    const proof = (body as { stepUp?: unknown } | undefined)?.stepUp;
    if (proof) throw new AppError('Disponible avec un compte.', 403);
    throw new AppError('Confirmation d’identité requise.', 403, 'STEP_UP_REQUIRED', VAULT_STEP_UP);
}

function familyCalendar(body: unknown): CalendarInfo {
    const name = (body as { name?: string } | undefined)?.name?.trim();
    return {
        publicId: 'BENCHFAMCAL1',
        name: name || 'Famille',
        description: null,
        calendarType: 'famille',
        color: '#0d9488',
        timezone: 'Europe/Zurich',
        isOwner: true,
        permission: 'manage',
        isHidden: false
    };
}

const ICS_IMPORT: CalendarIcsImportResult = {
    created: 4,
    skipped: 2,
    errors: ['Événement « Réunion de parents » : date de début manquante.']
};

export const routes: BenchRoute[] = [
    { method: 'POST', pattern: '/api/vault', respond: (_params, _query, body) => createVault(body) },
    { method: 'POST', pattern: '/api/calendars', respond: (_params, _query, body) => familyCalendar(body) },
    { method: 'POST', pattern: '/api/calendars/:id/ics/import', respond: () => ICS_IMPORT }
];
