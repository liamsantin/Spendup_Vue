import { beforeEach, describe, expect, it } from 'vitest';
import { handleDemoRequest } from '@/features/demo/handle';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import type { TaxPillar3a, TaxReturn, TaxReturnListResult, TaxSuggestionList, TaxThemes } from '@/features/tax/types';

describe('démo : impôts', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('sert une déclaration 2026 entamée avec ses sous-totaux', () => {
        const list = handleDemoRequest('GET', '/api/tax-returns') as TaxReturnListResult;
        expect(list.items.map((item) => item.year)).toEqual([2026]);
        expect(list.items[0].filledCount).toBeGreaterThan(0);

        const tax = handleDemoRequest('GET', '/api/tax-returns/TAX2026') as TaxReturn;
        const cantonal = tax.subtotals.find((item) => item.competence === 'cantonal');
        expect(cantonal?.income).toBe(74400);
        expect(cantonal?.deductions).toBe(9058);
        expect(cantonal?.netIncome).toBe(65342);
        expect(tax.gaps).not.toContain('income.employed');
    });

    it('T10 : crée une déclaration, une seconde nommée la même année, et refuse un canton inconnu', () => {
        const created = handleDemoRequest('POST', '/api/tax-returns', { year: 2024, canton: 'ge' }) as { declaration: TaxReturn };
        expect(created.declaration).toMatchObject({ canton: 'GE', name: null });
        const second = handleDemoRequest('POST', '/api/tax-returns', { year: 2024, canton: 'VD', name: ' Brouillon ' }) as {
            declaration: TaxReturn;
        };
        expect(second.declaration.name).toBe('Brouillon');
        const { items } = handleDemoRequest('GET', '/api/tax-returns') as { items: { year: number; name: string | null }[] };
        expect(items.filter((item) => item.year === 2024).map((item) => item.name)).toEqual([null, 'Brouillon']);
        expect(() => handleDemoRequest('POST', '/api/tax-returns', { year: 2023, canton: 'XX' })).toThrow();
    });

    const header = (extra: object = {}) => ({
        canton: 'VD',
        couple: false,
        status: 'enCours',
        taxpayerNumber: null,
        notes: null,
        name: null,
        person1: { officialName: 'Démo', firstName: 'Sacha', vn: null, municipality: null, job: null },
        person2: null,
        ...extra
    });

    it('le justificatif d’exemple d’une transaction s’ouvre (bug n° 233)', async () => {
        const content = handleDemoRequest('GET', '/api/files/FILEDEN/content') as Blob;
        expect(content.type).toBe('application/pdf');
        expect(await content.text()).toContain('(Dentiste) Tj');
    });

    it('un fichier supprimé de la bibliothèque laisse le libellé de la pièce, sans lien (bug n° 231)', () => {
        const source = demoDb().transactions.find((tx) => tx.files.length)!;
        const file = source.files[0];
        const filed = handleDemoRequest('POST', '/api/tax-returns/TAX2026/documents', {
            filePublicId: file.publicId,
            lineCode: null
        }) as TaxReturn;
        expect(filed.documents[0]).toMatchObject({ filePublicId: file.publicId, fileName: file.nameOriginal });
        source.files = [];
        demoDb().files = demoDb().files.filter((item) => item.publicId !== file.publicId);
        const tax = handleDemoRequest('GET', '/api/tax-returns/TAX2026') as TaxReturn;
        expect(tax.documents[0]).toMatchObject({ filePublicId: '', fileName: file.nameOriginal });
    });

    it('T10 : garde les montants de la personne 2 quand on décoche « Couple »', () => {
        const amount = (value: number | null) =>
            handleDemoRequest('PUT', '/api/tax-returns/TAX2026/amounts/income.employed', { person: '2', amount: value }) as TaxReturn;
        handleDemoRequest('PUT', '/api/tax-returns/TAX2026', header({ couple: true }));
        amount(30000);
        expect(() => handleDemoRequest('PUT', '/api/tax-returns/TAX2026', header())).toThrow(
            "Efface d'abord les montants de la personne 2."
        );
        amount(null);
        expect(handleDemoRequest('PUT', '/api/tax-returns/TAX2026', header())).toMatchObject({ couple: false });
    });

    it('T10 : la provision compte les tranches payées de l’année en cours, pas celles du dossier de la décision', () => {
        const year = new Date().getFullYear();
        const past = handleDemoRequest('POST', '/api/tax-returns', { year: year - 1, canton: 'VD' }) as { declaration: TaxReturn };
        const id = past.declaration.publicId;
        handleDemoRequest('PUT', `/api/tax-returns/${id}`, header({ status: 'deposee' }));
        const paid = (amount: number) => ({ competence: 'cantonal', dueDate: `${year}-01-31`, amount, paidAmount: amount, paidAt: null });
        handleDemoRequest('POST', `/api/tax-returns/${id}/installments`, paid(5000));
        const decision = { competence: 'cantonal', kind: 'assessment', issuedAt: `${year}-06-20`, totalTax: 6000 };
        handleDemoRequest('POST', `/api/tax-returns/${id}/assessments`, decision);
        const current = handleDemoRequest('POST', '/api/tax-returns', { year, canton: 'VD' }) as { declaration: TaxReturn };
        handleDemoRequest('POST', `/api/tax-returns/${current.declaration.publicId}/installments`, paid(700));
        expect(handleDemoRequest('GET', '/api/tax-returns/provision')).toMatchObject({
            referenceYear: year - 1,
            annualAmount: 6000,
            paid: 700,
            remaining: 5300
        });
    });

    it('T7 : une déclaration commune refusée ou figée n’accepte plus aucune écriture', () => {
        const open = () =>
            (
                handleDemoRequest('POST', '/api/tax-returns', {
                    year: 2025,
                    canton: 'VD',
                    joint: true,
                    partnerMemberPublicId: 'MEMBRE1'
                }) as { declaration: TaxReturn }
            ).declaration.publicId;
        const writes: [string, string, object][] = [
            ['PUT', '', header()],
            ['PUT', '/amounts/income.employed', { person: '1', amount: 10 }],
            ['PUT', '/amounts', { items: [{ code: 'income.employed', person: '1', amount: 10 }] }],
            ['POST', '/entries', { kind: 'child', person: '1', title: 'Léa' }],
            ['POST', '/entries/report', { kind: 'employment', person: '1' }],
            ['POST', '/suggestions/accept', { code: 'income.employed', person: '1', competence: 'both', amount: 10 }],
            ['POST', '/checklist/generate', {}],
            ['POST', '/documents', { filePublicId: 'X', lineCode: null }],
            ['POST', '/installments', { competence: 'cantonal', dueDate: '2025-03-31', amount: 10 }],
            ['POST', '/assessments', { competence: 'cantonal', kind: 'assessment', issuedAt: '2026-06-20', totalTax: 10 }],
            ['POST', '/corrections', { code: 'income.employed', person: '1', competence: 'both', amount: 1, reason: 'x' }],
            ['POST', '/cancel-filing', {}],
            ['DELETE', '', {}]
        ];
        const refused = (id: string) => {
            for (const [method, rest, body] of writes) {
                expect(() => handleDemoRequest(method, `/api/tax-returns/${id}${rest}`, body), `${method} ${rest}`).toThrow(
                    'Cette déclaration commune est figée.'
                );
            }
            expect((handleDemoRequest('GET', `/api/tax-returns/${id}`) as TaxReturn).publicId).toBe(id);
        };
        const first = open();
        expect(() => handleDemoRequest('PUT', `/api/tax-returns/${first}`, header({ couple: true }))).toThrow('pas encore accepté');
        handleDemoRequest('POST', `/api/tax-returns/${first}/refuse`);
        refused(first);

        // le foyer se dissout : la déclaration acceptée se fige
        const second = open();
        handleDemoRequest('POST', `/api/tax-returns/${second}/accept`);
        handleDemoRequest('DELETE', '/api/family');
        refused(second);
    });

    it('exige un ressort pour une ligne dédoublée et refuse la personne 2 hors couple', () => {
        const base = '/api/tax-returns/TAX2026/amounts';
        expect(() =>
            handleDemoRequest('PUT', `${base}/deduction.donations`, { person: '1', competence: 'cantonal', amount: 100 })
        ).toThrow();
        expect(() => handleDemoRequest('PUT', `${base}/deduction.health`, { person: '1', competence: null, amount: 100 })).toThrow();
        expect(() => handleDemoRequest('PUT', `${base}/income.other`, { person: '2', competence: null, amount: 100 })).toThrow();

        const tax = handleDemoRequest('PUT', `${base}/deduction.donations`, { person: '1', competence: null, amount: 250 }) as TaxReturn;
        expect(tax.subtotals.find((item) => item.competence === 'federal')?.deductions).toBe(9308);

        const cleared = handleDemoRequest('PUT', `${base}/deduction.donations`, {
            person: '1',
            competence: null,
            amount: null
        }) as TaxReturn;
        expect(cleared.gaps).toContain('deduction.donations');
    });

    it('propose des montants depuis le foyer et les inscrit comme acceptés', () => {
        const list = handleDemoRequest('GET', '/api/tax-returns/TAX2026/suggestions') as TaxSuggestionList;
        expect(list.items.some((item) => item.code === 'income.employed')).toBe(false);
        const allowances = list.items.find((item) => item.code === 'income.allowances');
        expect(allowances?.amount).toBe(3864);
        expect(allowances?.source).toBe('recurringIncome');
        expect(allowances?.sources?.map((item) => item.publicId)).toEqual(['RINALL1']);

        const tax = handleDemoRequest('POST', '/api/tax-returns/TAX2026/suggestions/accept', allowances) as TaxReturn;
        const value = tax.sections.flatMap((s) => s.lines).find((l) => l.code === 'income.allowances')?.values[0];
        expect(value?.origin).toBe('propositionAcceptee');
        const after = handleDemoRequest('GET', '/api/tax-returns/TAX2026/suggestions') as TaxSuggestionList;
        expect(after.items.some((item) => item.code === 'income.allowances')).toBe(false);
    });

    it('accepte plusieurs propositions d’un coup, tout ou rien', () => {
        const items = [
            { code: 'income.unemployment', person: '1', competence: 'both', amount: 1000, origin: 'importee' },
            { code: 'income.securities', person: '1', competence: 'both', amount: 20 }
        ];
        // une case répétée refuse toute la demande : rien n'est inscrit
        expect(() =>
            handleDemoRequest('POST', '/api/tax-returns/TAX2026/suggestions/accept-many', { items: [...items, items[0]] })
        ).toThrow();
        const untouched = handleDemoRequest('GET', '/api/tax-returns/TAX2026') as TaxReturn;
        expect(untouched.sections.flatMap((s) => s.lines).find((l) => l.code === 'income.securities')?.values).toEqual([]);

        const tax = handleDemoRequest('POST', '/api/tax-returns/TAX2026/suggestions/accept-many', { items }) as TaxReturn;
        const lines = tax.sections.flatMap((s) => s.lines);
        expect(lines.find((l) => l.code === 'income.unemployment')?.values[0]?.origin).toBe('importee');
        expect(lines.find((l) => l.code === 'income.securities')?.values[0]?.origin).toBe('propositionAcceptee');
        expect(lines.find((l) => l.code === 'income.securities')?.values[0]?.amount).toBe(20);
    });

    it('crée l’année suivante sans montant, avec les fiches et les pièces attendues', () => {
        const created = handleDemoRequest('POST', '/api/tax-returns/TAX2026/next-year', {}) as { declaration: TaxReturn };
        const next = created.declaration;
        expect(next.year).toBe(2027);
        expect(next.previousPublicId).toBe('TAX2026');
        expect(next.sections.flatMap((s) => s.lines).every((l) => l.values.length === 0)).toBe(true);
        expect(next.entries.map((e) => [e.kind, e.amount])).toEqual([['employment', null]]);
        const codes = next.checklist.map((item) => item.code);
        expect(codes.some((code) => code.startsWith('employment:'))).toBe(true);
        expect(codes).toContain('deduction.pillar3a');
        expect(next.checklist.every((item) => !item.received)).toBe(true);

        const ticked = handleDemoRequest('PUT', `/api/tax-returns/${next.publicId}/checklist/deduction.pillar3a`, {
            complete: true
        }) as TaxReturn;
        expect(ticked.checklist.find((item) => item.code === 'deduction.pillar3a')?.received).toBe(true);
        const list = handleDemoRequest('GET', '/api/tax-returns') as {
            items: { publicId: string; checklistReceived: number; checklistTotal: number }[];
        };
        const row = list.items.find((item) => item.publicId === next.publicId);
        expect(row?.checklistReceived).toBe(1);
        expect(row?.checklistTotal).toBe(next.checklist.length);
    });

    it('reporte le total d’une fiche immeuble sur deux lignes', () => {
        handleDemoRequest('POST', '/api/tax-returns/TAX2026/entries', {
            kind: 'property',
            person: '1',
            title: 'Appartement Lausanne',
            detail: null,
            amount: 640000,
            secondaryAmount: 0
        });
        const tax = handleDemoRequest('POST', '/api/tax-returns/TAX2026/entries/report', { kind: 'property', person: '1' }) as TaxReturn;
        const lines = tax.sections.flatMap((s) => s.lines);
        expect(lines.find((l) => l.code === 'asset.property')?.values[0].amount).toBe(640000);
        expect(lines.find((l) => l.code === 'income.property')?.values[0].amount).toBe(0);
    });

    it('supprime une déclaration et sert un PDF', () => {
        const pdf = handleDemoRequest('GET', '/api/tax-returns/TAX2026/pdf') as Blob;
        expect(pdf.type).toBe('application/pdf');
        expect(pdf.size).toBeGreaterThan(200);
        handleDemoRequest('DELETE', '/api/tax-returns/TAX2026');
        expect((handleDemoRequest('GET', '/api/tax-returns') as TaxReturnListResult).totalCount).toBe(0);
    });

    it('exporte en CSV (un montant par ligne) et en JSON (dossier complet)', async () => {
        const csv = handleDemoRequest('GET', '/api/tax-returns/TAX2026/export?format=csv') as Blob;
        const text = await csv.text();
        // Blob.text() retire le BOM au d\u00e9codage : on le v\u00e9rifie sur les octets
        expect([...new Uint8Array(await csv.arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
        expect(text.split('\r\n')[0]).toBe('section;code;ligne;personne;ressort;montant;devise;origine');
        expect(text).toContain(';income.employed;');
        const json = handleDemoRequest('GET', '/api/tax-returns/TAX2026/export?format=json') as Blob;
        expect(JSON.parse(await json.text()).publicId).toBe('TAX2026');
    });

    it('indique le profil cantonal retenu : aucun pour VD, JU 2025 repris (signalé) pour 2026 et 2027', () => {
        const vd = handleDemoRequest('GET', '/api/tax-returns/TAX2026') as TaxReturn;
        expect(vd.profile).toBeNull();
        expect(vd.federalProfile).toMatchObject({ canton: 'CH', year: 2025, status: 'draft', otherYear: true });
        const ju = (handleDemoRequest('POST', '/api/tax-returns', { year: 2027, canton: 'JU' }) as { declaration: TaxReturn }).declaration;
        expect(ju.profile).toMatchObject({
            canton: 'JU',
            year: 2025,
            status: 'draft',
            otherYear: true,
            officialSoftware: 'JuraTax',
            frozen: false
        });
    });

    it('enregistre l’état civil et le mode de taxation, et les reprend l’année suivante', () => {
        const base = '/api/tax-returns/TAX2026';
        const header = handleDemoRequest('GET', base) as TaxReturn;
        expect(header.civilStatus).toBeNull();
        expect(header.taxationMode).toBe('ordinaire');
        const body = {
            canton: header.canton,
            couple: header.couple,
            status: header.status,
            taxpayerNumber: header.taxpayerNumber,
            notes: header.notes,
            name: header.name,
            person1: header.person1,
            person2: header.person2
        };
        expect(() => handleDemoRequest('PUT', base, { ...body, civilStatus: 'concubin', taxationMode: 'ordinaire' })).toThrow();
        const saved = handleDemoRequest('PUT', base, { ...body, civilStatus: 'marie', taxationMode: 'source' }) as TaxReturn;
        expect(saved.civilStatus).toBe('marie');
        expect(saved.taxationMode).toBe('source');
        const next = (handleDemoRequest('POST', `${base}/next-year`, {}) as { declaration: TaxReturn }).declaration;
        expect(next.civilStatus).toBe('marie');
        expect(next.taxationMode).toBe('source');
    });

    it('saisit les totaux guidés d’un coup, tout ou rien', () => {
        const created = handleDemoRequest('POST', '/api/tax-returns', { year: 2024, canton: 'JU' }) as { declaration: TaxReturn };
        const base = `/api/tax-returns/${created.declaration.publicId}/amounts`;
        expect(() =>
            handleDemoRequest('PUT', base, {
                items: [
                    { code: 'income.employed', person: '1', competence: null, amount: 1 },
                    { code: 'income.employed', person: '1', competence: null, amount: 2 }
                ]
            })
        ).toThrow();
        const tax = handleDemoRequest('PUT', base, {
            items: [
                { code: 'income.employed', person: '1', competence: null, amount: 72000 },
                { code: 'deduction.pillar3a', person: '1', competence: 'cantonal', amount: 7258 },
                { code: 'deduction.pillar3a', person: '1', competence: 'federal', amount: 7258 }
            ]
        }) as TaxReturn;
        const lines = tax.sections.flatMap((s) => s.lines);
        expect(lines.find((l) => l.code === 'income.employed')?.values[0]).toMatchObject({ amount: 72000, origin: 'saisie' });
        expect(lines.find((l) => l.code === 'deduction.pillar3a')?.values).toHaveLength(2);
    });

    it('verrouille une déclaration déposée et la corrige ligne par ligne, avec un motif', () => {
        const base = '/api/tax-returns/TAX2026';
        const header = handleDemoRequest('GET', base) as TaxReturn;
        const body = {
            canton: header.canton,
            couple: header.couple,
            taxpayerNumber: header.taxpayerNumber,
            notes: header.notes,
            name: header.name,
            person1: header.person1,
            person2: header.person2
        };
        expect(() => handleDemoRequest('PUT', base, { ...body, status: 'deposee', submissionDate: '2999-01-01' })).toThrow();

        const filed = handleDemoRequest('PUT', base, { ...body, status: 'deposee', submissionDate: '2026-03-30' }) as TaxReturn;
        expect(filed.federalProfile?.frozen).toBe(true);
        expect(filed.locked).toBe(true);
        expect(filed.submissionDate).toBe('2026-03-30');

        expect(() => handleDemoRequest('PUT', `${base}/amounts/income.other`, { person: '1', competence: null, amount: 1 })).toThrow();
        expect(() =>
            handleDemoRequest('POST', `${base}/suggestions/accept`, { code: 'income.other', person: '1', competence: 'both', amount: 1 })
        ).toThrow();
        expect(() => handleDemoRequest('PUT', base, { ...body, status: 'enCours' })).toThrow();

        const correct = { code: 'income.employed', person: '1', competence: null, amount: 1 };
        expect(() => handleDemoRequest('POST', `${base}/corrections`, { ...correct, reason: '  ' })).toThrow();
        const corrected = handleDemoRequest('POST', `${base}/corrections`, { ...correct, reason: 'Certificat rectifié' }) as TaxReturn;
        const employed = corrected.sections.flatMap((s) => s.lines).find((l) => l.code === 'income.employed')?.values[0];
        expect(employed?.amount).toBe(1);
        expect(corrected.corrections[0]).toMatchObject({ code: 'income.employed', amount: 1, reason: 'Certificat rectifié' });
        expect(corrected.corrections[0].previous).not.toBe(1);
        expect(() => handleDemoRequest('POST', `${base}/corrections`, { ...correct, reason: 'Même montant' })).toThrow();

        const archived = handleDemoRequest('PUT', base, { ...body, status: 'archivee' }) as TaxReturn;
        expect(archived.locked).toBe(true);
        const row = (handleDemoRequest('GET', '/api/tax-returns') as TaxReturnListResult).items[0];
        expect(row.locked).toBe(true);

        const reopened = handleDemoRequest('POST', `${base}/cancel-filing`, {}) as TaxReturn;
        expect(reopened.locked).toBe(false);
        expect(reopened.status).toBe('preteARecopier');
        expect(reopened.submissionDate).toBeNull();
        expect(reopened.corrections).toHaveLength(1);
        expect(() => handleDemoRequest('POST', `${base}/cancel-filing`, {})).toThrow();
        handleDemoRequest('PUT', `${base}/amounts/income.other`, { person: '1', competence: null, amount: 1 });
    });
});

describe('démo : impôts, plafonds 3a et couple', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('sert les plafonds 3a fédéraux de l’année, et aucun hors catalogue', () => {
        const pillar = handleDemoRequest('GET', '/api/tax-returns/TAX2026/pillar3a') as TaxPillar3a;
        expect(pillar.limitsAvailable).toBe(true);
        expect(pillar.limitsOrigin).toBe('federal');
        const withLpp = pillar.limits.find((item) => item.appliesTo === 'employeeWithPillar2');
        expect(withLpp?.maxAmount).toBe(7258);
        expect(withLpp?.remaining).toBe(Math.max(0, 7258 - pillar.paid));
        expect(pillar.limits.find((item) => item.appliesTo === 'withoutPillar2')?.percentOfIncome).toBe(20);
    });

    it('en couple, propose les lignes communes aux deux personnes', () => {
        const tax = demoDb().taxReturns.find((item) => item.publicId === 'TAX2026');
        if (!tax) throw new Error('dossier de démo absent');
        tax.couple = true;
        const list = handleDemoRequest('GET', '/api/tax-returns/TAX2026/suggestions') as TaxSuggestionList;
        const debts = list.items.find((item) => item.code === 'liability.debts');
        if (debts) expect(debts.person).toBe('1+2');
        const allowances = list.items.find((item) => item.code === 'income.allowances');
        expect(allowances?.person).toBe('1');
    });
});

describe('démo : thèmes (garde par enfant, reçu des dons)', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    const give = (id: string, body: object) =>
        handleDemoRequest('PUT', `/api/transactions/${id}/tax-nature`, body) as { beneficiary?: string | null };
    const themes = () => handleDemoRequest('GET', '/api/tax-returns/TAX2026/themes') as TaxThemes;

    it('totalise la garde par enfant et efface l’enfant avec la nature', () => {
        expect(give('TXN0011', { taxNature: 'childcare', beneficiary: ' Léa ' }).beneficiary).toBe('Léa');
        const care = themes().items.find((item) => item.nature === 'childcare');
        expect(care?.beneficiaries?.find((entry) => entry.name === 'Léa')?.total).toBe(care?.total);
        expect(give('TXN0011', { taxNature: 'medicalExpense', beneficiary: 'Léa' }).beneficiary).toBeNull();
    });

    it('garde l’IBAN et l’éligibilité aux dons d’un tiers à la création et à la modification', () => {
        const body = {
            name: 'WWF',
            nature: 'organization',
            email: null,
            phone: null,
            website: null,
            notes: null,
            roles: [],
            person: null,
            company: null,
            organization: null,
            bank: null
        };
        const created = handleDemoRequest('POST', '/api/tiers', { ...body, iban: 'CH9300762011623852957', donationEligible: true }) as {
            publicId: string;
            iban: string | null;
            donationEligible: boolean;
        };
        expect(created).toMatchObject({ iban: 'CH9300762011623852957', donationEligible: true });
        const kept = handleDemoRequest('PUT', `/api/tiers/${created.publicId}`, { ...body, iban: 'CH4431999123000889012' });
        expect(kept).toMatchObject({ iban: 'CH4431999123000889012', donationEligible: true });
        const off = handleDemoRequest('PUT', `/api/tiers/${created.publicId}`, { ...body, donationEligible: false }) as {
            donationEligible: boolean;
        };
        expect(off.donationEligible).toBe(false);
    });
});

describe('démo : suggestion de nature d’après le tiers', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    const suggest = (tier: string, type = 'depense') =>
        handleDemoRequest('GET', `/api/tax-natures/suggest-for-tier?tierPublicId=${tier}&type=${type}`) as {
            taxNature: string | null;
            source: string | null;
        };

    it('propose « don » pour un organisme éligible, la nature la plus confirmée sinon, rien pour un inconnu', () => {
        const tiers = (handleDemoRequest('GET', '/api/tiers') as { items: { publicId: string }[] }).items;
        const body = {
            name: 'WWF',
            nature: 'organization',
            email: null,
            phone: null,
            website: null,
            notes: null,
            roles: [],
            person: null,
            company: null,
            organization: null,
            bank: null
        };
        const wwf = handleDemoRequest('POST', '/api/tiers', { ...body, donationEligible: true }) as { publicId: string };
        expect(suggest(wwf.publicId)).toEqual({ taxNature: 'donation', source: 'eligible' });
        expect(suggest(wwf.publicId, 'revenu').taxNature).toBeNull();
        expect(suggest('inconnu').taxNature).toBeNull();
        expect(tiers.length).toBeGreaterThan(0);

        const [first] = tiers;
        const tx = demoDbTransactionWithTier(first.publicId);
        if (tx) {
            handleDemoRequest('PUT', `/api/transactions/${tx}/tax-nature`, { taxNature: 'medicalExpense' });
            expect(suggest(first.publicId)).toEqual({ taxNature: 'medicalExpense', source: 'history' });
        }
    });
});

function demoDbTransactionWithTier(tierPublicId: string): string | null {
    return demoDb().transactions.find((row) => row.tierPublicId === tierPublicId && row.type === 'depense')?.publicId ?? null;
}
