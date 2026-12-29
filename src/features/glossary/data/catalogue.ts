import type { GlossaryEntry } from '@/features/glossary/types';

/**
 * Glossaire : chaque terme s’appuie sur une page officielle, relue à la date `verifiedAt`.
 * Aucun montant ni taux qui change chaque année ou selon le canton n’est écrit dans les fiches : on dit qui le fixe.
 * Ordre : thèmes de `GLOSSARY_TOPICS`, puis ordre alphabétique du nom français ; les fichiers de langue suivent le même.
 * Une langue sans page officielle n’a pas d’adresse : l’interface ouvre alors la page française.
 */
const V = '2026-12-25';

export const GLOSSARY: readonly GlossaryEntry[] = [
    /* ── Santé ── */
    {
        id: 'supplementaryInsurance',
        topic: 'health',
        related: ['basicInsurance', 'sickPay'],
        source: {
            organization: 'ofsp',
            urls: {
                fr: 'https://www.bag.admin.ch/fr/assurance-maladie-assurances-complementaires',
                en: 'https://www.bag.admin.ch/en/health-insurance-supplementary-insurance',
                de: 'https://www.bag.admin.ch/de/krankenversicherung-zusatzversicherungen',
                it: 'https://www.bag.admin.ch/it/assicurazione-malattie-assicurazioni-complementari'
            },
            verifiedAt: V
        }
    },
    {
        id: 'basicInsurance',
        topic: 'health',
        related: ['premium', 'franchise', 'quotePart', 'accidentInsurance'],
        source: {
            organization: 'ofsp',
            urls: {
                fr: 'https://www.bag.admin.ch/fr/assurance-maladie-lessentiel-en-bref',
                en: 'https://www.bag.admin.ch/en/health-insurance-key-points-in-brief',
                de: 'https://www.bag.admin.ch/de/krankenversicherung-das-wichtigste-in-kuerze',
                it: 'https://www.bag.admin.ch/it/assicurazione-malattie-lessenziale-in-breve'
            },
            verifiedAt: V
        }
    },
    {
        id: 'franchise',
        topic: 'health',
        related: ['quotePart', 'premium', 'basicInsurance'],
        source: {
            organization: 'ofsp',
            urls: {
                fr: 'https://www.bag.admin.ch/fr/assurance-maladie-participation-aux-couts-pour-assures-domicilies-en-suisse',
                en: 'https://www.bag.admin.ch/en/health-insurance-co-payment-for-persons-resident-in-switzerland',
                de: 'https://www.bag.admin.ch/de/krankenversicherung-kostenbeteiligung-fuer-in-der-schweiz-wohnhafte-versicherte',
                it: 'https://www.bag.admin.ch/it/assicurazione-malattie-partecipazione-ai-costi-per-assicurati-domiciliati-in-svizzera'
            },
            verifiedAt: V
        }
    },
    {
        id: 'alternativeModels',
        topic: 'health',
        related: ['basicInsurance', 'premium', 'franchise'],
        source: {
            organization: 'ofsp',
            urls: {
                fr: 'https://www.bag.admin.ch/fr/assurance-maladie-assurances-impliquant-un-choix-limite-des-fournisseurs-de-prestations',
                en: 'https://www.bag.admin.ch/en/health-insurance-restricted-choice-of-providers',
                de: 'https://www.bag.admin.ch/de/krankenversicherung-versicherungsmodelle-mit-eingeschraenkter-wahl-der-leistungserbringer',
                it: 'https://www.bag.admin.ch/it/assicurazione-malattie-modelli-con-scelta-limitata'
            },
            verifiedAt: V
        }
    },
    {
        id: 'premium',
        topic: 'health',
        related: ['basicInsurance', 'premiumReduction', 'franchise', 'alternativeModels'],
        source: {
            organization: 'ofsp',
            urls: {
                fr: 'https://www.bag.admin.ch/fr/assurance-maladie-primes-et-participation-aux-couts',
                en: 'https://www.bag.admin.ch/en/health-insurance-premiums-and-co-payment',
                de: 'https://www.bag.admin.ch/de/krankenversicherung-praemien-und-kostenbeteiligung',
                it: 'https://www.bag.admin.ch/it/assicurazione-malattie-premi-e-partecipazione-ai-costi'
            },
            verifiedAt: V
        }
    },
    {
        id: 'quotePart',
        topic: 'health',
        related: ['franchise', 'basicInsurance', 'premium'],
        source: {
            organization: 'ofsp',
            urls: {
                fr: 'https://www.bag.admin.ch/fr/assurance-maladie-participation-aux-couts-pour-assures-domicilies-en-suisse',
                en: 'https://www.bag.admin.ch/en/health-insurance-co-payment-for-persons-resident-in-switzerland',
                de: 'https://www.bag.admin.ch/de/krankenversicherung-kostenbeteiligung-fuer-in-der-schweiz-wohnhafte-versicherte',
                it: 'https://www.bag.admin.ch/it/assicurazione-malattie-partecipazione-ai-costi-per-assicurati-domiciliati-in-svizzera'
            },
            verifiedAt: V
        }
    },
    {
        id: 'premiumReduction',
        topic: 'health',
        related: ['premium', 'basicInsurance', 'supplementaryBenefits'],
        source: {
            organization: 'ofsp',
            urls: {
                fr: 'https://www.bag.admin.ch/fr/assurance-maladie-reduction-des-primes',
                en: 'https://www.bag.admin.ch/en/health-insurance-premium-subsidies',
                de: 'https://www.bag.admin.ch/de/krankenversicherung-praemienverbilligung',
                it: 'https://www.bag.admin.ch/it/assicurazione-malattie-riduzione-dei-premi'
            },
            verifiedAt: V
        }
    },
    /* ── Prévoyance ── */
    {
        id: 'avs13',
        topic: 'retirement',
        related: ['avs', 'referenceAge', 'supplementaryBenefits'],
        source: {
            organization: 'ofas',
            urls: {
                fr: 'https://www.bsv.admin.ch/fr/misenoeuvre-13-rente-avs',
                de: 'https://www.bsv.admin.ch/de/umsetzung-13-ahv-rente',
                it: 'https://www.bsv.admin.ch/it/attuazione-13-rendita-avs'
            },
            verifiedAt: V
        }
    },
    {
        id: 'lpp',
        topic: 'retirement',
        related: ['threePillars', 'retirementAssets', 'pensionCertificate', 'coordinationDeduction', 'lppBuyback'],
        source: {
            organization: 'ofas',
            urls: {
                fr: 'https://www.bsv.admin.ch/fr/lpp-3e-pilier',
                en: 'https://www.bsv.admin.ch/en/occupational-pension-funds',
                de: 'https://www.bsv.admin.ch/de/bvg-3-saeule',
                it: 'https://www.bsv.admin.ch/it/lpp-3o-pilastro'
            },
            verifiedAt: V
        }
    },
    {
        id: 'pillar3a',
        topic: 'retirement',
        related: ['pillar3b', 'threePillars', 'referenceAge', 'lumpSumTax', 'taxableIncome'],
        source: {
            organization: 'ofas',
            urls: {
                fr: 'https://www.bsv.admin.ch/fr/le-troisieme-pilier',
                de: 'https://www.bsv.admin.ch/de/die-dritte-saeule',
                it: 'https://www.bsv.admin.ch/it/il-terzo-pilastro'
            },
            verifiedAt: V
        }
    },
    {
        id: 'pillar3b',
        topic: 'retirement',
        related: ['pillar3a', 'threePillars', 'wealthTax'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/retraite/prevoyance-vieillesse/prevoyance-privee-3e-pilier/',
                en: 'https://www.ch.ch/en/retirement/old-age-pension/the-3rd-pillar/',
                de: 'https://www.ch.ch/de/arbeit/altersvorsorge/3-saule--private-vorsorge-/',
                it: 'https://www.ch.ch/it/imposte-e-finanze/previdenza-per-la-vecchiaia/il-terzo-pilastro/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'referenceAge',
        topic: 'retirement',
        related: ['avs', 'avs13', 'pillar3a', 'conversionRate'],
        source: {
            organization: 'avs-ai',
            urls: {
                fr: 'https://www.ahv-iv.ch/p/31.f',
                en: 'https://www.ahv-iv.ch/p/31.e',
                de: 'https://www.ahv-iv.ch/p/31.d',
                it: 'https://www.ahv-iv.ch/p/31.i'
            },
            verifiedAt: V
        }
    },
    {
        id: 'ai',
        topic: 'retirement',
        related: ['avs', 'supplementaryBenefits', 'threePillars'],
        source: {
            organization: 'ofas',
            urls: {
                fr: 'https://www.bsv.admin.ch/fr/assurance-invalidite',
                en: 'https://www.bsv.admin.ch/en/invalidity-insurance',
                de: 'https://www.bsv.admin.ch/de/invalidenversicherung',
                it: 'https://www.bsv.admin.ch/it/assicurazione-invalidita'
            },
            verifiedAt: V
        }
    },
    {
        id: 'avs',
        topic: 'retirement',
        related: ['threePillars', 'referenceAge', 'avs13', 'supplementaryBenefits'],
        source: {
            organization: 'ofas',
            urls: {
                fr: 'https://www.bsv.admin.ch/fr/avs-apercu',
                en: 'https://www.bsv.admin.ch/en/old-age-and-survivors-insurance',
                de: 'https://www.bsv.admin.ch/de/ahv-uebersicht',
                it: 'https://www.bsv.admin.ch/it/avs-panoramica'
            },
            verifiedAt: V
        }
    },
    {
        id: 'retirementAssets',
        topic: 'retirement',
        related: ['lpp', 'conversionRate', 'pensionCertificate', 'coordinationDeduction'],
        source: {
            organization: 'ofas',
            urls: {
                fr: 'https://www.bsv.admin.ch/fr/prevoyance-vieillesse-prevoyance-professionnelle',
                en: 'https://www.bsv.admin.ch/en/old-age-provision-occupational-benefits-plan',
                de: 'https://www.bsv.admin.ch/de/altersvorsorge-beruflichen-vorsorge',
                it: 'https://www.bsv.admin.ch/it/previdenza-vecchiaia-previdenza-professionale'
            },
            verifiedAt: V
        }
    },
    {
        id: 'pensionCertificate',
        topic: 'retirement',
        related: ['lpp', 'retirementAssets', 'coordinationDeduction', 'lppBuyback'],
        source: {
            organization: 'ofas',
            urls: {
                fr: 'https://www.bsv.admin.ch/fr/glossaire-lpp',
                de: 'https://www.bsv.admin.ch/de/bvg-glossar',
                it: 'https://www.bsv.admin.ch/it/glossario-lpp'
            },
            verifiedAt: V
        }
    },
    {
        id: 'coordinationDeduction',
        topic: 'retirement',
        related: ['lpp', 'retirementAssets', 'pensionCertificate', 'grossNetSalary'],
        source: {
            organization: 'ofas',
            urls: {
                fr: 'https://www.bsv.admin.ch/fr/financement-de-la-prevoyance-professionnelle',
                en: 'https://www.bsv.admin.ch/en/financing-of-occupational-pension-funds',
                de: 'https://www.bsv.admin.ch/de/finanzierung-der-beruflichen-vorsorge',
                it: 'https://www.bsv.admin.ch/it/finanziamento-della-previdenza-professionale'
            },
            verifiedAt: V
        }
    },
    {
        id: 'homeOwnershipPromotion',
        topic: 'retirement',
        related: ['lpp', 'lppBuyback', 'pillar3a', 'mortgageRanks', 'lumpSumTax'],
        source: {
            organization: 'ofas',
            urls: {
                fr: 'https://www.bsv.admin.ch/fr/accession-a-la-propriete-du-logement-au-moyen-de-la-prevoyance-professionnelle',
                de: 'https://www.bsv.admin.ch/de/wohneigentumsfoerderung-mit-mitteln-der-beruflichen-vorsorge',
                it: 'https://www.bsv.admin.ch/it/accesso-alla-proprieta-dabitazioni-mediante-i-fondi-della-previdenza-professionale'
            },
            verifiedAt: V
        }
    },
    {
        id: 'vestedBenefits',
        topic: 'retirement',
        related: ['lpp', 'retirementAssets', 'unemploymentInsurance'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/retraite/prevoyance-vieillesse/prevoyance-professionnelle-2e-pilier/',
                en: 'https://www.ch.ch/en/retirement/old-age-pension/the-2nd-pillar/',
                de: 'https://www.ch.ch/de/arbeit/altersvorsorge/2-saule--pensionskasse-/',
                it: 'https://www.ch.ch/it/imposte-e-finanze/previdenza-per-la-vecchiaia/il-secondo-pilastro/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'supplementaryBenefits',
        topic: 'retirement',
        related: ['avs', 'ai', 'premiumReduction'],
        source: {
            organization: 'ofas',
            urls: {
                fr: 'https://www.bsv.admin.ch/fr/prestations-complementaires',
                en: 'https://www.bsv.admin.ch/en/supplementary-benefits',
                de: 'https://www.bsv.admin.ch/de/el',
                it: 'https://www.bsv.admin.ch/it/prestazioni-complementari'
            },
            verifiedAt: V
        }
    },
    {
        id: 'lppBuyback',
        topic: 'retirement',
        related: ['lpp', 'pensionCertificate', 'homeOwnershipPromotion', 'taxableIncome', 'lumpSumTax'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/retraite/prevoyance-vieillesse/prevoyance-professionnelle-2e-pilier/',
                en: 'https://www.ch.ch/en/retirement/old-age-pension/the-2nd-pillar/',
                de: 'https://www.ch.ch/de/arbeit/altersvorsorge/2-saule--pensionskasse-/',
                it: 'https://www.ch.ch/it/imposte-e-finanze/previdenza-per-la-vecchiaia/il-secondo-pilastro/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'threePillars',
        topic: 'retirement',
        related: ['avs', 'lpp', 'pillar3a', 'pillar3b'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/retraite/prevoyance-vieillesse/comment-fonctionne-la-prevoyance-vieillesse/',
                en: 'https://www.ch.ch/en/insurance/old-age-pension/old-age-pension-system/',
                de: 'https://www.ch.ch/de/arbeit/altersvorsorge/wie-funktioniert-die-altersvorsorge/',
                it: 'https://www.ch.ch/it/assicurazioni/previdenza-vecchiaia/il-sistema-di-previdenza-vecchiaia/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'conversionRate',
        topic: 'retirement',
        related: ['retirementAssets', 'lpp', 'referenceAge', 'pensionCertificate'],
        source: {
            organization: 'ofas',
            urls: {
                fr: 'https://www.bsv.admin.ch/fr/prevoyance-vieillesse-prevoyance-professionnelle',
                en: 'https://www.bsv.admin.ch/en/old-age-provision-occupational-benefits-plan',
                de: 'https://www.bsv.admin.ch/de/altersvorsorge-beruflichen-vorsorge',
                it: 'https://www.bsv.admin.ch/it/previdenza-vecchiaia-previdenza-professionale'
            },
            verifiedAt: V
        }
    },
    /* ── Impôts ── */
    {
        id: 'taxInstalments',
        topic: 'tax',
        related: ['taxAssessment', 'cantonalTax', 'federalTax'],
        source: {
            organization: 'afc',
            urls: {
                fr: 'https://www.estv.admin.ch/dam/fr/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf',
                en: 'https://www.estv.admin.ch/dam/en/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf',
                de: 'https://www.estv.admin.ch/dam/de/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf',
                it: 'https://www.estv.admin.ch/dam/it/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf'
            },
            verifiedAt: V
        }
    },
    {
        id: 'taxAssessment',
        topic: 'tax',
        related: ['taxInstalments', 'taxableIncome', 'federalTax'],
        source: {
            organization: 'afc',
            urls: {
                fr: 'https://www.estv.admin.ch/dam/fr/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf',
                en: 'https://www.estv.admin.ch/dam/en/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf',
                de: 'https://www.estv.admin.ch/dam/de/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf',
                it: 'https://www.estv.admin.ch/dam/it/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf'
            },
            verifiedAt: V
        }
    },
    {
        id: 'medicalExpenses',
        topic: 'tax',
        related: ['taxableIncome', 'franchise', 'quotePart'],
        source: {
            organization: 'afc',
            urls: {
                fr: 'https://www.estv.admin.ch/dam/fr/sd-web/zmpC2043uHr7/1-011a-D-2026-fr.pdf',
                de: 'https://www.estv.admin.ch/dam/de/sd-web/zmpC2043uHr7/1-011a-D-2026-de.pdf',
                it: 'https://www.estv.admin.ch/dam/it/sd-web/zmpC2043uHr7/1-011a-D-2026-it.pdf'
            },
            verifiedAt: V
        }
    },
    {
        id: 'professionalExpenses',
        topic: 'tax',
        related: ['taxableIncome', 'salaryCertificate', 'marginalRate'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/impots-et-finances/declaration-d-impot/',
                en: 'https://www.ch.ch/en/taxes-and-finances/tax-return/',
                de: 'https://www.ch.ch/de/steuern-und-finanzen/steuererklarung/',
                it: 'https://www.ch.ch/it/imposte-e-finanze/dichiarazione-d-imposta/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'taxAtSource',
        topic: 'tax',
        related: ['grossNetSalary', 'taxAssessment', 'cantonalTax', 'federalTax'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/impots-et-finances/types-d-impots/imposition-a-la-source/',
                en: 'https://www.ch.ch/en/taxes-and-finances/types-of-taxation/tax-at-source/',
                de: 'https://www.ch.ch/de/steuern-und-finanzen/steuerarten/quellensteuer/',
                it: 'https://www.ch.ch/it/imposte-e-finanze/tipi-d-imposta/imposta-alla-fonte/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'anticipatoryTax',
        topic: 'tax',
        related: ['wealthTax', 'taxableIncome', 'cantonalTax'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/impots-et-finances/types-d-impots/impot-anticipe/',
                en: 'https://www.ch.ch/en/taxes-and-finances/types-of-taxation/anticipatory--withholding--tax/',
                de: 'https://www.ch.ch/de/steuern-und-finanzen/steuerarten/verrechnungssteuer/',
                it: 'https://www.ch.ch/it/imposte-e-finanze/tipi-d-imposta/imposta-preventiva/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'federalTax',
        topic: 'tax',
        related: ['cantonalTax', 'taxableIncome', 'marginalRate', 'taxAssessment'],
        source: {
            organization: 'afc',
            urls: {
                fr: 'https://www.estv.admin.ch/fr/impot-federal-direct',
                en: 'https://www.estv.admin.ch/en/direct-federal-tax',
                de: 'https://www.estv.admin.ch/de/direkte-bundessteuer',
                it: 'https://www.estv.admin.ch/it/imposta-federale-diretta'
            },
            verifiedAt: V
        }
    },
    {
        id: 'wealthTax',
        topic: 'tax',
        related: ['propertyTaxValue', 'cantonalTax', 'pillar3b'],
        source: {
            organization: 'afc',
            urls: {
                fr: 'https://www.estv.admin.ch/dam/fr/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf',
                en: 'https://www.estv.admin.ch/dam/en/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf',
                de: 'https://www.estv.admin.ch/dam/de/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf',
                it: 'https://www.estv.admin.ch/dam/it/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf'
            },
            verifiedAt: V
        }
    },
    {
        id: 'lumpSumTax',
        topic: 'tax',
        related: ['pillar3a', 'lpp', 'lppBuyback', 'homeOwnershipPromotion'],
        source: {
            organization: 'fedlex',
            urls: {
                fr: 'https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/fr#art_38',
                de: 'https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/de#art_38',
                it: 'https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/it#art_38'
            },
            verifiedAt: V
        }
    },
    {
        id: 'cantonalTax',
        topic: 'tax',
        related: ['federalTax', 'wealthTax', 'taxInstalments', 'taxAssessment'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/impots-et-finances/payer-des-impots/',
                en: 'https://www.ch.ch/en/taxes-and-finances/paying-taxes/',
                de: 'https://www.ch.ch/de/steuern-und-finanzen/steuern-zahlen/',
                it: 'https://www.ch.ch/it/imposte-e-finanze/pagare-le-imposte/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'taxableIncome',
        topic: 'tax',
        related: ['professionalExpenses', 'medicalExpenses', 'marginalRate', 'salaryCertificate'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/impots-et-finances/declaration-d-impot/',
                en: 'https://www.ch.ch/en/taxes-and-finances/tax-return/',
                de: 'https://www.ch.ch/de/steuern-und-finanzen/steuererklarung/',
                it: 'https://www.ch.ch/it/imposte-e-finanze/dichiarazione-d-imposta/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'marginalRate',
        topic: 'tax',
        related: ['taxableIncome', 'federalTax', 'cantonalTax'],
        source: {
            organization: 'afc',
            urls: {
                fr: 'https://www.estv.admin.ch/dam/fr/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf',
                en: 'https://www.estv.admin.ch/dam/en/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf',
                de: 'https://www.estv.admin.ch/dam/de/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf',
                it: 'https://www.estv.admin.ch/dam/it/sd-web/i8eiHb5Gk0xl/ch-steuersystem.pdf'
            },
            verifiedAt: V
        }
    },
    {
        id: 'propertyTaxValue',
        topic: 'tax',
        related: ['wealthTax', 'imputedRentalValue', 'cantonalTax'],
        source: {
            organization: 'afc',
            urls: {
                fr: 'https://www.estv2.admin.ch/stp/ds/d-vermoegenssteuer-np-fr.pdf',
                de: 'https://www.estv2.admin.ch/stp/ds/d-vermoegenssteuer-np-de.pdf'
            },
            verifiedAt: V
        }
    },
    {
        id: 'imputedRentalValue',
        topic: 'tax',
        related: ['propertyTaxValue', 'taxableIncome', 'mortgageRanks'],
        source: {
            organization: 'dff',
            urls: {
                fr: 'https://www.efd.admin.ch/fr/propriete-du-logement',
                de: 'https://www.efd.admin.ch/de/wohneigentumsbesteuerung',
                it: 'https://www.efd.admin.ch/it/imposizione-proprieta-abitativa'
            },
            verifiedAt: V
        }
    },
    /* ── Travail ── */
    {
        id: 'thirteenthSalary',
        topic: 'work',
        related: ['grossNetSalary', 'salaryCertificate'],
        source: {
            organization: 'seco',
            urls: {
                fr: 'https://www.kmu.admin.ch/fr/but-du-contrat-de-travail',
                en: 'https://www.kmu.admin.ch/en/the-purpose-of-the-employment-contract',
                de: 'https://www.kmu.admin.ch/de/zweck-des-arbeitsvertrags',
                it: 'https://www.kmu.admin.ch/it/scopo-del-contratto-di-lavoro'
            },
            verifiedAt: V
        }
    },
    {
        id: 'familyAllowances',
        topic: 'work',
        related: ['apg', 'grossNetSalary'],
        source: {
            organization: 'ofas',
            urls: {
                fr: 'https://www.bsv.admin.ch/fr/allocations-familiales-genres-montants-et-conditions',
                en: 'https://www.bsv.admin.ch/en/family-allowances-types-amounts-and-conditions',
                de: 'https://www.bsv.admin.ch/de/familienzulagen-arten-ansatze-und-voraussetzungen',
                it: 'https://www.bsv.admin.ch/it/assegni-familiari-tipi-importi-e-condizioni'
            },
            verifiedAt: V
        }
    },
    {
        id: 'apg',
        topic: 'work',
        related: ['sickPay', 'familyAllowances', 'grossNetSalary'],
        source: {
            organization: 'ofas',
            urls: {
                fr: 'https://www.bsv.admin.ch/fr/prestations-apg',
                en: 'https://www.bsv.admin.ch/en/eo-benefits',
                de: 'https://www.bsv.admin.ch/de/leistungen-eo',
                it: 'https://www.bsv.admin.ch/it/prestazioni-ipg'
            },
            verifiedAt: V
        }
    },
    {
        id: 'accidentInsurance',
        topic: 'work',
        related: ['basicInsurance', 'sickPay', 'unemploymentInsurance'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/travail/maladie--accident--invalidite/assurance-accidents/',
                en: 'https://www.ch.ch/en/work/illness--accident--disability/accident-insurance/',
                de: 'https://www.ch.ch/de/arbeit/unfallversicherung/',
                it: 'https://www.ch.ch/it/lavoro/malattia--infortunio--invalidita/assicurazione-contro-gli-infortuni/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'unemploymentInsurance',
        topic: 'work',
        related: ['grossNetSalary', 'accidentInsurance', 'vestedBenefits'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/travail/chomage--demission--licenciement/assurance-chomage/',
                en: 'https://www.ch.ch/en/insurance/unemployment-insurance/',
                de: 'https://www.ch.ch/de/arbeit/altersvorsorge/arbeitslosenversicherung/',
                it: 'https://www.ch.ch/it/lavoro/disoccupazione--disdetta--licenziamento/disoccupazione/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'salaryCertificate',
        topic: 'work',
        related: ['grossNetSalary', 'taxableIncome', 'professionalExpenses'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/travail/salaire/certificat-de-salaire/',
                en: 'https://www.ch.ch/en/work/salary/salary-certificate/',
                de: 'https://www.ch.ch/de/arbeit/lohnausweis/',
                it: 'https://www.ch.ch/it/lavoro/salario/certificato-di-salario/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'sickPay',
        topic: 'work',
        related: ['accidentInsurance', 'apg', 'supplementaryInsurance'],
        source: {
            organization: 'ofsp',
            urls: {
                fr: 'https://www.bag.admin.ch/fr/assurance-maladie-lassurance-facultative-dindemnites-journalieres',
                en: 'https://www.bag.admin.ch/en/health-insurance-optional-daily-allowance-insurance',
                de: 'https://www.bag.admin.ch/de/krankenversicherung-die-freiwillige-taggeldversicherung',
                it: 'https://www.bag.admin.ch/it/assicurazione-malattie-assicurazione-facoltativa-dindennita-giornaliera'
            },
            verifiedAt: V
        }
    },
    {
        id: 'grossNetSalary',
        topic: 'work',
        related: ['salaryCertificate', 'taxAtSource', 'coordinationDeduction', 'thirteenthSalary'],
        source: {
            organization: 'afc',
            urls: {
                fr: 'https://www.estv.admin.ch/dam/fr/sd-web/-a5fxIykaou2/dbst-form-lohna-wegleitung-2027-fr.pdf',
                de: 'https://www.estv.admin.ch/dam/de/sd-web/-a5fxIykaou2/dbst-form-lohna-wegleitung-2027-de.pdf',
                it: 'https://www.estv.admin.ch/dam/it/sd-web/-a5fxIykaou2/dbst-form-lohna-wegleitung-2027-it.pdf'
            },
            verifiedAt: V
        }
    },
    /* ── Logement ── */
    {
        id: 'amortization',
        topic: 'housing',
        related: ['mortgageRanks', 'pillar3a', 'saron'],
        source: {
            organization: 'finma',
            urls: {
                fr: 'https://www.finma.ch/fr/~/media/finma/dokumente/dokumentencenter/myfinma/4dokumentation/selbstregulierung/sbvg_rl_hypofinanzierungen_20231213.pdf?sc_lang=fr',
                de: 'https://www.finma.ch/de/~/media/finma/dokumente/dokumentencenter/myfinma/4dokumentation/selbstregulierung/sbvg_rl_hypofinanzierungen_20231213.pdf?sc_lang=de',
                it: 'https://www.finma.ch/it/~/media/finma/dokumente/dokumentencenter/myfinma/4dokumentation/selbstregulierung/sbvg_rl_hypofinanzierungen_20231213.pdf?sc_lang=it'
            },
            verifiedAt: V
        }
    },
    {
        id: 'chargesStatement',
        topic: 'housing',
        related: ['rentDeposit', 'referenceRate'],
        source: {
            organization: 'ofl',
            urls: {
                fr: 'https://www.bwo.admin.ch/dam/fr/sd-web/91P4EJuLuPSK/franzoesisch.pdf',
                en: 'https://www.bwo.admin.ch/dam/fr/sd-web/xKj1v2BhllVl/englisch.pdf',
                de: 'https://www.bwo.admin.ch/dam/fr/sd-web/gDp2o24J3ojd/A5_wohnen_d_220825_web_DE.pdf',
                it: 'https://www.bwo.admin.ch/dam/fr/sd-web/fvlvq2Ka5cEj/italienisch.pdf'
            },
            verifiedAt: V
        }
    },
    {
        id: 'rentDeposit',
        topic: 'housing',
        related: ['chargesStatement', 'debtRegister'],
        source: {
            organization: 'ofl',
            urls: {
                fr: 'https://www.bwo.admin.ch/dam/fr/sd-web/91P4EJuLuPSK/franzoesisch.pdf',
                en: 'https://www.bwo.admin.ch/dam/fr/sd-web/xKj1v2BhllVl/englisch.pdf',
                de: 'https://www.bwo.admin.ch/dam/fr/sd-web/gDp2o24J3ojd/A5_wohnen_d_220825_web_DE.pdf',
                it: 'https://www.bwo.admin.ch/dam/fr/sd-web/fvlvq2Ka5cEj/italienisch.pdf'
            },
            verifiedAt: V
        }
    },
    {
        id: 'mortgageRanks',
        topic: 'housing',
        related: ['amortization', 'homeOwnershipPromotion', 'saron'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/logement/propriete-du-logement/acheter-un-bien-immobilier/financer-l-achat-d-un-bien-immobilier/',
                en: 'https://www.ch.ch/en/housing/homeownership/buying-property/financing-homeownership/',
                de: 'https://www.ch.ch/de/wohnen/wohneigentum/immobilien-kaufen/wohneigentum-finanzieren/',
                it: 'https://www.ch.ch/it/abitazioni/proprieta-d-abitazioni/acquisto-di-una-casa-o-un-appartamento/finanziamento-di-proprieta-d-abitazioni/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'saron',
        topic: 'housing',
        related: ['referenceRate', 'mortgageRanks', 'amortization'],
        source: {
            organization: 'bns',
            urls: {
                fr: 'https://www.snb.ch/fr/services-events/digital-services/faq-overview/qas_gp_ums',
                en: 'https://www.snb.ch/en/services-events/digital-services/faq-overview/qas_gp_ums',
                de: 'https://www.snb.ch/de/services-events/digital-services/faq-overview/qas_gp_ums',
                it: 'https://www.snb.ch/it/services-events/digital-services/faq-overview/qas_gp_ums'
            },
            verifiedAt: V
        }
    },
    {
        id: 'referenceRate',
        topic: 'housing',
        related: ['chargesStatement', 'saron'],
        source: {
            organization: 'ofl',
            urls: {
                fr: 'https://www.bwo.admin.ch/fr/taux-de-reference',
                de: 'https://www.bwo.admin.ch/de/referenzzinssatz',
                it: 'https://www.bwo.admin.ch/it/tasso-di-riferimento'
            },
            verifiedAt: V
        }
    },
    /* ── Banque et paiements ── */
    {
        id: 'ebill',
        topic: 'banking',
        related: ['qrBill', 'iban'],
        source: {
            organization: 'six',
            urls: {
                fr: 'https://www.ebill.ch/fr/home/private/faq.html',
                en: 'https://www.ebill.ch/en/home/private/faq.html',
                de: 'https://www.ebill.ch/de/home/private/faq.html',
                it: 'https://www.ebill.ch/it/home/private/faq.html'
            },
            verifiedAt: V
        }
    },
    {
        id: 'debtRegister',
        topic: 'banking',
        related: ['rentDeposit'],
        source: {
            organization: 'chch',
            urls: {
                fr: 'https://www.ch.ch/fr/documents-et-extraits/extrait-du-registre-des-poursuites/',
                en: 'https://www.ch.ch/en/documents-and-register-extracts/extract-from-the-debt-enforcement-register/',
                de: 'https://www.ch.ch/de/ausweise-und-dokumente/betreibungsregisterauszug/',
                it: 'https://www.ch.ch/it/documenti-e-estratti/estratto-del-registro-delle-esecuzioni/'
            },
            verifiedAt: V
        }
    },
    {
        id: 'iban',
        topic: 'banking',
        related: ['qrBill', 'camt053'],
        source: {
            organization: 'six',
            urls: {
                fr: 'https://www.six-group.com/fr/products-services/banking-services/payment-standardization/standards/iban.html',
                en: 'https://www.six-group.com/en/products-services/banking-services/payment-standardization/standards/iban.html',
                de: 'https://www.six-group.com/de/products-services/banking-services/payment-standardization/standards/iban.html'
            },
            verifiedAt: V
        }
    },
    {
        id: 'qrBill',
        topic: 'banking',
        related: ['iban', 'ebill'],
        source: {
            organization: 'six',
            urls: {
                fr: 'https://www.six-group.com/fr/products-services/banking-services/billing-and-payments/qr-bill.html',
                en: 'https://www.six-group.com/en/products-services/banking-services/billing-and-payments/qr-bill.html',
                de: 'https://www.six-group.com/de/products-services/banking-services/billing-and-payments/qr-bill.html'
            },
            verifiedAt: V
        }
    },
    {
        id: 'camt053',
        topic: 'banking',
        related: ['iban', 'qrBill'],
        source: {
            organization: 'six',
            urls: {
                fr: 'https://www.six-group.com/fr/products-services/banking-services/payment-standardization/downloads-faq/glossary.html',
                en: 'https://www.six-group.com/en/products-services/banking-services/payment-standardization/downloads-faq/glossary.html',
                de: 'https://www.six-group.com/de/products-services/banking-services/payment-standardization/downloads-faq/glossary.html'
            },
            verifiedAt: V
        }
    }
];
