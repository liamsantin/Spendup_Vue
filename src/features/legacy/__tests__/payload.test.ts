import { describe, expect, it } from 'vitest';
import {
    buildLegacyIntro,
    buildLegacyItemPlain,
    emptyLegacyItemFields,
    isLegacyItemDirty,
    LEGACY_BODY_MAX,
    LEGACY_INTRO_MAX,
    LEGACY_LOCATION_MAX,
    LEGACY_TITLE_MAX,
    legacyItemToFields,
    type LegacyItemFields
} from '@/features/legacy/payload';
import { isLegacyPath, LEGACY_PATHS } from '@/features/legacy/paths';
import { LEGACY_SNAPSHOT_MAX } from '@/features/legacy/snapshot';
import { LEGACY_PREPARE_FEATURE, legacyPlanRequirementFrom } from '@/features/legacy/plan';
import {
    filledSectionCount,
    isLegacySection,
    itemsOfSection,
    LEGACY_SECTION_ICONS,
    LEGACY_SECTIONS,
    movedOrder,
    sectionCompleteness,
    sortLegacyItems
} from '@/features/legacy/sections';
import type { LegacyItem, LegacySection } from '@/features/legacy/types';
import { AppError } from '@/utils/errors/app-error';

function fields(overrides: Partial<LegacyItemFields> = {}): LegacyItemFields {
    return { ...emptyLegacyItemFields('accounts'), title: 'Compte', ...overrides };
}

function item(publicId: string, section: LegacySection, sortOrder: number): LegacyItem {
    return {
        publicId,
        section,
        title: publicId,
        body: null,
        location: null,
        sortOrder,
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: null
    };
}

/** Pire cas : 3 octets UTF-8 par unité UTF-16, + iv (12) et tag (16), base64url, préfixe `enc:d1:`. */
function worstCipherLength(chars: number): number {
    return 'enc:d1:'.length + Math.ceil(((chars * 3 + 28) * 4) / 3);
}

describe('limites du dossier', () => {
    it('le chiffré tient toujours dans les limites du serveur', () => {
        expect(worstCipherLength(LEGACY_TITLE_MAX)).toBeLessThanOrEqual(512);
        for (const max of [LEGACY_BODY_MAX, LEGACY_LOCATION_MAX, LEGACY_INTRO_MAX])
            expect(worstCipherLength(max)).toBeLessThanOrEqual(8192);
    });

    it('titre obligatoire et borné, textes vides ramenés à null', () => {
        expect(buildLegacyItemPlain(fields({ title: '   ' }))).toEqual({ ok: false, code: 'titleRequired', field: 'title' });
        expect(buildLegacyItemPlain(fields({ title: 'x'.repeat(LEGACY_TITLE_MAX + 1) }))).toMatchObject({ code: 'titleTooLong' });
        expect(buildLegacyItemPlain(fields({ title: 'x'.repeat(LEGACY_TITLE_MAX) }))).toMatchObject({ ok: true });
        expect(buildLegacyItemPlain(fields({ body: 'x'.repeat(LEGACY_BODY_MAX + 1) }))).toMatchObject({ code: 'bodyTooLong' });
        expect(buildLegacyItemPlain(fields({ location: 'x'.repeat(LEGACY_LOCATION_MAX + 1) }))).toMatchObject({ code: 'locationTooLong' });
        expect(buildLegacyItemPlain(fields({ section: 'nope' as LegacySection }))).toMatchObject({ code: 'sectionInvalid' });
        expect(buildLegacyItemPlain(fields({ title: '  Compte  ', body: '  ', location: ' Classeur ' }))).toEqual({
            ok: true,
            value: { section: 'accounts', title: 'Compte', body: null, location: 'Classeur', link: null }
        });
    });

    it('lien vers une entité : nature connue, identifiant conforme, copie bornée (illisible : telle quelle)', () => {
        const link = { entityType: 'account' as const, entityPublicId: ' ACC-1 ', snapshot: '{"v":1,"name":"x"}' };
        expect(buildLegacyItemPlain(fields({ link }))).toMatchObject({ ok: true, value: { link: { ...link, entityPublicId: 'ACC-1' } } });
        expect(buildLegacyItemPlain(fields({ link: { ...link, entityType: 'nope' as never } }))).toEqual({
            ok: false,
            code: 'linkInvalid',
            field: 'link'
        });
        expect(buildLegacyItemPlain(fields({ link: { ...link, entityPublicId: 'a/b' } }))).toMatchObject({ code: 'linkInvalid' });
        expect(buildLegacyItemPlain(fields({ link: { ...link, entityPublicId: 'x'.repeat(37) } }))).toMatchObject({ code: 'linkInvalid' });
        expect(buildLegacyItemPlain(fields({ link: { ...link, snapshot: 'x'.repeat(LEGACY_SNAPSHOT_MAX + 1) } }))).toMatchObject({
            code: 'snapshotTooLong'
        });
        const cipher = `enc:d1:${'A'.repeat(9000)}`;
        expect(buildLegacyItemPlain(fields({ link: { ...link, snapshot: cipher } }))).toMatchObject({
            ok: true,
            value: { link: { snapshot: cipher } }
        });
        expect(buildLegacyItemPlain(fields({ link: { ...link, snapshot: '' } }))).toMatchObject({
            ok: true,
            value: { link: { snapshot: null } }
        });
    });

    it('la copie en clair, au pire, tient dans la limite chiffrée du serveur', () => {
        expect(worstCipherLength(LEGACY_SNAPSHOT_MAX)).toBeLessThanOrEqual(8192);
    });

    it('une valeur illisible (enc:d1:) passe telle quelle, sans contrôle de longueur', () => {
        const cipher = `enc:d1:${'A'.repeat(600)}`;
        expect(buildLegacyItemPlain(fields({ title: cipher, body: cipher }))).toEqual({
            ok: true,
            value: { section: 'accounts', title: cipher, body: cipher, location: null, link: null }
        });
    });

    it('introduction : vide → null, bornée', () => {
        expect(buildLegacyIntro('  ')).toEqual({ ok: true, value: null });
        expect(buildLegacyIntro(' Bonjour ')).toEqual({ ok: true, value: 'Bonjour' });
        expect(buildLegacyIntro('x'.repeat(LEGACY_INTRO_MAX + 1))).toEqual({ ok: false, code: 'introTooLong', field: 'intro' });
    });

    it('formulaire modifié ou non', () => {
        const saved = { ...item('a', 'accounts', 1), title: 'Compte', location: 'Classeur' };
        expect(isLegacyItemDirty(saved, legacyItemToFields(saved))).toBe(false);
        expect(isLegacyItemDirty(saved, { ...legacyItemToFields(saved), section: 'pension' })).toBe(true);
        expect(isLegacyItemDirty(saved, { ...legacyItemToFields(saved), body: 'Nouveau' })).toBe(true);
        const link = { entityType: 'file' as const, entityPublicId: 'F1', snapshot: null };
        expect(isLegacyItemDirty(saved, { ...legacyItemToFields(saved), link })).toBe(true);
        const linked = { ...saved, entityType: 'file' as const, entityPublicId: 'F1', snapshot: null };
        expect(isLegacyItemDirty(linked, { ...legacyItemToFields(linked), link })).toBe(false);
    });
});

describe('parties, ordre et complétude', () => {
    it('14 parties dans l’ordre de l’API, chacune avec son icône', () => {
        expect(LEGACY_SECTIONS).toEqual([
            'essentials',
            'originals',
            'accounts',
            'pension',
            'insurance',
            'property',
            'debts',
            'contracts',
            'valuables',
            'digital',
            'people',
            'gifts',
            'wishes',
            'incapacity'
        ]);
        for (const section of LEGACY_SECTIONS) expect(LEGACY_SECTION_ICONS[section]).toBeTruthy();
        expect(isLegacySection('wishes')).toBe(true);
        expect(isLegacySection('will')).toBe(false);
    });

    it('trie par partie puis sortOrder et compte les parties remplies', () => {
        const items = [item('c', 'pension', 1), item('b', 'essentials', 2), item('a', 'essentials', 1)];
        expect(sortLegacyItems(items).map((entry) => entry.publicId)).toEqual(['a', 'b', 'c']);
        expect(itemsOfSection(items, 'essentials').map((entry) => entry.publicId)).toEqual(['a', 'b']);
        expect(filledSectionCount(items)).toBe(2);
        const completeness = sectionCompleteness(items);
        expect(completeness).toHaveLength(14);
        expect(completeness[0]).toEqual({ section: 'essentials', count: 2, filled: true });
        expect(completeness[1]).toEqual({ section: 'originals', count: 0, filled: false });
    });

    it('déplace d’un cran, refuse les bords', () => {
        const list = [item('a', 'debts', 1), item('b', 'debts', 2), item('c', 'debts', 3)];
        expect(movedOrder(list, 'b', -1)).toEqual(['b', 'a', 'c']);
        expect(movedOrder(list, 'b', 1)).toEqual(['a', 'c', 'b']);
        expect(movedOrder(list, 'a', -1)).toBeNull();
        expect(movedOrder(list, 'c', 1)).toBeNull();
        expect(movedOrder(list, 'z', 1)).toBeNull();
    });
});

describe('chemins et offre', () => {
    it('reconnaît la page en /app et en démo', () => {
        expect(LEGACY_PATHS.dossier).toBe('/app/planning/dossier-proches');
        expect(isLegacyPath('/app/planning/dossier-proches')).toBe(true);
        expect(isLegacyPath('/demo/planning/dossier-proches?x=1')).toBe(true);
        expect(isLegacyPath('/app/planning/objectifs')).toBe(false);
    });

    it('lit l’offre requise d’une erreur PLAN_REQUIRED', () => {
        const error = new AppError('Offre requise.', 403, 'PLAN_REQUIRED', { featureCode: 'legacy.prepare', requiredPlanCode: 'solo' });
        expect(legacyPlanRequirementFrom(error)).toEqual({ featureCode: 'legacy.prepare', requiredPlanCode: 'solo' });
        expect(legacyPlanRequirementFrom(new AppError('x', 403, 'PLAN_REQUIRED'))?.featureCode).toBe(LEGACY_PREPARE_FEATURE);
        expect(legacyPlanRequirementFrom(new AppError('x', 403, 'STEP_UP_REQUIRED'))).toBeNull();
    });
});
