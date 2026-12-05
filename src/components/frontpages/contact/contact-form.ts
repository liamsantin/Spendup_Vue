/**
 * Formulaire de contact des landing pages.
 *
 * L'envoi passe par `POST /api/contact` : l'API transmet le message à la boîte de contact,
 * avec l'expéditeur en Reply-To. L'adresse affichée sur la page vient de `VITE_CONTACT_EMAIL` ;
 * le lien `mailto:` pré-rempli reste proposé si l'envoi échoue.
 */
import { authHttp } from '@/features/auth/api';

export const CONTACT_NAME_MAX = 100;
export const CONTACT_MESSAGE_MIN = 10;
export const CONTACT_MESSAGE_MAX = 2000;

export const CONTACT_SUBJECTS = [
    { value: 'question', label: 'Question générale' },
    { value: 'support', label: 'Aide à l’utilisation' },
    { value: 'import', label: 'Import d’un relevé' },
    { value: 'data', label: 'Mes données personnelles' },
    { value: 'partner', label: 'Presse & partenariats' }
] as const;

export type ContactSubject = (typeof CONTACT_SUBJECTS)[number]['value'];

export interface ContactFormValues {
    name: string;
    email: string;
    subject: ContactSubject;
    message: string;
    consent: boolean;
}

/** Code d'erreur d'un champ ; le texte vient de `landing.contact.errors.<code>` (avec `min` et `max`). */
export type ContactFormErrorCode =
    | 'nameRequired'
    | 'nameTooLong'
    | 'emailInvalid'
    | 'messageTooShort'
    | 'messageTooLong'
    | 'consentRequired';

export type ContactFormErrors = Partial<Record<keyof ContactFormValues, ContactFormErrorCode>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Adresse de destination configurée, ou `null` si la variable n'est pas renseignée. */
export function contactEmail(): string | null {
    const raw = String(import.meta.env.VITE_CONTACT_EMAIL ?? '').trim();
    return EMAIL_RE.test(raw) ? raw : null;
}

export function validateContactForm(values: ContactFormValues): ContactFormErrors {
    const errors: ContactFormErrors = {};
    const name = values.name.trim();
    const message = values.message.trim();
    if (!name) errors.name = 'nameRequired';
    else if (name.length > CONTACT_NAME_MAX) errors.name = 'nameTooLong';
    if (!EMAIL_RE.test(values.email.trim())) errors.email = 'emailInvalid';
    if (message.length < CONTACT_MESSAGE_MIN) errors.message = 'messageTooShort';
    else if (message.length > CONTACT_MESSAGE_MAX) errors.message = 'messageTooLong';
    if (!values.consent) errors.consent = 'consentRequired';
    return errors;
}

/**
 * Envoie le message à l'API. `website` est le champ piège invisible : vide pour un humain.
 * Lève une `ApiError` (message lisible) en cas de refus ou de quota atteint.
 */
export async function sendContactMessage(values: ContactFormValues, website = ''): Promise<void> {
    await authHttp.post<null>('/api/contact', {
        name: values.name.trim(),
        email: values.email.trim(),
        subject: values.subject,
        message: values.message.trim(),
        consent: values.consent,
        website
    });
}

/**
 * Lien `mailto:` pré-rempli (objet + corps encodés), proposé en secours si l'envoi échoue. `subjectLabel` : l'objet
 * dans la langue du visiteur (par défaut, le libellé français).
 */
export function buildContactMailto(to: string, values: ContactFormValues, subjectLabel?: string): string {
    subjectLabel ??= CONTACT_SUBJECTS.find((item) => item.value === values.subject)?.label ?? 'Contact';
    const subject = `[Spend.Up] ${subjectLabel} — ${values.name.trim()}`;
    const body = [values.message.trim(), '', '—', `${values.name.trim()} <${values.email.trim()}>`].join('\n');
    return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
