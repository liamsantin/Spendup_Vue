import { beforeEach, describe, expect, it } from 'vitest';
import { handleDemoRequest } from '@/features/demo/handle';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import type { ExchangeEntry, ExchangePendingList, ExchangeSummary, ExchangeThread } from '@/features/exchanges/types';
import { uploadDemoFile } from '@/features/demo/files';
import { contractDurationMonths } from '@/features/demo/exchanges';
import type { Contract } from '@/features/contracts/types';
import { VAULT_PREFIX } from '@/features/vault/types';

/** Roadmap Échanges, phase 2 : fil d’une personne rejoué en mémoire. */
describe('démo — fil d’échanges', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('sert le fil de Marc avec la déclaration de remboursement et le solde des dettes ouvertes', () => {
        const thread = handleDemoRequest('GET', '/api/exchanges?with=FRDMARC') as ExchangeThread;
        expect(thread.person).toMatchObject({ publicId: 'FRDMARC', isFriend: true, canExchange: true });
        expect(thread.retentionDays).toBe(30);
        expect(thread.items[0]).toMatchObject({ kind: 'repaymentDeclared', direction: 'received', canAck: true });
        expect(thread.openDebtCount).toBeGreaterThan(0);
        expect(thread.openDebtBalance[0]).toMatchObject({ currency: 'CHF' });

        const summary = handleDemoRequest('GET', '/api/exchanges/summary') as ExchangeSummary;
        expect(summary.items).toContainEqual({ userPublicId: 'FRDMARC', pendingCount: 2, repaymentsToConfirm: 1 });
        const pending = handleDemoRequest('GET', '/api/exchanges/pending') as ExchangePendingList;
        expect(summary.items).toContainEqual({ userPublicId: 'FRDCHLO', pendingCount: 3, repaymentsToConfirm: 0 });
        expect(pending.items.map((item) => item.entry.publicId)).toEqual([
            'EXCMARCBUDGET',
            'EXCMARCFILE',
            'EXCCHLOSHARE',
            'EXCCHLONETFLIX',
            'EXCCHLOTIER'
        ]);
        expect(pending.items[0].from.publicId).toBe('FRDMARC');
    });

    it('accuse réception, puis refuse une valeur inconnue et une personne hors lien', () => {
        const acked = handleDemoRequest('PUT', '/api/exchanges/EXCMARC/ack', { ack: 'thanks' }) as ExchangeEntry;
        expect(acked.ack).toBe('thanks');
        expect(acked.ackAt).not.toBeNull();
        expect(() => handleDemoRequest('PUT', '/api/exchanges/EXCMARC/ack', { ack: 'bof' })).toThrow(/invalide/);
        expect(() => handleDemoRequest('GET', '/api/exchanges?with=FRDINCONNU')).toThrow(/introuvable/);
    });

    it('écrit une entrée quand on conteste puis relance', () => {
        handleDemoRequest('POST', '/api/shared-debts/SHDMARC/declared-repayment/contest');
        handleDemoRequest('POST', '/api/shared-debts/SHDMARC/remind');
        const kinds = demoDb()
            .exchanges.filter((entry) => entry.withUserPublicId === 'FRDMARC')
            .map((entry) => `${entry.kind}:${entry.direction}`);
        expect(kinds).toEqual(expect.arrayContaining(['repaymentContested:sent', 'debtReminder:sent', 'repaymentDeclared:received']));
    });

    it('prévisualise puis accepte le ticket de Marc : la copie arrive dans les fichiers', async () => {
        const before = demoDb().files.length;
        const blob = handleDemoRequest('GET', '/api/exchanges/EXCMARCFILE/content') as Blob;
        expect(blob.type).toBe('application/pdf');
        expect(new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer())).startsWith('%PDF')).toBe(true);

        const accepted = handleDemoRequest('POST', '/api/exchanges/EXCMARCFILE/accept') as ExchangeEntry;
        expect(accepted).toMatchObject({ status: 'accepted', canAccept: false });
        expect(demoDb().files).toHaveLength(before + 1);
        expect(demoDb().files.find((f) => f.publicId === accepted.copiedRefPublicId)?.nameOriginal).toBe('ticket-restaurant.pdf');
        expect(() => handleDemoRequest('GET', '/api/exchanges/EXCMARCFILE/content')).toThrow(/introuvable/);
        expect(() => handleDemoRequest('POST', '/api/exchanges/EXCMARCFILE/refuse')).toThrow(/attend plus/);
    });

    it('envoie un fichier à Marc puis le retire ; refuse le Coffre et une note trop longue', () => {
        const file = uploadDemoFile(new File(['%PDF-1.4'], 'facture.pdf', { type: 'application/pdf' }));
        const sent = handleDemoRequest('POST', '/api/exchanges', {
            recipientUserPublicId: 'FRDMARC',
            kind: 'file',
            filePublicId: file.publicId,
            note: 'Pour toi'
        }) as ExchangeEntry;
        expect(sent).toMatchObject({ status: 'pending', direction: 'sent', canWithdraw: true, note: 'Pour toi' });
        expect(sent.file?.name).toBe(file.nameOriginal);
        expect(() => handleDemoRequest('POST', `/api/exchanges/${sent.publicId}/accept`)).toThrow(/introuvable/);

        const withdrawn = handleDemoRequest('POST', `/api/exchanges/${sent.publicId}/withdraw`) as ExchangeEntry;
        expect(withdrawn).toMatchObject({ status: 'withdrawn', canWithdraw: false });

        // nom chiffré par le Coffre : le nom lisible part avec la demande, sinon l'envoi est refusé
        const clearName = file.nameOriginal;
        const sendFile = (extra: object = {}) =>
            handleDemoRequest('POST', '/api/exchanges', {
                recipientUserPublicId: 'FRDMARC',
                kind: 'file',
                filePublicId: file.publicId,
                ...extra
            }) as ExchangeEntry;
        file.nameOriginal = `${VAULT_PREFIX}abc`;
        expect(sendFile({ fileName: ' facture.pdf ' }).file?.name).toBe('facture.pdf');
        expect(() => sendFile()).toThrow(/nom de ce fichier est chiffré/);
        file.nameOriginal = clearName;
        expect(sendFile({ fileName: 'autre.pdf' }).file?.name).toBe(clearName);

        file.encrypted = true;
        expect(() =>
            handleDemoRequest('POST', '/api/exchanges', { recipientUserPublicId: 'FRDMARC', kind: 'file', filePublicId: file.publicId })
        ).toThrow(/ne peut pas/);
        file.encrypted = false;
        expect(() =>
            handleDemoRequest('POST', '/api/exchanges', {
                recipientUserPublicId: 'FRDMARC',
                kind: 'file',
                filePublicId: file.publicId,
                note: 'x'.repeat(281)
            })
        ).toThrow(/280/);
        expect(() => handleDemoRequest('POST', '/api/exchanges', { recipientUserPublicId: 'FRDMARC', kind: 'tier' })).toThrow(
            /introuvable/
        );
        expect(() => handleDemoRequest('POST', '/api/exchanges', { recipientUserPublicId: 'FRDMARC', kind: 'budgetTemplate' })).toThrow(
            /au moins un budget/
        );
    });

    /** Phase 4 : fiche tiers reçue de Chloé (amie et membre du foyer), acceptée telle quelle puis en double. */
    it('accepte la fiche tiers de Chloé : un tiers personnel sans rôle ni lien', () => {
        const pending = handleDemoRequest('GET', '/api/exchanges/pending') as ExchangePendingList;
        const entry = pending.items.find((item) => item.entry.publicId === 'EXCCHLOTIER')!;
        expect(entry.from).toMatchObject({ isFriend: true, isHouseholdMember: true });
        expect(entry.entry.tier).toMatchObject({ name: 'Garage du Lac', nature: 'company', nameTaken: false });

        const accepted = handleDemoRequest('POST', '/api/exchanges/EXCCHLOTIER/accept', {}) as ExchangeEntry;
        expect(accepted.status).toBe('accepted');
        const copy = demoDb().tiers.find((tier) => tier.publicId === accepted.copiedRefPublicId);
        expect(copy).toMatchObject({ name: 'Garage du Lac', roles: [], isFamily: false, bank: null, notes: 'Demander Luca.' });
    });

    it('envoie un tiers sans sa note ni ses champs chiffrés ; le double se renomme ou ne crée rien', () => {
        const source = demoDb().tiers.find((tier) => !tier.isFamily && tier.notes)!;
        source.iban = 'enc:v1:' + 'A'.repeat(40);
        const sent = handleDemoRequest('POST', '/api/exchanges', {
            recipientUserPublicId: 'FRDMARC',
            kind: 'tier',
            tierPublicId: source.publicId
        }) as ExchangeEntry;
        expect(sent.tier).toMatchObject({ name: source.name, notes: null, iban: null, protectedOmitted: true });
        source.name = 'Autre nom';
        expect(demoDb().exchanges.find((item) => item.publicId === sent.publicId)?.tier?.name).not.toBe('Autre nom');

        const withNote = handleDemoRequest('POST', '/api/exchanges', {
            recipientUserPublicId: 'FRDMARC',
            kind: 'tier',
            tierPublicId: source.publicId,
            includeNote: true
        }) as ExchangeEntry;
        expect(withNote.tier?.notes).toBe(source.notes);

        // reçu en double : nom déjà pris chez moi
        demoDb().exchanges.unshift({ ...demoDb().exchanges.find((item) => item.publicId === 'EXCCHLOTIER')!, publicId: 'EXCDUP' });
        handleDemoRequest('POST', '/api/exchanges/EXCCHLOTIER/accept', {});
        const thread = handleDemoRequest('GET', '/api/exchanges?with=FRDCHLO') as ExchangeThread;
        expect(thread.items.find((item) => item.publicId === 'EXCDUP')?.tier?.nameTaken).toBe(true);
        expect(() => handleDemoRequest('POST', '/api/exchanges/EXCDUP/accept', {})).toThrow(/déjà un tiers/);
        const renamed = handleDemoRequest('POST', '/api/exchanges/EXCDUP/accept', { onDuplicate: 'rename' }) as ExchangeEntry;
        expect(demoDb().tiers.find((tier) => tier.publicId === renamed.copiedRefPublicId)?.name).toBe('Garage du Lac (2)');
    });

    /** Phase 5 : modèle de catégories, fusion par nom dans le plan personnel. */
    it('envoie des catégories sans nature fiscale ; à l’acceptation, une catégorie déjà présente est reprise', () => {
        const sent = handleDemoRequest('POST', '/api/exchanges', {
            recipientUserPublicId: 'FRDMARC',
            kind: 'categoryTemplate',
            categoryPublicId: 'CATFOOD'
        }) as ExchangeEntry;
        expect(sent.categoryTemplate).toMatchObject({ name: 'Courses', type: 'depense' });
        expect(sent.categoryTemplate?.children.map((child) => child.name)).toEqual(['Supermarché', 'Marché', 'Boulangerie']);
        expect(JSON.stringify(sent.categoryTemplate)).not.toMatch(/taxNature/);

        // reçu tel quel : « Courses » existe déjà au même niveau et du même type, seule une nouvelle sous-catégorie arrive
        const received: ExchangeEntry = {
            ...sent,
            publicId: 'EXCCATIN',
            direction: 'received',
            categoryTemplate: {
                ...sent.categoryTemplate!,
                children: [...sent.categoryTemplate!.children, { ...sent.categoryTemplate!.children[0]!, name: 'Épicerie fine' }]
            }
        };
        demoDb().exchanges.unshift(received);
        const roots = demoDb().categories.length;
        const accepted = handleDemoRequest('POST', '/api/exchanges/EXCCATIN/accept', {}) as ExchangeEntry;
        expect(accepted.copiedRefPublicId).toBe('CATFOOD');
        expect(demoDb().categories).toHaveLength(roots);
        const food = demoDb().categories.find((category) => category.publicId === 'CATFOOD')!;
        expect(food.children.map((child) => child.name)).toEqual(['Supermarché', 'Marché', 'Boulangerie', 'Épicerie fine']);
    });

    /** Phase 5 : modèle de budget de Marc, revu ligne à ligne. */
    it('crée les budgets de Marc seulement après la revue, avec la catégorie choisie ou le chemin repris', () => {
        const budgets = demoDb().budgets.length;
        expect(() => handleDemoRequest('POST', '/api/exchanges/EXCMARCBUDGET/accept', {})).toThrow(/Revoyez/);
        expect(() => handleDemoRequest('POST', '/api/exchanges/EXCMARCBUDGET/accept', { lines: [{}, {}] })).toThrow(
            /Choisissez une catégorie/
        );
        expect(demoDb().budgets).toHaveLength(budgets);

        const accepted = handleDemoRequest('POST', '/api/exchanges/EXCMARCBUDGET/accept', {
            lines: [{ categoryPublicId: 'CATFOOD', limitAmount: 480, currency: 'CHF' }, { createFromPath: true }]
        }) as ExchangeEntry;

        expect(accepted.status).toBe('accepted');
        expect(demoDb().budgets).toHaveLength(budgets + 2);
        const courses = demoDb().budgets.find((budget) => budget.publicId === accepted.copiedRefPublicId)!;
        expect(courses).toMatchObject({ name: 'Courses', limitAmount: 480, categoryPublicId: 'CATFOOD' });
        expect(courses.startDate.endsWith('-01')).toBe(true);
        const loisirs = demoDb().categories.find((category) => category.name === 'Loisirs')!;
        const sport = loisirs.children.find((child) => child.name === 'Sport')!;
        expect(demoDb().budgets.find((budget) => budget.name === 'Sport')?.categoryPublicId).toBe(sport.publicId);
    });

    it('envoie un modèle de budget avec le chemin de la catégorie', () => {
        const sent = handleDemoRequest('POST', '/api/exchanges', {
            recipientUserPublicId: 'FRDMARC',
            kind: 'budgetTemplate',
            budgetPublicIds: ['BDGFOOD', 'BDGFUN1']
        }) as ExchangeEntry;
        expect(sent.budgetLines).toEqual([
            expect.objectContaining({ name: 'Courses', limitAmount: 500, categoryPath: ['Courses'], categoryType: 'depense' }),
            expect.objectContaining({ name: 'Sorties', categoryPath: ['Sorties'] })
        ]);
        expect(() =>
            handleDemoRequest('POST', '/api/exchanges', {
                recipientUserPublicId: 'FRDMARC',
                kind: 'budgetTemplate',
                budgetPublicIds: ['BDGINCONNU']
            })
        ).toThrow(/introuvable/);
    });

    it('accepte la dépense à partager de Chloé : une dette où je suis débiteur', () => {
        const before = demoDb().sharedDebts.length;
        const accepted = handleDemoRequest('POST', '/api/exchanges/EXCCHLOSHARE/accept') as ExchangeEntry;
        expect(accepted.status).toBe('accepted');
        expect(demoDb().sharedDebts).toHaveLength(before + 1);
        expect(demoDb().sharedDebts.find((d) => d.publicId === accepted.copiedRefPublicId)).toMatchObject({
            role: 'debtor',
            amount: 42.7,
            counterpart: { publicId: 'FRDCHLO' }
        });
    });

    it('ajoute la charge Netflix de Chloé sur le compte choisi, pas sans compte', () => {
        expect(() => handleDemoRequest('POST', '/api/exchanges/EXCCHLONETFLIX/accept', {})).toThrow(/compte/);
        const account = demoDb().accounts.find((a) => !a.isFamily)!;
        const accepted = handleDemoRequest('POST', '/api/exchanges/EXCCHLONETFLIX/accept', {
            accountPublicId: account.publicId,
            startDate: '2026-12-25'
        }) as ExchangeEntry;
        const created = handleDemoRequest('GET', `/api/recurring-expenses/${accepted.copiedRefPublicId}`) as {
            name: string;
            plannedAmount: number;
        };
        expect(created).toMatchObject({ name: 'Netflix Standard', plannedAmount: 17.9 });
    });

    it('le résultat d’outil de Marc se lit et s’accuse, sans acceptation', () => {
        const thread = handleDemoRequest('GET', '/api/exchanges?with=FRDMARC') as ExchangeThread;
        const tool = thread.items.find((item) => item.publicId === 'EXCMARCTOOL')!;
        expect(tool).toMatchObject({ status: 'sent', canAccept: false, canAck: true });
        expect(tool.toolResult?.results[1]).toMatchObject({ label: 'Capital final' });
        expect(() => handleDemoRequest('POST', '/api/exchanges/EXCMARCTOOL/accept')).toThrow(/attend plus/);
        expect((handleDemoRequest('PUT', '/api/exchanges/EXCMARCTOOL/ack', { ack: 'thanks' }) as ExchangeEntry).ack).toBe('thanks');
    });

    it('envoie règles, tags, objectif et résultat d’outil à Marc, en instantané', () => {
        const db = demoDb();
        const rule = handleDemoRequest('POST', '/api/categorization-rules', {
            name: 'COOP',
            labelContains: 'coop',
            sens: 'debit',
            categoryPublicId: db.categories.find((c) => c.type === 'depense')!.publicId
        }) as { publicId: string; labelContains: string };
        const sentRules = handleDemoRequest('POST', '/api/exchanges', {
            recipientUserPublicId: 'FRDMARC',
            kind: 'categorizationRules',
            categorizationRulePublicIds: [rule.publicId]
        }) as ExchangeEntry;
        expect(sentRules.categorizationRules?.[0]).toMatchObject({ labelContains: rule.labelContains });
        expect(sentRules.categorizationRules?.[0].categoryPath.length).toBeGreaterThan(0);

        const tag = db.tags[0]!;
        const sentTags = handleDemoRequest('POST', '/api/exchanges', {
            recipientUserPublicId: 'FRDMARC',
            kind: 'tags',
            tagPublicIds: [tag.publicId]
        }) as ExchangeEntry;
        expect(sentTags.tags).toEqual([{ name: tag.name, color: tag.color }]);

        const goal = handleDemoRequest('POST', '/api/savings-goals', { name: 'Vacances', targetAmount: 3000, currency: 'CHF' }) as {
            publicId: string;
            name: string;
            targetAmount: number;
        };
        const sentGoal = handleDemoRequest('POST', '/api/exchanges', {
            recipientUserPublicId: 'FRDMARC',
            kind: 'savingsGoal',
            savingsGoalPublicId: goal.publicId
        }) as ExchangeEntry;
        expect(sentGoal.savingsGoal).toMatchObject({ name: goal.name, targetAmount: goal.targetAmount });

        const tool = handleDemoRequest('POST', '/api/exchanges', {
            recipientUserPublicId: 'FRDMARC',
            kind: 'toolResult',
            toolResult: { tool: 'lamal', title: 'LAMal 2027', params: [], results: [{ label: 'Économie', value: '540 CHF' }] }
        }) as ExchangeEntry;
        expect(tool).toMatchObject({ status: 'sent', expiresAt: null, canWithdraw: false });
        expect(() =>
            handleDemoRequest('POST', '/api/exchanges', {
                recipientUserPublicId: 'FRDMARC',
                kind: 'toolResult',
                toolResult: { tool: 'casino', title: 'x', params: [], results: [{ label: 'a', value: 'b' }] }
            })
        ).toThrow(/Outil inconnu/);
    });

    /** Roadmap Contrats, phase 6 : un contrat part comme modèle (D8), le destinataire saisit ses dates. */
    it('envoie un contrat comme modèle et l’accepte avec ses propres dates', () => {
        const source = handleDemoRequest('POST', '/api/contracts', {
            name: 'Assurance ménage',
            type: 'assurance',
            startDate: '2025-01-01',
            endDate: '2025-12-31',
            renewalAuto: true,
            renewalMonths: 12,
            noticeValue: 3,
            noticeUnit: 'months',
            noticeTerm: 'term',
            contractNumber: 'POL-4242',
            notes: 'Franchise 200'
        }) as Contract;
        const sent = handleDemoRequest('POST', '/api/exchanges', {
            recipientUserPublicId: 'FRDMARC',
            kind: 'contract',
            contractPublicId: source.publicId
        }) as ExchangeEntry;
        expect(sent.contract).toMatchObject({ name: 'Assurance ménage', durationMonths: 12, renewalMonths: 12, noticeValue: 3 });
        expect(JSON.stringify(sent.contract)).not.toMatch(/POL-4242|Franchise|2025/);

        // la même entrée, vue du destinataire
        const received: ExchangeEntry = { ...sent, publicId: 'EXCTESTCTR', direction: 'received', canAccept: true, canWithdraw: false };
        demoDb().exchanges.unshift(received);
        const accepted = handleDemoRequest('POST', '/api/exchanges/EXCTESTCTR/accept', { startDate: '2026-03-01' }) as ExchangeEntry;
        const copy = handleDemoRequest('GET', `/api/contracts/${accepted.copiedRefPublicId}`) as Contract;
        expect(copy).toMatchObject({ startDate: '2026-03-01', endDate: '2027-02-28', contractNumber: null, notes: null });
    });

    it('durée d’un contrat : seulement des mois entiers', () => {
        expect(contractDurationMonths('2025-01-01', '2025-12-31')).toBe(12);
        expect(contractDurationMonths('2025-01-31', '2025-02-27')).toBe(1);
        expect(contractDurationMonths('2025-01-15', '2025-03-01')).toBeNull();
        expect(contractDurationMonths('2025-01-01', null)).toBeNull();
    });
});
