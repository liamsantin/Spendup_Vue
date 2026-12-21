import type { TaxProvision } from '@/features/tax/provision';
import type { BenchRoute } from '../index';

/**
 * Banc visuel — réponses simulées de la zone « planning ». Données fixes.
 *
 * Les simulateurs verrouillés de la démo publique (provision d'impôts, LAMal, remboursement, aides, intérêts composés,
 * retraite) sont servis par la démo elle-même : aucun appel ne répond 403. Seuls des jeux de données (`replaces`)
 * remplacent ici une réponse de la démo, pour montrer une variante qu'elle ne produit pas.
 */

/**
 * Provision fondée sur une décision de taxation : la démo n'a pas de décision (déclaration 2026 non déposée), d'où l'état
 * « saisie » seulement. Décision 2025 (impôts cantonal, communal et fédéral), acomptes de l'année payés de janvier à
 * septembre.
 */
const PROVISION_DECISION: TaxProvision = {
    source: 'decision',
    referenceYear: 2025,
    returnPublicId: 'TAX2025',
    annualAmount: 11652.4,
    monthlyAmount: 971.05,
    paid: 8740,
    remaining: 2912.4,
    reference: null,
    currency: 'CHF'
};

export const routes: BenchRoute[] = [
    {
        method: 'GET',
        pattern: '/api/tax-returns/provision',
        replaces: 'planning-provision-decision',
        respond: () => ({ ...PROVISION_DECISION })
    }
];
