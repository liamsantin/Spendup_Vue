import type { BenchRoute } from '../index';
import type {
    ApplyCategorizationRulesPayload,
    ApplyCategorizationRulesResult,
    CategorizationRuleSample
} from '@/features/categorization-rules/types';

/** Banc visuel — réponses simulées des appels verrouillés par la démo (zone « gestion-patrimoine »). Données fixes. */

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

export const routes: BenchRoute[] = [
    { method: 'POST', pattern: '/api/categorization-rules/apply', respond: (_params, _query, body) => applyRules(body) }
];
