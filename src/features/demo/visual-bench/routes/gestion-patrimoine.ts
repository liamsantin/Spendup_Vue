import type { BenchRoute } from '../index';
import type {
    ApplyCategorizationRulesPayload,
    ApplyCategorizationRulesResult,
    CategorizationRuleSample
} from '@/features/categorization-rules/types';
import type { RealEstateDocument, RealEstateListResult, RealEstateRental, RentalStatus } from '@/features/real-estate/types';

/**
 * Banc visuel — réponses simulées de la zone « gestion-patrimoine ». Données fixes (aucune date du jour, aucun hasard).
 *
 * Appels verrouillés par la démo (403) : application des règles de catégorisation.
 *
 * Jeux de données (`replaces`, actifs seulement avec `test.use({ benchData: [...] })`) :
 * - `gestion-patrimoine-immobilier` : documents et baux du bien ASTFLAT (la démo répond toujours par des listes vides).
 */

type Candidate = Omit<CategorizationRuleSample, 'rulePublicId'> & {
    /** Déjà rangée dans une autre catégorie : modifiée seulement avec l’option « remplacer ». */
    categorized: boolean;
};

/**
 * Transactions de Sacha dont le libellé contient « MIGROS » : trois achats importés sans catégorie et un repas rangé en
 * Sorties (remplacé seulement sur demande). Les deux courses Migros de la démo (TXN0003, TXN0009), déjà rangées en
 * Supermarché, sont reconnues mais jamais modifiées.
 */
const MIGROS: readonly Candidate[] = [
    {
        transactionPublicId: 'TXNMIG4',
        operationDate: '2026-12-09',
        label: 'MIGROS ONLINE',
        amount: 38.6,
        type: 'depense',
        categorized: false
    },
    {
        transactionPublicId: 'TXNMIG5',
        operationDate: '2026-12-02',
        label: 'MIGROS RESTAURANT',
        amount: 18.9,
        type: 'depense',
        categorized: true
    },
    {
        transactionPublicId: 'TXNMIG3',
        operationDate: '2026-11-27',
        label: 'MIGROS M LAUSANNE GARE',
        amount: 54.8,
        type: 'depense',
        categorized: false
    },
    {
        transactionPublicId: 'TXNMIG2',
        operationDate: '2026-11-12',
        label: 'MIGROS M OUCHY',
        amount: 23.15,
        type: 'depense',
        categorized: false
    }
];

/** TXN0003 et TXN0009 : reconnues, déjà dans la catégorie posée par la règle. */
const ALREADY_SET = 2;

/** `POST /api/categorization-rules/apply` : simulation (`dryRun`) puis application, avec ou sans remplacement. */
function applyRules(body: unknown): ApplyCategorizationRulesResult {
    const payload = (body ?? {}) as Partial<ApplyCategorizationRulesPayload>;
    const rulePublicId = payload.rulePublicId ?? 'RGLMIGR';
    const samples = MIGROS.filter((candidate) => payload.overwrite === true || !candidate.categorized).map((candidate) => ({
        transactionPublicId: candidate.transactionPublicId,
        operationDate: candidate.operationDate,
        label: candidate.label,
        amount: candidate.amount,
        type: candidate.type,
        rulePublicId
    }));
    return { matched: MIGROS.length + ALREADY_SET, updated: samples.length, dryRun: payload.dryRun !== false, samples };
}

/** Instant de création des fiches simulées (fixe). */
const CREATED_AT = '2026-03-02T09:00:00.000Z';

/** Lot unique du bien de la démo (`UNIT001`, « Appartement ») ; `null` = bien entier. */
const FLAT_UNIT = 'UNIT001';

/**
 * Baux de l’appartement de Lausanne, dans l’ordre du serveur (actifs, à venir, suspendus, terminés) : chaque statut
 * une fois, un bail lié à un revenu récurrent, un bail sur le bien entier, un bail sans charges ni dépôt.
 */
const RENTALS: readonly RealEstateRental[] = [
    {
        publicId: 'RNT0MAR',
        tenantTierPublicId: 'TIERMAR',
        tenantName: 'Marie Dubois',
        unitPublicId: FLAT_UNIT,
        startDate: '2025-04-01',
        endDate: null,
        monthlyRent: 1850,
        monthlyCharges: 220,
        deposit: 5550,
        currency: 'CHF',
        status: 'active',
        storedStatus: 'active',
        recurringIncomePublicId: 'RINLOY1',
        notes: null,
        createdAt: CREATED_AT,
        updatedAt: null
    },
    {
        publicId: 'RNT0DOC',
        tenantTierPublicId: 'TIERDOC',
        tenantName: 'Dr Alain Rochat',
        unitPublicId: null,
        startDate: '2027-01-01',
        endDate: '2029-12-31',
        monthlyRent: 2100,
        monthlyCharges: 250,
        deposit: 6300,
        currency: 'CHF',
        status: 'aVenir',
        storedStatus: 'active',
        recurringIncomePublicId: null,
        notes: 'Bail signé le 28 novembre 2026.',
        createdAt: CREATED_AT,
        updatedAt: '2026-11-28T16:20:00.000Z'
    },
    {
        publicId: 'RNT0CRX',
        tenantTierPublicId: 'TIERCRX',
        tenantName: 'Croix-Rouge vaudoise',
        unitPublicId: FLAT_UNIT,
        startDate: '2026-03-01',
        endDate: null,
        monthlyRent: 900,
        monthlyCharges: null,
        deposit: null,
        currency: 'CHF',
        status: 'suspendue',
        storedStatus: 'suspendue',
        recurringIncomePublicId: null,
        notes: 'Local de stockage, loyer suspendu pendant les travaux.',
        createdAt: CREATED_AT,
        updatedAt: '2026-10-05T08:00:00.000Z'
    },
    {
        publicId: 'RNT0OLD',
        tenantTierPublicId: 'TIERMAR',
        tenantName: 'Marie Dubois',
        unitPublicId: FLAT_UNIT,
        startDate: '2023-04-01',
        endDate: '2025-03-31',
        monthlyRent: 1780,
        monthlyCharges: 200,
        deposit: 5340,
        currency: 'CHF',
        status: 'terminee',
        storedStatus: 'terminee',
        recurringIncomePublicId: null,
        notes: null,
        createdAt: CREATED_AT,
        updatedAt: null
    }
];

/** `GET …/real-estate/rentals[?status=]` : filtre par statut effectif, comme l’API. */
function listRentals(query: URLSearchParams): RealEstateListResult<RealEstateRental> {
    const status = query.get('status') as RentalStatus | null;
    const items = RENTALS.filter((rental) => !status || rental.status === status).map((rental) => ({ ...rental }));
    return { items, totalCount: items.length };
}

/** Documents du bien : un par type courant, un nom différent du fichier, un document sans date. */
const DOCUMENTS: readonly RealEstateDocument[] = [
    {
        publicId: 'RED0ACT',
        name: 'Acte de vente',
        documentType: 'acteVente',
        documentDate: '2019-06-28',
        notes: null,
        unitPublicId: null,
        file: { publicId: 'FILEACT', nameOriginal: 'acte-vente-lausanne.pdf', sizeBytes: 2_480_312, mimeType: 'application/pdf' },
        createdAt: CREATED_AT,
        updatedAt: null
    },
    {
        publicId: 'RED0BAI',
        name: 'bail-dubois-2025.pdf',
        documentType: 'contratBail',
        documentDate: '2025-03-12',
        notes: null,
        unitPublicId: FLAT_UNIT,
        file: { publicId: 'FILEBAI', nameOriginal: 'bail-dubois-2025.pdf', sizeBytes: 412_880, mimeType: 'application/pdf' },
        createdAt: CREATED_AT,
        updatedAt: null
    },
    {
        publicId: 'RED0ASS',
        name: 'Police bâtiment 2026',
        documentType: 'assurance',
        documentDate: '2026-01-05',
        notes: 'Renouvelée chaque janvier.',
        unitPublicId: null,
        file: { publicId: 'FILEASS', nameOriginal: 'police-assurance-2026.pdf', sizeBytes: 198_144, mimeType: 'application/pdf' },
        createdAt: CREATED_AT,
        updatedAt: null
    },
    {
        publicId: 'RED0PLN',
        name: 'Plan du 3e étage',
        documentType: 'plan',
        documentDate: null,
        notes: null,
        unitPublicId: FLAT_UNIT,
        file: { publicId: 'FILEPLN', nameOriginal: 'plan-etage-3.jpg', sizeBytes: 1_204_224, mimeType: 'image/jpeg' },
        createdAt: CREATED_AT,
        updatedAt: null
    }
];

function listDocuments(): RealEstateListResult<RealEstateDocument> {
    return { items: DOCUMENTS.map((document) => ({ ...document, file: { ...document.file } })), totalCount: DOCUMENTS.length };
}

/** Jeu de données des documents et baux d’un bien (`test.use({ benchData: [IMMOBILIER] })`). */
const IMMOBILIER = 'gestion-patrimoine-immobilier';

export const routes: BenchRoute[] = [
    { method: 'POST', pattern: '/api/categorization-rules/apply', respond: (_params, _query, body) => applyRules(body) },
    {
        method: 'GET',
        pattern: '/api/assets/:id/real-estate/rentals',
        replaces: IMMOBILIER,
        respond: (_params, query) => listRentals(query)
    },
    { method: 'GET', pattern: '/api/assets/:id/real-estate/documents', replaces: IMMOBILIER, respond: () => listDocuments() }
];
