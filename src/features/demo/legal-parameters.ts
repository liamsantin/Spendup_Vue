import type { LegalParameter, LegalParameters } from '@/features/aids/types';
import { AppError } from '@/utils/errors/app-error';

/**
 * Paramètres légaux de la démo : copie des montants 2025, 2026 et 2027 du catalogue de l’API (`LegalParameterCatalogue`),
 * sourcés (2026 vérifiée le 2026-11-21, 2025 et 2027 le 2026-12-04). À mettre à jour en même temps que l’API chaque novembre.
 */
const OFAS_AMOUNTS_2025 = 'https://www.newsd.admin.ch/newsd/message/attachments/89311.pdf';
const OFAS_AMOUNTS_2026 = 'https://www.bsv.admin.ch/dam/fr/sd-web/sAgdISSXenMT/f_Betr%C3%A4ge%202026.pdf';
const OFAS_AMOUNTS_2027 = 'https://www.bsv.admin.ch/dam/fr/sd-web/7b0mzel2zpRw/f_Montants-valables_2027_bf.pdf';
const OFAS_SYNOPTIC = 'https://www.bsv.admin.ch/dam/fr/sd-web/pOeFN0JP-S5E/tableau-synoptique-securite-sociale-suisse.pdf';
const OFAS_FAMILY_2026 = 'https://www.bsv.admin.ch/dam/fr/sd-web/acU7RgJgeisY/Arten%20und%20Ans%C3%A4tze%20der%20Familienzulagen_2026.pdf';
const LPP_ART_14 = 'https://www.fedlex.admin.ch/eli/cc/1983/797_797_797/fr';
const OPP2_ART_12 = 'https://www.fedlex.admin.ch/eli/cc/1984/543_543_543/fr';
const LAFAM_ART_5 = 'https://www.fedlex.admin.ch/eli/cc/2008/51/fr';
const PRIMINFO = 'https://www.priminfo.admin.ch/fr/faq';
const OFSP_COST_SHARING = 'https://www.bag.admin.ch/fr/assurance-maladie-participation-aux-couts-pour-assures-domicilies-en-suisse';
const THIRTEENTH_PENSION_NOTE = 'Versée 13 fois par an depuis décembre 2026 (13e rente = 1/12 des rentes de l’année).';

/** Ce qui change d’une année à l’autre (même découpage que `YearSources` côté API). */
interface YearSources {
    verified: string;
    ofas: string;
    lpp: string;
    familyAllowances: string;
    pillar3aMaxWithLpp: number;
    pillar3aMaxWithoutLpp: number;
    avsPensionMin: number;
    avsPensionMax: number;
    avsNote: string | null;
    lamalFranchiseNote: string | null;
    familyAllowanceNote: string;
    /** Montants limites LPP obligatoires (art. 2, 7 et 8), adaptés avec la rente AVS maximale. */
    lppLimits: { entryThreshold: number; coordinationDeduction: number; minCoordinatedSalary: number; maxSalary: number };
    lppMinInterestRate: number;
    lppInterestNote: string | null;
    /** Source du plafond couple quand elle diffère de ofas (2026 : tableau synoptique). */
    coupleCapSource?: string;
}

function build(y: YearSources): LegalParameter[] {
    const amount = (
        key: string,
        label: string,
        value: number,
        unit: string,
        source: string,
        note: string | null = null
    ): LegalParameter => ({
        key,
        label,
        value,
        values: null,
        unit,
        source,
        verifiedAt: y.verified,
        note
    });
    const list = (key: string, label: string, values: number[], source: string, note: string | null = null): LegalParameter => ({
        key,
        label,
        value: null,
        values,
        unit: 'CHF/an',
        source,
        verifiedAt: y.verified,
        note
    });
    return [
        amount('pillar3aMaxWithLpp', 'Plafond 3e pilier a, affilié à une caisse de pension', y.pillar3aMaxWithLpp, 'CHF/an', y.ofas),
        amount('pillar3aMaxWithoutLpp', 'Plafond 3e pilier a, sans caisse de pension', y.pillar3aMaxWithoutLpp, 'CHF/an', y.ofas),
        amount('pillar3aRateWithoutLpp', 'Part du revenu déductible en 3e pilier a, sans caisse de pension', 20, '%', y.ofas),
        amount('avsPensionMin', 'Rente de vieillesse AVS complète minimale', y.avsPensionMin, 'CHF/mois', y.ofas, y.avsNote),
        amount('avsPensionMax', 'Rente de vieillesse AVS complète maximale', y.avsPensionMax, 'CHF/mois', y.ofas, y.avsNote),
        amount(
            'avsCoupleCap',
            'Plafond des deux rentes AVS d’un couple (150 % de la rente maximale)',
            y.avsPensionMax * 1.5,
            'CHF/mois',
            y.coupleCapSource ?? y.ofas
        ),
        amount(
            'lppMinConversionRate',
            'Taux de conversion minimal LPP (partie obligatoire)',
            6.8,
            '%',
            y.lpp,
            'Minimum légal ; le taux de la caisse de pension peut être différent.'
        ),
        amount('lppEntryThreshold', 'LPP : salaire annuel minimal (seuil d’entrée)', y.lppLimits.entryThreshold, 'CHF/an', y.ofas),
        amount('lppCoordinationDeduction', 'LPP : déduction de coordination', y.lppLimits.coordinationDeduction, 'CHF/an', y.ofas),
        amount('lppMinCoordinatedSalary', 'LPP : salaire coordonné minimal', y.lppLimits.minCoordinatedSalary, 'CHF/an', y.ofas),
        amount('lppMaxSalary', 'LPP : limite supérieure du salaire annuel', y.lppLimits.maxSalary, 'CHF/an', y.ofas),
        amount(
            'lppMinInterestRate',
            'LPP : taux d’intérêt minimal de l’avoir de vieillesse obligatoire',
            y.lppMinInterestRate,
            '%',
            OPP2_ART_12,
            y.lppInterestNote ?? 'Minimum légal sur la partie obligatoire ; la caisse de pension peut servir davantage.'
        ),
        {
            ...list(
                'lppOldAgeCreditRates',
                'LPP : bonifications de vieillesse en % du salaire coordonné (25-34, 35-44, 45-54, 55-65 ans)',
                [7, 10, 15, 18],
                LPP_ART_14,
                'LPP, art. 16 ; l’âge est la différence entre l’année civile et l’année de naissance. Taux minimaux : la caisse peut prévoir davantage.'
            ),
            unit: '%'
        },
        amount('lamalOrdinaryFranchise', 'Franchise ordinaire LAMal, adulte', 300, 'CHF/an', PRIMINFO, y.lamalFranchiseNote),
        list('lamalOptionalFranchises', 'Franchises à option LAMal, adulte', [500, 1000, 1500, 2000, 2500], PRIMINFO),
        amount('lamalQuotePartRate', 'Quote-part LAMal au-delà de la franchise', 10, '%', OFSP_COST_SHARING),
        amount('lamalQuotePartMaxAdult', 'Plafond annuel de la quote-part LAMal, adulte', 700, 'CHF/an', OFSP_COST_SHARING),
        amount('lamalQuotePartMaxChild', 'Plafond annuel de la quote-part LAMal, enfant', 350, 'CHF/an', OFSP_COST_SHARING),
        list(
            'lamalChildFranchises',
            'Franchises LAMal, enfant (0 = franchise ordinaire)',
            [0, 100, 200, 300, 400, 500, 600],
            PRIMINFO,
            'Pas de franchise ordinaire pour un enfant : elle vaut 0 ; les options vont de 100 à 600 CHF par pas de 100.'
        ),
        amount(
            'familyAllowanceChildMin',
            'Allocation pour enfant, minimum fédéral',
            215,
            'CHF/mois',
            y.familyAllowances,
            y.familyAllowanceNote
        ),
        amount(
            'familyAllowanceTrainingMin',
            'Allocation de formation professionnelle, minimum fédéral',
            268,
            'CHF/mois',
            y.familyAllowances,
            y.familyAllowanceNote
        )
    ];
}

/** Montants limites LPP 2025, inchangés en 2026 (fiches OFAS des montants valables). */
const LPP_LIMITS_2025_2026 = { entryThreshold: 22680, coordinationDeduction: 26460, minCoordinatedSalary: 3780, maxSalary: 90720 };

const YEARS = new Map<number, LegalParameter[]>([
    [
        2025,
        build({
            verified: '2026-12-04',
            ofas: OFAS_AMOUNTS_2025,
            lpp: LPP_ART_14,
            familyAllowances: LAFAM_ART_5,
            pillar3aMaxWithLpp: 7258,
            pillar3aMaxWithoutLpp: 36288,
            avsPensionMin: 1260,
            avsPensionMax: 2520,
            avsNote: null,
            lamalFranchiseNote: null,
            familyAllowanceNote: 'Minimum fédéral relevé au 1er janvier 2025 (LAFam, art. 5) ; plusieurs cantons versent davantage.',
            lppLimits: LPP_LIMITS_2025_2026,
            lppMinInterestRate: 1.25,
            lppInterestNote: null
        })
    ],
    [
        2026,
        build({
            verified: '2026-11-21',
            ofas: OFAS_AMOUNTS_2026,
            lpp: OFAS_SYNOPTIC,
            familyAllowances: OFAS_FAMILY_2026,
            pillar3aMaxWithLpp: 7258,
            pillar3aMaxWithoutLpp: 36288,
            avsPensionMin: 1260,
            avsPensionMax: 2520,
            avsNote: THIRTEENTH_PENSION_NOTE,
            lamalFranchiseNote: 'Hausse à 400 CHF mise en consultation par le Conseil fédéral le 13.03.2026 ; à suivre.',
            familyAllowanceNote: 'Minimum fédéral ; plusieurs cantons versent davantage.',
            lppLimits: LPP_LIMITS_2025_2026,
            lppMinInterestRate: 1.25,
            lppInterestNote: null,
            coupleCapSource: OFAS_SYNOPTIC
        })
    ],
    [
        2027,
        build({
            verified: '2026-12-04',
            ofas: OFAS_AMOUNTS_2027,
            lpp: LPP_ART_14,
            familyAllowances: LAFAM_ART_5,
            pillar3aMaxWithLpp: 7373,
            pillar3aMaxWithoutLpp: 36864,
            avsPensionMin: 1280,
            avsPensionMax: 2560,
            avsNote: THIRTEENTH_PENSION_NOTE,
            lamalFranchiseNote:
                'Pas de hausse décidée au 04.12.2026 (projet à 400 CHF en consultation depuis le 13.03.2026) ; à revérifier.',
            familyAllowanceNote:
                'Minimum fédéral inchangé au 1er janvier 2027 (aucune adaptation trouvée au 04.12.2026) ; plusieurs cantons versent davantage.',
            lppLimits: { entryThreshold: 23040, coordinationDeduction: 26880, minCoordinatedSalary: 3840, maxSalary: 92160 },
            lppMinInterestRate: 2,
            lppInterestNote: 'Relevé de 1,25 % à 2 % par le Conseil fédéral le 04.11.2026 ; texte de l’OPP 2 à revérifier au recueil.'
        })
    ]
]);

const KNOWN_YEARS = [...YEARS.keys()].sort((a, b) => a - b);
const FIRST_YEAR = KNOWN_YEARS[0];

/** Même contrat que `GET /api/legal-parameters` : année demandée, année servie, repli explicite sur la dernière année connue. */
export function demoLegalParameters(year: number | null): LegalParameters {
    const requested = year ?? new Date().getFullYear();
    if (!Number.isInteger(requested) || requested < 1900 || requested > 2200) {
        throw new AppError('L’année doit être comprise entre 1900 et 2200.', 400);
    }
    if (requested < FIRST_YEAR) throw new AppError(`Aucun paramètre légal avant ${FIRST_YEAR}.`, 400);
    const served = KNOWN_YEARS.filter((y) => y <= requested).at(-1) ?? FIRST_YEAR;
    const isFallback = requested !== served;
    return {
        requestedYear: requested,
        year: served,
        isFallback,
        notice: isFallback ? `Les valeurs de ${requested} ne sont pas encore publiées : valeurs de l’année ${served}.` : null,
        items: YEARS.get(served) ?? []
    };
}
