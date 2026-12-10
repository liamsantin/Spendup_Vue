/**
 * Proches de confiance de la démo (phase 4) : Marc (accepté, accès préparé) et une invitation en attente pour Chloé ;
 * côté proche, une invitation reçue d'Hélène. Routes `/api/legacy/contacts` et `/api/legacy/entrusted` simulées avec les
 * règles de l'API (dossier requis, adresse plausible, 409 si déjà invitée, 10 proches au plus, au moins une partie et un
 * motif, délai connu, scellement pour un proche accepté et sa clé actuelle). Aucune cryptographie en démo : l'enveloppe
 * est factice et n'est jamais renvoyée.
 */
import { demoDb } from '@/features/demo/db';
import {
    LEGACY_CONTACTS_MAX,
    LEGACY_DEFAULT_WAIT_DAYS,
    LEGACY_RELATIONS,
    LEGACY_WAIT_DAYS,
    isPlausibleEmail,
    type LegacyContact,
    type LegacyContactSettings,
    type LegacyEntrusted,
    type LegacyRelation,
    type LegacyWaitDays
} from '@/features/legacy/contacts';
import { isLegacySection, LEGACY_SECTIONS } from '@/features/legacy/sections';
import { toBase64Url } from '@/features/vault/base64url';
import { AppError } from '@/utils/errors/app-error';

type Result = { status: number; body: unknown };
const ok = (body: unknown): Result => ({ status: 200, body });
const noContent = (): Result => ({ status: 204, body: undefined });
const fail = (message: string, status: number, code?: string): never => {
    throw new AppError(message, status, code);
};

const DAY_MS = 86_400_000;
const INVITATION_DAYS = 30;
const ENVELOPE = /^[A-Za-z0-9_-]{1,512}$/;

/** Clé publique d'exemple : 65 octets, `0x04` en tête (pour l'empreinte affichée). */
export function demoPublicKey(seed: number): string {
    const bytes = Uint8Array.from({ length: 65 }, (_, i) => (seed * 31 + i * 7) % 256);
    bytes[0] = 0x04;
    return toBase64Url(bytes);
}

/** Enveloppe gardée côté « serveur » de la démo, jamais renvoyée. */
export type DemoLegacyContact = LegacyContact & { envelope: string | null };

function daysAgo(days: number): string {
    return new Date(Date.now() - days * DAY_MS).toISOString();
}

function expiresAt(invitedAt: string): string {
    return new Date(new Date(invitedAt).getTime() + INVITATION_DAYS * DAY_MS).toISOString();
}

export function seedDemoLegacyContacts(): DemoLegacyContact[] {
    const marcInvited = daysAgo(40);
    const chloeInvited = daysAgo(3);
    return [
        {
            publicId: 'c0ffee00-1a2b-4c3d-8e4f-5a6b7c8d9e01',
            status: 'accepted',
            inviteEmail: null,
            contactName: 'Marc',
            relation: 'partner',
            sections: [...LEGACY_SECTIONS],
            waitDays: 7,
            mayRequestDeath: true,
            mayRequestIncapacity: true,
            invitedAt: marcInvited,
            invitationExpiresAt: null,
            acceptedAt: daysAgo(38),
            contactPublicKey: demoPublicKey(1),
            sealed: true,
            sealedAt: daysAgo(38),
            envelope: 'demo'
        },
        {
            publicId: 'c0ffee00-1a2b-4c3d-8e4f-5a6b7c8d9e02',
            status: 'invited',
            inviteEmail: 'chloe@example.ch',
            contactName: null,
            relation: 'child',
            sections: ['essentials', 'originals', 'people', 'wishes'],
            waitDays: 14,
            mayRequestDeath: true,
            mayRequestIncapacity: false,
            invitedAt: chloeInvited,
            invitationExpiresAt: expiresAt(chloeInvited),
            acceptedAt: null,
            contactPublicKey: null,
            sealed: false,
            sealedAt: null,
            envelope: null
        }
    ];
}

export function seedDemoLegacyEntrusted(): LegacyEntrusted[] {
    const invitedAt = daysAgo(2);
    return [
        {
            publicId: 'c0ffee00-1a2b-4c3d-8e4f-5a6b7c8d9e10',
            status: 'invited',
            ownerName: 'Hélène',
            relation: 'child',
            sections: [...LEGACY_SECTIONS],
            waitDays: LEGACY_DEFAULT_WAIT_DAYS,
            mayRequestDeath: true,
            mayRequestIncapacity: true,
            invitedAt,
            invitationExpiresAt: expiresAt(invitedAt),
            acceptedAt: null,
            sealed: false
        }
    ];
}

function db() {
    return demoDb();
}

function view(contact: DemoLegacyContact): LegacyContact {
    const { envelope, ...rest } = contact;
    void envelope;
    return { ...rest, sections: [...rest.sections], latestRequest: rest.latestRequest ?? null };
}

function requireDossier(): void {
    if (!db().legacyDossier) fail('Dossier introuvable.', 404);
}

function findContact(publicId: string): DemoLegacyContact {
    return db().legacyContacts.find((c) => c.publicId === publicId) ?? fail('Proche introuvable.', 404);
}

function findEntrusted(publicId: string): LegacyEntrusted {
    return db().legacyEntrusted.find((e) => e.publicId === publicId) ?? fail('Dossier introuvable.', 404);
}

function settingsOf(input: Record<string, unknown>): LegacyContactSettings {
    const relation = input.relation as LegacyRelation;
    if (!LEGACY_RELATIONS.includes(relation)) fail('Lien inconnu.', 400);
    const rawSections = input.sections == null ? [...LEGACY_SECTIONS] : input.sections;
    if (!Array.isArray(rawSections) || rawSections.length === 0 || !rawSections.every(isLegacySection)) {
        fail('Choisissez au moins une partie connue.', 400);
    }
    const chosen = new Set(rawSections as string[]);
    const waitDays = (input.waitDays ?? LEGACY_DEFAULT_WAIT_DAYS) as LegacyWaitDays;
    if (!LEGACY_WAIT_DAYS.includes(waitDays)) fail('Délai invalide.', 400);
    const mayRequestDeath = input.mayRequestDeath !== false;
    const mayRequestIncapacity = input.mayRequestIncapacity !== false;
    if (!mayRequestDeath && !mayRequestIncapacity) fail('Choisissez au moins un motif.', 400);
    return { relation, sections: LEGACY_SECTIONS.filter((s) => chosen.has(s)), waitDays, mayRequestDeath, mayRequestIncapacity };
}

function invite(input: Record<string, unknown>): Result {
    requireDossier();
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    if (!isPlausibleEmail(email)) fail('Adresse e-mail invalide.', 400);
    const settings = settingsOf(input);
    const contacts = db().legacyContacts;
    if (contacts.some((c) => c.inviteEmail === email)) fail('Cette adresse est déjà invitée.', 409, 'CONFLICT');
    if (contacts.length >= LEGACY_CONTACTS_MAX) fail(`${LEGACY_CONTACTS_MAX} proches au plus.`, 400);
    const invitedAt = new Date().toISOString();
    const contact: DemoLegacyContact = {
        publicId: globalThis.crypto.randomUUID(),
        status: 'invited',
        inviteEmail: email,
        contactName: null,
        ...settings,
        invitedAt,
        invitationExpiresAt: expiresAt(invitedAt),
        acceptedAt: null,
        contactPublicKey: null,
        sealed: false,
        sealedAt: null,
        envelope: null
    };
    contacts.push(contact);
    return ok(view(contact));
}

function update(publicId: string, input: Record<string, unknown>): Result {
    requireDossier();
    const contact = findContact(publicId);
    Object.assign(contact, settingsOf(input));
    return ok(view(contact));
}

function seal(publicId: string, input: Record<string, unknown>): Result {
    requireDossier();
    const contact = findContact(publicId);
    if (contact.status !== 'accepted' || !contact.contactPublicKey) fail('Ce proche n’a pas encore accepté.', 400);
    if (typeof input.dkWrappedContact !== 'string' || !ENVELOPE.test(input.dkWrappedContact)) fail('Enveloppe invalide.', 400);
    if (input.contactPublicKey !== contact.contactPublicKey) fail('La clé du proche a changé.', 409, 'CONFLICT');
    contact.envelope = input.dkWrappedContact as string;
    contact.sealed = true;
    contact.sealedAt = new Date().toISOString();
    return ok(view(contact));
}

/** Suppression du dossier : ses proches disparaissent avec lui (comme l'API). */
export function clearDemoLegacyContacts(): void {
    db().legacyContacts = [];
}

export function routeLegacyContacts(method: string, rest: string[], input: Record<string, unknown>): Result | null {
    if (rest[0] === 'contacts') {
        if (rest.length === 1 && method === 'GET') return ok(db().legacyContacts.map(view));
        if (rest.length === 1 && method === 'POST') return invite(input);
        if (rest.length === 2 && method === 'PUT') return update(rest[1], input);
        if (rest.length === 3 && rest[2] === 'seal' && method === 'PUT') return seal(rest[1], input);
        if (rest.length === 2 && method === 'DELETE') {
            findContact(rest[1]);
            db().legacyContacts = db().legacyContacts.filter((c) => c.publicId !== rest[1]);
            return noContent();
        }
    }
    if (rest[0] === 'entrusted') {
        if (rest.length === 1 && method === 'GET') {
            return ok(db().legacyEntrusted.map((e) => ({ ...e, latestRequest: e.latestRequest ?? null })));
        }
        if (rest.length === 3 && method === 'POST') {
            const entry = findEntrusted(rest[1]);
            if (rest[2] === 'accept') {
                if (entry.status !== 'invited') fail('Invitation introuvable.', 404);
                entry.status = 'accepted';
                entry.acceptedAt = new Date().toISOString();
                entry.invitationExpiresAt = null;
                // En démo, l'autre personne n'est pas là : l'acceptation considère l'accès déjà préparé pour sa clé.
                entry.sealed = true;
                return ok({ ...entry, latestRequest: entry.latestRequest ?? null });
            }
            if ((rest[2] === 'decline' && entry.status === 'invited') || (rest[2] === 'leave' && entry.status === 'accepted')) {
                db().legacyEntrusted = db().legacyEntrusted.filter((e) => e.publicId !== entry.publicId);
                return noContent();
            }
            return null;
        }
    }
    return null;
}
