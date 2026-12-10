import { describe, expect, it } from 'vitest';
import { buildLegacyFirstDays } from '@/features/legacy/print/first-days';
import { buildLegacyPrintModel, printText } from '@/features/legacy/print/print-model';
import type { LegacyItem, LegacySection } from '@/features/legacy/types';

const LOCKED = 'enc:d1:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

function item(section: LegacySection, overrides: Partial<LegacyItem> = {}): LegacyItem {
    return {
        publicId: `${section}-${Math.random().toString(36).slice(2, 8)}`,
        section,
        title: `Titre ${section}`,
        body: null,
        location: null,
        sortOrder: 0,
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: null,
        ...overrides
    };
}

describe('liste « premiers jours »', () => {
    it('dossier vide : seulement les lignes générales, sans renvoi vers une partie', () => {
        const days = buildLegacyFirstDays([]);
        expect(days.map((day) => day.key)).toEqual([
            'testament',
            'announce',
            'heirCertificate',
            'repudiation',
            'noDisposal',
            'avs',
            'forgottenAssets'
        ]);
        expect(days.every((day) => day.sections.length === 0)).toBe(true);
    });

    it('filtrée selon le contenu : banques, caisse de pension, assurances, bail et contrats apparaissent avec leurs parties', () => {
        const days = buildLegacyFirstDays([
            item('accounts'),
            item('pension'),
            item('insurance'),
            item('property'),
            item('contracts'),
            item('originals')
        ]);
        const keys = days.map((day) => day.key);
        expect(keys).toEqual(expect.arrayContaining(['banks', 'pension', 'insurance', 'lease', 'contracts']));
        expect(days.find((day) => day.key === 'testament')?.sections).toEqual(['originals']);
        expect(days.find((day) => day.key === 'forgottenAssets')?.sections).toEqual(['accounts', 'pension']);
        expect(days.find((day) => day.key === 'lease')?.sections).toEqual(['property']);
    });

    it('une partie sans élément ne fait apparaître aucune ligne conditionnelle', () => {
        const keys = buildLegacyFirstDays([item('wishes'), item('digital')]).map((day) => day.key);
        expect(keys).not.toContain('banks');
        expect(keys).not.toContain('lease');
        expect(keys).not.toContain('insurance');
    });
});

describe("modèle d'impression", () => {
    it('parties remplies dans l’ordre, parties vides listées, date « état au » et dernière revue', () => {
        const now = new Date('2026-12-08T09:00:00Z');
        const model = buildLegacyPrintModel(
            {
                intro: 'Appeler Anne en premier.',
                reviewedAt: '2026-11-01T10:00:00Z',
                items: [item('property', { title: 'Bail' }), item('accounts', { title: 'Compte courant', location: 'Classeur bleu' })]
            },
            now
        );
        expect(model.printedAt).toBe(now.toISOString());
        expect(model.reviewedAt).toBe('2026-11-01T10:00:00Z');
        expect(model.intro).toEqual({ kind: 'text', value: 'Appeler Anne en premier.' });
        expect(model.sections.map((entry) => entry.section)).toEqual(['accounts', 'property']);
        expect(model.sections[0].items[0].location).toEqual({ kind: 'text', value: 'Classeur bleu' });
        expect(model.emptySections).toHaveLength(12);
        expect(model.emptySections).not.toContain('accounts');
    });

    it('jamais de texte chiffré imprimé : titre, détail, emplacement et copie restés chiffrés sont marqués illisibles', () => {
        const model = buildLegacyPrintModel({
            intro: LOCKED,
            reviewedAt: null,
            items: [
                item('accounts', {
                    title: LOCKED,
                    body: LOCKED,
                    location: LOCKED,
                    entityType: 'account',
                    entityPublicId: 'acc-1',
                    snapshot: LOCKED,
                    snapshotAt: '2026-12-01T10:00:00Z'
                })
            ]
        });
        const printed = model.sections[0].items[0];
        expect(model.intro).toEqual({ kind: 'locked' });
        expect(printed.title).toEqual({ kind: 'locked' });
        expect(printed.body).toEqual({ kind: 'locked' });
        expect(printed.location).toEqual({ kind: 'locked' });
        expect(printed.snapshot).toBe('locked');
        expect(JSON.stringify(model)).not.toContain('enc:d1:');
    });

    it('copie datée lue depuis le JSON ; sans lien, la copie est ignorée', () => {
        const snapshot = JSON.stringify({ v: 1, name: 'Compte', institution: 'Banque cantonale', reference: 'CH93 0076 2011 6238 5295 7' });
        const model = buildLegacyPrintModel({
            intro: null,
            reviewedAt: null,
            items: [
                item('accounts', { entityType: 'account', entityPublicId: 'acc-1', snapshot, snapshotAt: '2026-12-01T10:00:00Z' }),
                item('accounts', { snapshot, sortOrder: 1 })
            ]
        });
        const [linked, unlinked] = model.sections[0].items;
        expect(linked.snapshot).toMatchObject({ institution: 'Banque cantonale' });
        expect(linked.snapshotAt).toBe('2026-12-01T10:00:00Z');
        expect(unlinked.snapshot).toBeNull();
        expect(unlinked.snapshotAt).toBeNull();
    });

    it('texte vide ou blanc : absent', () => {
        expect(printText('   ')).toBeNull();
        expect(printText(null)).toBeNull();
    });
});

describe('après l’ouverture (phase 7)', () => {
    it('pièces de la bibliothèque citées : nom et date de la copie, élément et lieu de l’original ; copie illisible sans nom', () => {
        const scan = item('originals', {
            title: 'Testament',
            location: 'Chez le notaire',
            entityType: 'file',
            entityPublicId: 'F1',
            snapshot: JSON.stringify({ v: 1, name: 'testament.pdf', details: { documentDate: '2024-03-12' } })
        });
        const locked = item('insurance', { entityType: 'file', entityPublicId: 'F2', snapshot: LOCKED });
        const account = item('accounts', { entityType: 'account', entityPublicId: 'A1' });
        const model = buildLegacyPrintModel({ intro: null, items: [locked, account, scan], reviewedAt: null });
        expect(model.citedFiles).toEqual([
            {
                itemPublicId: scan.publicId,
                section: 'originals',
                title: { kind: 'text', value: 'Testament' },
                fileName: 'testament.pdf',
                documentDate: '2024-03-12',
                location: { kind: 'text', value: 'Chez le notaire' }
            },
            {
                itemPublicId: locked.publicId,
                section: 'insurance',
                title: { kind: 'text', value: 'Titre insurance' },
                fileName: null,
                documentDate: null,
                location: null
            }
        ]);
    });

    it('liste partagée : chaque ligne porte son état seulement si la liste est fournie', () => {
        const items = [item('accounts')];
        const untracked = buildLegacyPrintModel({ intro: null, items, reviewedAt: null });
        expect(untracked.tracked).toBe(false);
        expect(untracked.firstDays.every((day) => day.done === null)).toBe(true);

        const tracked = buildLegacyPrintModel({ intro: null, items, reviewedAt: null }, new Date(), {
            tasks: [{ task: 'banks', doneAt: '2027-01-05T09:00:00Z', doneBy: 'Marc', doneByMe: false }]
        });
        expect(tracked.tracked).toBe(true);
        expect(tracked.firstDays.find((day) => day.key === 'banks')?.done).toEqual({
            at: '2027-01-05T09:00:00Z',
            by: 'Marc',
            byMe: false
        });
        expect(tracked.firstDays.filter((day) => day.done).map((day) => day.key)).toEqual(['banks']);
    });
});
