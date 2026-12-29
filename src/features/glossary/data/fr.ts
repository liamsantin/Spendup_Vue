import type { GlossaryTexts } from '@/features/glossary/types';

/** Textes français du glossaire : mêmes clés et même ordre que `catalogue.ts`. */
const texts: GlossaryTexts = {
    /* ── Santé ── */
    supplementaryInsurance: {
        name: 'Assurance complémentaire (LCA)',
        aliases: ['LCA', 'complémentaire santé', 'assurance privée', 'semi-privé', 'division privée', 'VVG'],
        short: 'Assurance facultative qui paie des prestations non couvertes par l’assurance obligatoire des soins.',
        long: 'Elle peut porter par exemple sur une chambre privée ou semi-privée à l’hôpital, des traitements dentaires, des lunettes ou des traitements alternatifs. Elle relève de la loi sur le contrat d’assurance (LCA) : l’assureur peut vous interroger sur votre santé et refuser de vous assurer. Les prestations et les prix changent d’un assureur à l’autre. Vous pouvez la conclure chez un autre assureur que celui de votre assurance de base.'
    },
    basicInsurance: {
        name: 'Assurance obligatoire des soins (LAMal)',
        aliases: ['LAMal', 'AOS', 'assurance de base', 'assurance-maladie', 'caisse-maladie', 'caisse maladie', 'KVG'],
        short: 'Assurance-maladie de base que toute personne domiciliée en Suisse doit avoir, avec les mêmes prestations chez tous les assureurs.',
        long: 'Elle couvre les soins en cas de maladie et de maternité, et les accidents si aucune assurance-accidents ne les prend en charge. Vous choisissez librement votre assureur, qui doit vous accepter quels que soient votre âge et votre état de santé. En arrivant en Suisse, vous avez trois mois pour vous assurer ; la couverture et les primes partent alors du jour où vous y avez pris domicile. Vous payez une prime, puis une partie des frais de soins : franchise, quote-part et contribution aux séjours à l’hôpital.'
    },
    franchise: {
        name: 'Franchise',
        aliases: ['franchise annuelle', 'franchise ordinaire', 'franchise à option', 'participation aux coûts', 'déductible'],
        short: 'Montant que vous payez vous-même chaque année pour vos soins avant que l’assurance-maladie commence à rembourser.',
        long: 'Elle se compte par année civile, selon la date du traitement. Le Conseil fédéral fixe la franchise ordinaire des adultes ; vous pouvez en choisir une plus élevée contre une prime réduite, et les enfants n’ont pas de franchise ordinaire. Exemple : avec une franchise de 1000 francs et 1400 francs de soins dans l’année, vous payez d’abord 1000 francs, puis la quote-part de 10 % sur les 400 francs restants, soit 1040 francs en tout.'
    },
    alternativeModels: {
        name: 'Modèles d’assurance alternatifs',
        aliases: ['médecin de famille', 'HMO', 'télémédecine', 'Telmed', 'choix limité', 'PRAXIS', 'TEL_DIG', 'PHARM', 'FLEX'],
        short: 'Formes de l’assurance de base où vous contactez d’abord un interlocuteur défini, pour une prime qui peut être plus basse.',
        long: 'Selon le modèle, ce premier interlocuteur est un cabinet ou un centre médical (médecin de famille, HMO), un service par téléphone ou en ligne (télémédecine) ou une pharmacie partenaire. À partir des primes 2027, le calculateur officiel Priminfo les classe en PRAXIS, TEL_DIG et PHARM, plus FLEX pour les modèles qui laissent le choix entre plusieurs interlocuteurs. Les règles à suivre et la réduction de prime dépendent de l’assureur.'
    },
    premium: {
        name: 'Prime d’assurance-maladie',
        aliases: ['prime LAMal', 'prime mensuelle', 'primes', 'Priminfo', 'coût de l’assurance de base'],
        short: 'Montant que vous versez à votre assureur-maladie, en principe chaque mois, que vous ayez besoin de soins ou non.',
        long: 'Chaque assureur fixe ses primes et l’Office fédéral de la santé publique (OFSP) les approuve. Elles ne dépendent pas de votre revenu, mais de votre domicile, de votre groupe d’âge, du modèle d’assurance et de la franchise choisie. Les enfants et les jeunes adultes paient moins, et une franchise plus élevée réduit la prime. Le calculateur officiel Priminfo affiche les primes de l’année pour tous les assureurs.'
    },
    quotePart: {
        name: 'Quote-part',
        aliases: ['participation aux coûts', 'participation aux frais', 'quotepart', 'dix pour cent', '10 %'],
        short: 'Part de 10 % des frais de soins que vous payez une fois la franchise atteinte, jusqu’à un maximum par année.',
        long: 'Au-delà de la franchise, l’assurance paie 90 % des frais et vous 10 %, jusqu’à un maximum annuel fixé par le Conseil fédéral et réduit de moitié pour les enfants. Exemple : sur 400 francs de frais au-dessus de la franchise, vous payez 40 francs. La part est plus élevée pour certains médicaments, sauf si le médecin exige la préparation originale pour des raisons médicales. Les prestations spécifiques de maternité en sont exemptées.'
    },
    premiumReduction: {
        name: 'Réduction de primes (subside)',
        aliases: ['subside', 'subsides', 'subside LAMal', 'réduction individuelle des primes', 'RIP', 'aide au paiement des primes'],
        short: 'Aide publique qui diminue la prime d’assurance-maladie des personnes de condition économique modeste.',
        long: 'Votre canton de domicile décide qui y a droit, pour quel montant et selon quelle procédure. Certains cantons l’accordent automatiquement ; dans d’autres, vous devez la demander. Le canton la verse directement à l’assureur, qui la déduit de votre prime. La Confédération et les cantons la financent ensemble.'
    },
    /* ── Prévoyance ── */
    avs13: {
        name: '13e rente AVS',
        aliases: ['13e rente', 'treizième rente', 'treizième rente AVS', '13e AVS', 'rente de décembre'],
        short: 'Supplément versé une fois par an, avec la rente de décembre, aux personnes qui touchent une rente de vieillesse de l’AVS.',
        long: 'Les caisses de compensation de l’assurance-vieillesse et survivants (AVS) l’ont versée pour la première fois en décembre 2026. Elle correspond à un douzième des rentes de vieillesse mensuelles reçues dans l’année : après six rentes mensuelles, vous recevez donc la moitié d’une rente. Il faut avoir droit à une rente de vieillesse en décembre. Les rentes de survivants et d’invalidité restent versées douze fois par an, et la 13e rente ne diminue pas les prestations complémentaires.'
    },
    lpp: {
        name: '2e pilier (LPP)',
        aliases: ['LPP', 'deuxième pilier', 'prévoyance professionnelle', 'caisse de pension', 'caisse de pensions', 'rente LPP', 'BVG'],
        short: 'Prévoyance professionnelle : épargne de retraite constituée avec votre employeur dans une caisse de pension, en plus de l’AVS.',
        long: 'La loi sur la prévoyance professionnelle (LPP) la rend obligatoire pour les personnes salariées dont le salaire annuel atteint un seuil, adapté régulièrement ; les indépendants peuvent s’assurer librement. Les cotisations sont retenues sur le salaire, et l’employeur paie au moins autant que l’ensemble de son personnel. Avec l’assurance-vieillesse et survivants (AVS), elle doit permettre de garder en grande partie son niveau de vie à la retraite. Elle couvre aussi l’invalidité et le décès.'
    },
    pillar3a: {
        name: '3e pilier (3a)',
        aliases: ['3a', 'pilier 3a', '3e pilier A', 'troisième pilier', 'prévoyance liée', 'prévoyance individuelle liée', 'rachat 3a'],
        short: 'Épargne de retraite privée et facultative, déductible du revenu imposable jusqu’à un maximum annuel, mais en principe bloquée.',
        long: 'Vous cotisez auprès d’une banque ou d’une assurance si vous avez un revenu du travail soumis à l’AVS (assurance-vieillesse et survivants). Le maximum annuel est adapté régulièrement ; sans 2e pilier, il dépend de votre revenu. L’argent se retire au plus tôt cinq ans avant l’âge de référence, sauf exceptions, par exemple pour acheter votre logement, vous mettre à votre compte ou quitter définitivement la Suisse. Depuis 2026, une fois le maximum de l’année versé, vous pouvez aussi rattraper les cotisations manquantes de 2025 et des années suivantes, dans un délai de dix ans.'
    },
    pillar3b: {
        name: '3e pilier libre (3b)',
        aliases: ['3b', 'pilier 3b', '3e pilier B', 'prévoyance libre', 'prévoyance individuelle libre', 'assurance-vie'],
        short: 'Épargne privée sans règles particulières : compte, placements ou assurance-vie dont vous disposez quand vous voulez.',
        long: 'Vous versez le montant que vous voulez et vous pouvez retirer l’argent en tout temps. En contrepartie, les versements ne sont en général pas déductibles des impôts, contrairement au pilier 3a. Le capital figure chaque année dans votre déclaration d’impôt et il est en général soumis à l’impôt sur la fortune. Exemple : un compte d’épargne ou une assurance-vie prévus pour la retraite.'
    },
    referenceAge: {
        name: 'Âge de référence AVS',
        aliases: ['âge de la retraite', 'âge légal de la retraite', 'retraite anticipée', 'retraite flexible', 'AVS 21'],
        short: 'Âge auquel la rente de vieillesse de l’AVS est versée sans réduction ni supplément : en principe 65 ans.',
        long: 'Ce terme remplace « âge de la retraite » dans l’assurance-vieillesse et survivants (AVS). Pour les femmes, il monte par étapes : 64 ans et 3 mois si elles sont nées en 1961, 64 ans et 6 mois en 1962, 64 ans et 9 mois en 1963, 65 ans dès 1964. Vous pouvez toucher votre rente, en tout ou en partie, à partir de 63 ans (62 ans pour les femmes nées de 1961 à 1969) et au plus tard à 70 ans. Une rente anticipée est réduite ; une rente ajournée est augmentée.'
    },
    ai: {
        name: 'Assurance-invalidité (AI)',
        aliases: ['AI', 'rente AI', 'rente d’invalidité', 'office AI', 'réadaptation', 'IV'],
        short: 'Assurance obligatoire qui aide les personnes durablement atteintes dans leur santé à travailler, ou leur verse une rente.',
        long: 'Elle couvre toute la population, avec ou sans activité lucrative. L’AI (assurance-invalidité) cherche d’abord à vous permettre de garder un emploi ou d’en retrouver un, grâce à des mesures de réadaptation. Elle n’examine le droit à une rente que si ces mesures ne suffisent pas ; le montant dépend alors du taux d’invalidité. La demande se fait auprès de l’office AI de votre canton, et la rente débute au plus tôt six mois après son dépôt.'
    },
    avs: {
        name: 'Assurance-vieillesse et survivants (AVS)',
        aliases: [
            'AVS',
            'rente AVS',
            'rente de vieillesse',
            'rente de survivants',
            'cotisations AVS',
            'lacune de cotisation',
            'caisse de compensation',
            'AHV'
        ],
        short: 'Assurance obligatoire de l’État qui verse une rente à l’âge de la retraite, ou aux proches survivants en cas de décès.',
        long: 'En principe, toute personne qui habite ou travaille en Suisse y est assurée. La rente couvre les besoins de base ; son montant dépend de vos revenus et de vos années de cotisation. Une rente complète demande 44 années : si vous vous installez en Suisse après 20 ans, il vous manque des années et la rente est réduite. Les cotisations des personnes actives financent les rentes actuelles.'
    },
    retirementAssets: {
        name: 'Avoir de vieillesse',
        aliases: ['avoir LPP', 'capital LPP', 'capital de retraite', 'bonifications de vieillesse', 'taux d’intérêt minimal LPP'],
        short: 'Capital épargné à votre nom dans votre caisse de pension (2e pilier), intérêts compris.',
        long: 'Chaque année, la caisse y ajoute des bonifications de vieillesse, soit un pourcentage du salaire assuré qui dépend de votre âge, ainsi qu’un intérêt. Le Conseil fédéral fixe l’intérêt minimal pour la part obligatoire. L’épargne pour la retraite commence le 1er janvier qui suit vos 24 ans. À la retraite, ce capital sert à calculer votre rente ; vous pouvez en demander au moins un quart en capital, dans le délai fixé par la caisse.'
    },
    pensionCertificate: {
        name: 'Certificat de prévoyance',
        aliases: ['certificat LPP', 'certificat de caisse de pension', 'certificat d’assurance LPP', 'attestation LPP'],
        short: 'Document que votre caisse de pension vous remet chaque année pour résumer votre situation dans le 2e pilier.',
        long: 'Il indique vos droits aux prestations, votre salaire assuré, le taux de cotisation et votre avoir de vieillesse, c’est-à-dire le capital déjà épargné. La caisse doit aussi vous informer chaque année sur son organisation et son financement. Exemple : pour estimer votre retraite, vous y lisez la rente prévue et le capital accumulé.'
    },
    coordinationDeduction: {
        name: 'Déduction de coordination',
        aliases: ['salaire coordonné', 'salaire assuré LPP', 'montant de coordination', 'seuil d’entrée LPP'],
        short: 'Montant retiré du salaire annuel brut pour obtenir le salaire assuré dans le 2e pilier obligatoire.',
        long: 'Elle coordonne le 2e pilier avec le 1er, qui couvre déjà une partie du salaire. Exemple : pour un salaire de 80 000 francs, une déduction de 25 000 francs donnerait un salaire « coordonné » de 55 000 francs, sur lequel se calculent les cotisations. Le montant est adapté régulièrement à l’évolution des prix et des salaires. Les caisses de pension peuvent assurer une plus grande part du salaire que ce minimum légal.'
    },
    homeOwnershipPromotion: {
        name: 'Encouragement à la propriété du logement (EPL)',
        aliases: ['EPL', 'versement anticipé', 'retrait anticipé du 2e pilier', 'retrait LPP pour le logement', 'mise en gage', 'WEF'],
        short: 'Possibilité d’utiliser l’argent de votre 2e pilier, en le retirant ou en le mettant en gage, pour votre résidence principale.',
        long: 'Il peut servir à acheter, construire ou rénover ce logement, ou à rembourser l’hypothèque. Un retrait diminue vos prestations futures ; il est possible tous les cinq ans, limité après 50 ans et à demander en principe au moins trois ans avant la retraite. Avec la mise en gage, l’argent reste dans la caisse de pension et garantit le prêt. En couple marié ou en partenariat enregistré, l’accord écrit de l’autre est nécessaire ; si vous vendez le logement, le retrait doit être remboursé.'
    },
    vestedBenefits: {
        name: 'Libre passage',
        aliases: [
            'compte de libre passage',
            'police de libre passage',
            'prestation de libre passage',
            'institution supplétive',
            'changement d’emploi LPP'
        ],
        short: 'Transfert de votre capital du 2e pilier sur un compte bloqué quand vous quittez une caisse de pension sans en rejoindre une autre.',
        long: 'C’est le cas si vous n’avez plus d’emploi, partez à l’étranger, faites une pause pour vous former ou gagnez moins que le seuil d’affiliation. Vous ouvrez un compte de libre passage auprès de la banque ou de l’établissement financier de votre choix, mais vous ne disposez pas librement de cet argent. Dès que vous cotisez de nouveau, il passe à la caisse de pension du nouvel employeur. Sans compte ouvert, il est versé à la Fondation institution supplétive LPP.'
    },
    supplementaryBenefits: {
        name: 'Prestations complémentaires (PC)',
        aliases: ['PC', 'PC AVS', 'PC AI', 'aide aux personnes retraitées', 'minimum vital', 'EL'],
        short: 'Aide versée quand la rente AVS ou AI et les autres revenus ne suffisent pas à couvrir le minimum vital.',
        long: 'C’est un droit prévu par la loi, et non de l’aide sociale. Il concerne les personnes domiciliées en Suisse qui touchent une rente de l’assurance-vieillesse et survivants (AVS) ou de l’assurance-invalidité (AI) et dont la fortune ne dépasse pas un seuil fixé par la loi. Le montant correspond à la différence entre les dépenses reconnues par la loi et les revenus pris en compte. La demande se fait auprès de l’organe désigné par votre canton.'
    },
    lppBuyback: {
        name: 'Rachat dans le 2e pilier',
        aliases: ['rachat', 'rachat LPP', 'rachat d’années de cotisation', 'lacune de prévoyance', 'rachat caisse de pension'],
        short: 'Versement volontaire à votre caisse de pension pour combler des cotisations manquantes dans le 2e pilier.',
        long: 'Une lacune apparaît par exemple si vous n’avez pas toujours cotisé, si votre salaire augmente ou si la nouvelle caisse prévoit de meilleures prestations. Le règlement de la caisse fixe le montant possible, et le versement est déductible du revenu imposable. Les prestations issues d’un rachat ne peuvent pas être versées en capital pendant trois ans. Après un retrait pour votre logement, ce retrait doit en principe être remboursé avant tout rachat volontaire.'
    },
    threePillars: {
        name: 'Système des trois piliers',
        aliases: ['1er pilier', 'premier pilier', 'trois piliers', '3 piliers', 'prévoyance vieillesse', 'retraite en Suisse'],
        short: 'Organisation de la retraite en Suisse : une rente de l’État, une caisse de pension liée au travail et une épargne privée.',
        long: 'Le 1er pilier, obligatoire, couvre les besoins de base : c’est surtout l’AVS (assurance-vieillesse et survivants), complétée au besoin par les prestations complémentaires. Le 2e pilier est la prévoyance professionnelle, obligatoire pour la plupart des personnes salariées ; avec le 1er, il représente environ 60 % du revenu d’avant la retraite. Le 3e pilier est une épargne privée et facultative, liée (3a) ou libre (3b).'
    },
    conversionRate: {
        name: 'Taux de conversion',
        aliases: ['taux de conversion LPP', 'conversion du capital en rente', 'calcul de la rente LPP', '6,8 %'],
        short: 'Pourcentage qui transforme le capital épargné dans votre caisse de pension en rente annuelle au moment de la retraite.',
        long: 'Pour la part obligatoire du 2e pilier, la loi le fixe à 6,8 % au minimum à l’âge de référence : 100 000 francs de capital donnent alors 6800 francs de rente par an. Si vous partez plus tôt à la retraite, un taux plus bas s’applique. Pour la part qui dépasse le minimum légal, chaque caisse fixe son propre taux dans son règlement. Le taux légal n’a pas changé : le 22 septembre 2024, le peuple a refusé une réforme qui devait l’abaisser.'
    },
    /* ── Impôts ── */
    taxInstalments: {
        name: 'Acomptes d’impôt',
        aliases: ['acomptes', 'acompte', 'tranches', 'acomptes provisoires', 'bordereau provisoire', 'solde d’impôt'],
        short: 'Paiements provisoires versés pendant l’année fiscale, avant que le montant définitif de l’impôt soit connu.',
        long: 'Dans la plupart des cantons, les impôts cantonaux et communaux se paient ainsi, en plusieurs fois ; le nombre d’acomptes et les dates changent d’un canton à l’autre. Une fois la taxation définitive, vous payez la différence ou elle vous est remboursée. Exemple : avec 6000 francs d’acomptes versés et un impôt définitif de 6500 francs, il reste 500 francs à payer. L’impôt fédéral direct est en règle générale exigible en une fois, l’année suivante.'
    },
    taxAssessment: {
        name: 'Décision de taxation',
        aliases: ['taxation', 'avis de taxation', 'taxation définitive', 'bordereau d’impôt', 'réclamation', 'taxation d’office'],
        short: 'Lettre de l’administration fiscale qui fixe votre revenu et votre fortune imposables et le montant d’impôt à payer pour une année.',
        long: 'Elle est établie à partir de votre déclaration d’impôt, que l’administration peut corriger. Si vous n’êtes pas d’accord, vous pouvez faire une réclamation par écrit, en règle générale dans les 30 jours ; la décision indique le délai et l’adresse. Sans réclamation, elle devient définitive. Si les informations manquent, l’administration estime elle-même votre revenu et votre fortune.'
    },
    medicalExpenses: {
        name: 'Déduction pour frais médicaux',
        aliases: ['frais médicaux', 'frais de maladie', 'frais d’accident', 'frais dentaires', 'frais de santé', 'frais liés au handicap'],
        short: 'Part de vos frais de maladie et d’accident non remboursés que vous pouvez déduire de votre revenu imposable.',
        long: 'Pour l’impôt fédéral direct, seule compte la part qui dépasse 5 % du revenu, une fois les autres déductions faites ; les cantons fixent leur propre seuil. Exemple : avec 60 000 francs de revenu et 4000 francs de frais, 1000 francs sont déductibles. Les soins dentaires, les médicaments et les lunettes comptent, mais ni les primes d’assurance-maladie ni la prévention, par exemple un abonnement de fitness. Les frais liés à un handicap se déduisent sans ce seuil ; tous ces frais doivent pouvoir être prouvés.'
    },
    professionalExpenses: {
        name: 'Frais professionnels',
        aliases: [
            'frais de déplacement',
            'frais de repas',
            'trajet domicile-travail',
            'dépenses professionnelles',
            'frais effectifs',
            'forfait'
        ],
        short: 'Dépenses nécessaires à votre travail que vous pouvez déduire de votre revenu dans la déclaration d’impôt.',
        long: 'Pour une personne salariée, ce sont surtout les trajets entre le domicile et le travail et les repas pris hors de la maison. Pour une personne indépendante, il s’agit par exemple du loyer d’un bureau ou de l’amortissement d’un véhicule. Les montants admis, les forfaits et les plafonds changent selon le canton et l’année ; ils figurent dans les instructions jointes à la déclaration.'
    },
    taxAtSource: {
        name: 'Impôt à la source',
        aliases: ['IS', 'imposition à la source', 'retenue à la source', 'permis B', 'taxation ordinaire ultérieure', 'TOU', 'frontalier'],
        short: 'Impôt retenu chaque mois sur le salaire par l’employeur, surtout pour les personnes étrangères sans permis C.',
        long: 'Il concerne les personnes étrangères domiciliées en Suisse, sauf si elles-mêmes ou leur conjoint ont un permis C ou si leur conjoint est suisse, et les personnes qui habitent à l’étranger mais travaillent en Suisse. Il remplace en général les impôts fédéral, cantonal et communal sur le revenu. Pour déduire par exemple un 3e pilier, il faut demander une taxation ordinaire jusqu’au 31 mars de l’année suivante. Si vous habitez en Suisse, cette taxation devient obligatoire à partir d’un certain salaire.'
    },
    anticipatoryTax: {
        name: 'Impôt anticipé',
        aliases: ['35 %', 'impôt sur les intérêts', 'impôt sur les dividendes', 'état des titres', 'remboursement de l’impôt anticipé'],
        short: 'Impôt de 35 % retenu sur les intérêts et les dividendes, puis remboursé si vous les déclarez.',
        long: 'La banque vous verse 65 % du montant et envoie 35 % à la Confédération, qui veut ainsi éviter que des revenus restent cachés. Exemple : pour 300 francs d’intérêts, vous recevez 195 francs et 105 francs sont retenus. Pour les récupérer, inscrivez les intérêts et les titres dans l’état des titres de votre déclaration d’impôt. En général, le canton déduit alors la somme de votre facture d’impôts cantonaux.'
    },
    federalTax: {
        name: 'Impôt fédéral direct (IFD)',
        aliases: ['IFD', 'impôt fédéral', 'impôt de la Confédération', 'impôt sur le revenu', 'barème progressif'],
        short: 'Impôt de la Confédération sur le revenu, le même dans toute la Suisse et plus élevé quand le revenu augmente.',
        long: 'Il s’ajoute aux impôts du canton et de la commune et porte sur le revenu des particuliers et sur le bénéfice des entreprises. Votre canton le calcule et l’encaisse pour la Confédération, sur la base de votre déclaration d’impôt. Il est progressif : plus le revenu est élevé, plus le taux monte. La Confédération ne prélève pas d’impôt sur la fortune.'
    },
    wealthTax: {
        name: 'Impôt sur la fortune',
        aliases: ['fortune', 'fortune imposable', 'fortune nette', 'patrimoine imposable', 'dettes déductibles'],
        short: 'Impôt cantonal et communal annuel sur ce que vous possédez, une fois vos dettes déduites.',
        long: 'La fortune comprend par exemple les comptes, les titres, la voiture, les biens immobiliers et les assurances-vie qui ont une valeur de rachat ; le mobilier de ménage et les objets d’usage courant n’en font pas partie. Exemple : 200 000 francs de biens et 150 000 francs de dettes donnent une fortune nette de 50 000 francs. Les déductions et le montant à partir duquel l’impôt est dû changent d’un canton à l’autre.'
    },
    lumpSumTax: {
        name: 'Impôt sur le capital de prévoyance',
        aliases: [
            'impôt sur les prestations en capital',
            'impôt au retrait',
            'retrait du 3e pilier',
            'retrait du 2e pilier',
            'capital LPP imposé'
        ],
        short: 'Impôt unique dû quand vous retirez en capital l’argent de votre 2e pilier ou de votre pilier 3a.',
        long: 'Ce capital est imposé à part, sans être ajouté à vos autres revenus, pour l’année où vous le recevez. L’impôt fédéral correspond à un cinquième du barème ordinaire ; les cantons ont leurs propres règles et leurs propres taux. Un retrait pour acheter votre logement est aussi imposé. En revanche, si votre capital du 2e pilier passe à une autre caisse de pension lors d’un changement d’emploi, rien n’est dû.'
    },
    cantonalTax: {
        name: 'Impôts cantonal et communal (ICC)',
        aliases: ['ICC', 'impôt cantonal', 'impôt communal', 'coefficient d’impôt', 'centime additionnel', 'taux communal'],
        short: 'Impôts du canton et de la commune où vous habitez, sur le revenu et sur la fortune.',
        long: 'Chaque canton a ses propres lois, si bien que le même revenu n’est pas imposé de la même façon d’un canton à l’autre. L’impôt dépend de deux éléments : un taux fixé par la loi et un coefficient, revu périodiquement par le canton et la commune. Deux personnes au même revenu peuvent donc payer un montant différent dans deux communes d’un même canton.'
    },
    taxableIncome: {
        name: 'Revenu imposable',
        aliases: ['revenu net', 'revenu soumis à l’impôt', 'déductions fiscales', 'déclaration d’impôt', 'déductions sociales'],
        short: 'Montant sur lequel l’impôt sur le revenu est calculé : vos revenus moins les déductions admises.',
        long: 'Exemple : 80 000 francs de revenus et 15 000 francs de déductions donnent un revenu imposable de 65 000 francs. On distingue les frais professionnels, les déductions générales (intérêts de dettes, 3e pilier, frais de santé, dons) et les déductions sociales (enfants, frais de garde, rentes AVS ou AI). Ce qui est admis change d’un canton à l’autre. Il peut donc être différent pour l’impôt fédéral et pour l’impôt cantonal.'
    },
    marginalRate: {
        name: 'Taux marginal',
        aliases: ['taux marginal d’imposition', 'taux d’impôt marginal', 'progression', 'barème', 'dernier franc gagné'],
        short: 'Part d’impôt prélevée sur chaque franc de revenu imposable supplémentaire.',
        long: 'Il ne s’applique qu’à la dernière part du revenu, pas à la totalité ; comme l’impôt sur le revenu est progressif, il est en général plus élevé que votre taux moyen. Exemple : avec un taux marginal de 25 %, gagner 1000 francs imposables de plus coûte 250 francs d’impôt, et une déduction de 1000 francs réduit l’impôt d’environ 250 francs. Il dépend de votre revenu, de votre situation familiale, du canton et de la commune.'
    },
    propertyTaxValue: {
        name: 'Valeur fiscale d’un immeuble',
        aliases: [
            'valeur fiscale',
            'valeur cadastrale',
            'valeur officielle',
            'estimation fiscale',
            'estimation cadastrale',
            'taxe cadastrale'
        ],
        short: 'Valeur d’un logement ou d’un terrain retenue par le canton pour calculer l’impôt sur la fortune.',
        long: 'Elle est fixée par le canton, qui se base le plus souvent sur la valeur de marché, sur la valeur de rendement (tirée du loyer) ou sur un mélange des deux. Elle peut donc s’écarter du prix d’achat ou de vente. Elle n’est pas recalculée chaque année, mais revue périodiquement. Son nom change selon le canton, par exemple « valeur cadastrale » ou « valeur fiscale officielle ».'
    },
    imputedRentalValue: {
        name: 'Valeur locative',
        aliases: ['loyer théorique', 'loyer fictif', 'suppression de la valeur locative', 'imposition du logement', 'réforme 2029'],
        short: 'Revenu théorique que les propriétaires déclarent pour le logement qu’ils occupent ; il ne sera plus imposé dès 2029.',
        long: 'Il correspond au loyer que le logement pourrait rapporter ; jusqu’à la fin de 2028, il s’ajoute au revenu imposable, et les intérêts hypothécaires et les frais d’entretien se déduisent. À la suite de la votation du 28 septembre 2025, le Conseil fédéral a fixé la fin de cette imposition au 1er janvier 2029. Dès cette date, les frais d’entretien du logement que vous occupez ne seront plus déductibles de l’impôt fédéral direct, et la déduction des intérêts sera limitée.'
    },
    /* ── Travail ── */
    thirteenthSalary: {
        name: '13e salaire',
        aliases: ['treizième salaire', '13e mois', 'treizième mois', 'salaire de fin d’année', 'gratification'],
        short: 'Salaire mensuel supplémentaire versé en plus des douze salaires de l’année, si votre contrat le prévoit.',
        long: 'La loi ne l’impose pas : il est dû lorsque le contrat de travail ou une convention collective le prévoit. Il fait partie du salaire et figure donc dans votre certificat de salaire. Exemple : avec 6000 francs bruts par mois et un 13e salaire complet, le salaire annuel brut est de 78 000 francs.'
    },
    familyAllowances: {
        name: 'Allocations familiales',
        aliases: ['allocation pour enfant', 'allocation de formation', 'allocation de naissance', 'allocation d’adoption', 'CAF', 'allocs'],
        short: 'Somme versée chaque mois aux parents pour couvrir une partie des frais liés à un enfant.',
        long: 'L’allocation pour enfant est versée jusqu’à la fin du mois des 16 ans. L’allocation de formation la remplace dès que l’enfant commence une formation après l’école obligatoire, au plus tôt à 15 ans, et dure jusqu’à la fin de celle-ci, au plus tard à 25 ans. La Confédération fixe un montant minimal ; chaque canton peut verser davantage et ajouter une allocation de naissance ou d’adoption. La demande passe par votre employeur ou, si vous êtes à votre compte ou sans activité lucrative, par la caisse d’allocations familiales.'
    },
    apg: {
        name: 'Allocations pour perte de gain (APG)',
        aliases: ['APG', 'allocation de maternité', 'congé maternité', 'congé paternité', 'congé d’adoption', 'solde militaire', 'EO'],
        short: 'Assurance qui remplace une partie du revenu pendant un service militaire ou civil, ou à l’arrivée d’un enfant.',
        long: 'Elle couvre les jours de service à l’armée, au service civil et à la protection civile, ainsi que les 14 semaines qui suivent un accouchement. Elle couvre aussi deux semaines pour l’autre parent, deux semaines en cas d’adoption d’un enfant de moins de quatre ans, et jusqu’à 14 semaines pour s’occuper d’un enfant gravement atteint dans sa santé. En principe, il faut exercer une activité lucrative. Une cotisation est retenue sur chaque salaire pour la financer.'
    },
    accidentInsurance: {
        name: 'Assurance-accidents (LAA)',
        aliases: ['LAA', 'Suva', 'AANP', 'accident professionnel', 'accident non professionnel', 'accident de loisirs', 'UVG'],
        short: 'Assurance obligatoire pour les personnes salariées, qui paie les soins et une partie du salaire après un accident.',
        long: 'Votre employeur doit vous assurer selon la loi sur l’assurance-accidents (LAA). Dès huit heures de travail par semaine chez lui, les accidents de loisirs sont aussi couverts ; en dessous, seulement les accidents professionnels, trajet compris. Les soins sont remboursés sans franchise ni quote-part, et vous recevez 80 % du salaire dès le 3e jour qui suit l’accident. Sans emploi salarié ni chômage, c’est en général votre assurance-maladie obligatoire qui couvre l’accident.'
    },
    unemploymentInsurance: {
        name: 'Assurance-chômage (AC)',
        aliases: ['AC', 'chômage', 'indemnité de chômage', 'gain assuré', 'ORP', 'caisse de chômage', 'ALV'],
        short: 'Assurance qui verse une partie de leur ancien salaire aux personnes salariées qui perdent leur emploi.',
        long: 'Il faut en principe avoir été salarié·e au moins 12 mois dans les deux dernières années et s’inscrire à l’office régional de placement (ORP), au plus tard le premier jour pour lequel vous demandez une indemnité. Elle correspond en général à 70 % du gain assuré, ou à 80 % dans certains cas, par exemple avec des enfants à charge. Sa durée dépend surtout de votre âge et du nombre de mois cotisés. La cotisation est retenue sur votre salaire.'
    },
    salaryCertificate: {
        name: 'Certificat de salaire',
        aliases: ['attestation de salaire', 'Lohnausweis', 'formulaire 11', 'certificat annuel de salaire', 'salaire déclaré'],
        short: 'Formulaire annuel qui atteste tout ce que votre employeur vous a versé, à utiliser pour votre déclaration d’impôt.',
        long: 'Il mentionne le salaire, mais aussi les autres avantages et indemnités reçus. L’employeur doit vous en remettre un par an, en général avant la fin de janvier ; avec deux emplois dans l’année, vous en recevez deux. Dans plusieurs cantons, il l’envoie directement à l’administration fiscale. S’il manque ou contient une erreur, demandez-en un nouveau à l’employeur.'
    },
    sickPay: {
        name: 'Indemnités journalières maladie',
        aliases: [
            'perte de gain maladie',
            'assurance perte de gain',
            'indemnité journalière',
            'IJM',
            'salaire en cas de maladie',
            'arrêt maladie'
        ],
        short: 'Assurance facultative qui remplace une partie du salaire quand la maladie vous empêche de travailler.',
        long: 'L’employeur la conclut très souvent pour son personnel, sans que la loi l’y oblige ; le montant et la durée dépendent du contrat. Sans elle, l’employeur doit quand même payer le salaire pendant un temps limité : en principe trois semaines la première année de service, puis plus longtemps selon l’ancienneté. Votre contrat ou le règlement de l’entreprise indique ce qui est prévu.'
    },
    grossNetSalary: {
        name: 'Salaire brut et salaire net',
        aliases: ['salaire brut', 'salaire net', 'brut', 'net', 'cotisations sociales', 'charges sociales', 'fiche de salaire'],
        short: 'Le brut est le salaire avant les retenues ; le net est ce qui reste une fois les cotisations sociales déduites.',
        long: 'Sont retenues votre part aux assurances sociales de l’État (vieillesse, invalidité, perte de gain, chômage), celle à l’assurance-accidents non professionnels et celle au 2e pilier. Exemple : 6000 francs bruts moins 800 francs de cotisations donnent 5200 francs nets. Le net du certificat de salaire se reporte dans la déclaration d’impôt. Le montant versé sur votre compte peut être plus bas, par exemple si l’impôt à la source est aussi retenu.'
    },
    /* ── Logement ── */
    amortization: {
        name: 'Amortissement direct et indirect',
        aliases: ['amortissement', 'remboursement de l’hypothèque', 'amortissement hypothécaire', 'nantissement', 'amortir'],
        short: 'Remboursement d’une partie de l’hypothèque : directement à la banque, ou par une épargne mise en gage.',
        long: 'Avec l’amortissement direct, la dette baisse à chaque versement. Avec l’amortissement indirect, vous versez l’argent par exemple sur un pilier 3a mis en gage auprès de la banque, et la dette reste la même entre-temps. Selon les règles des banques reconnues par l’autorité de surveillance (FINMA), la dette doit descendre aux deux tiers de la valeur du bien retenue par la banque en 15 ans au plus. Exemple : pour une valeur de 900 000 francs, elle doit passer à 600 000 francs.'
    },
    chargesStatement: {
        name: 'Décompte de charges',
        aliases: ['charges', 'frais accessoires', 'acompte de charges', 'décompte de chauffage', 'frais de chauffage', 'charges locatives'],
        short: 'Relevé qui compare les charges payées d’avance avec les frais réels de chauffage, d’eau chaude et d’autres services.',
        long: 'Les charges, aussi appelées frais accessoires, s’ajoutent au loyer. Si vous les payez par acomptes, le propriétaire doit établir un décompte détaillé au moins une fois par an. Exemple : avec 1800 francs d’acomptes et 1950 francs de frais réels, il reste 150 francs à payer ; dans le cas inverse, l’argent vous est rendu. Vous ne devez que les frais prévus dans le bail, et vous pouvez demander à voir les factures.'
    },
    rentDeposit: {
        name: 'Garantie de loyer',
        aliases: ['caution', 'caution de loyer', 'dépôt de garantie', 'compte de garantie de loyer', 'sûretés'],
        short: 'Somme déposée au début de la location, sur un compte bancaire spécial à votre nom, comme garantie pour le propriétaire.',
        long: 'Aussi appelée caution, elle ne peut pas dépasser trois mois de loyer pour un logement : au plus 4500 francs pour un loyer de 1500 francs. Quand vous quittez le logement, vous la récupérez avec les intérêts. La banque la libère avec l’accord des deux parties ; si le propriétaire n’a engagé aucune procédure ni poursuite dans l’année qui suit la fin du bail, vous pouvez en obtenir la restitution sans son accord.'
    },
    mortgageRanks: {
        name: 'Hypothèque de 1er et de 2e rang',
        aliases: [
            'hypothèque',
            '1re hypothèque',
            '2e hypothèque',
            'première hypothèque',
            'deuxième hypothèque',
            'prêt hypothécaire',
            'fonds propres'
        ],
        short: 'Les deux parts d’un crédit immobilier : la première va jusqu’à environ 65 % de la valeur du bien, la seconde jusqu’à 80 %.',
        long: 'La banque prête l’argent contre des intérêts et prend le logement en garantie. La seconde part est plus risquée pour elle ; la plupart des banques demandent donc un taux plus élevé. Le reste vient de vos fonds propres, en général au moins 20 % du prix, dont une partie doit provenir d’autre chose que la caisse de pension. Exemple pour un bien de 800 000 francs : 520 000 francs en 1er rang, 120 000 francs en 2e rang et 160 000 francs de fonds propres.'
    },
    saron: {
        name: 'SARON',
        aliases: [
            'Swiss Average Rate Overnight',
            'taux du marché monétaire',
            'hypothèque SARON',
            'hypothèque à taux variable',
            'taux directeur'
        ],
        short: 'Taux d’intérêt à très court terme en francs suisses, qui sert de référence pour certaines hypothèques à taux variable.',
        long: 'Son nom vient de « Swiss Average Rate Overnight » : il se base sur des prêts garantis que les banques se font pour une nuit. La Banque nationale suisse (BNS) veille à ce qu’il reste proche de son taux directeur. Quand la BNS modifie ce taux, l’intérêt d’une hypothèque SARON change donc aussi, à la hausse ou à la baisse. Une hypothèque à taux fixe, elle, garde le même taux pendant toute sa durée.'
    },
    referenceRate: {
        name: 'Taux hypothécaire de référence',
        aliases: ['taux de référence', 'taux d’intérêt de référence', 'baisse de loyer', 'hausse de loyer', 'adaptation du loyer'],
        short: 'Taux officiel, tiré du taux moyen des hypothèques en Suisse, qui sert à adapter les loyers.',
        long: 'Il est publié tous les trois mois, arrondi au quart de pour cent, et vaut pour toute la Suisse. S’il baisse, vous pouvez en principe demander une réduction de loyer ; s’il monte, le propriétaire peut l’augmenter. L’effet dépend de chaque bail, car d’autres éléments comptent aussi, comme le renchérissement, et il ne porte que sur le loyer sans les charges. Ce n’est pas le taux directeur de la Banque nationale suisse.'
    },
    /* ── Banque et paiements ── */
    ebill: {
        name: 'eBill',
        aliases: ['e-facture', 'facture électronique', 'facture en ligne', 'autorisation permanente', 'facture e-banking'],
        short: 'Service qui envoie vos factures directement dans votre e-banking, où vous les contrôlez et autorisez le paiement.',
        long: 'Vous y trouvez le montant, l’échéance et la facture en PDF, sans passer par un e-mail. Rien n’est payé sans votre accord, sauf si vous avez créé une autorisation permanente. C’est la différence avec un prélèvement, où l’entreprise débite elle-même votre compte. La réception est gratuite ; il faut un accès à l’e-banking d’une banque qui propose eBill, puis activer le service.'
    },
    debtRegister: {
        name: 'Extrait du registre des poursuites',
        aliases: ['extrait des poursuites', 'poursuite', 'poursuites', 'office des poursuites', 'attestation de non-poursuite', 'dettes'],
        short: 'Document officiel qui indique si des poursuites pour dettes ont été engagées contre vous ces cinq dernières années.',
        long: 'Une poursuite est la démarche officielle par laquelle une personne ou une entreprise réclame l’argent que vous lui devez. L’extrait est souvent demandé pour louer un logement, obtenir un prêt ou un leasing, ou demander la nationalité suisse. Vous le commandez à l’office des poursuites, avec une copie de votre pièce d’identité. Une inscription est effacée cinq ans après la fin de la procédure ; avant, le créancier peut la retirer et l’office corrige les erreurs.'
    },
    iban: {
        name: 'IBAN',
        aliases: ['numéro de compte', 'coordonnées bancaires', 'QR-IBAN', 'International Bank Account Number', 'IID'],
        short: 'Numéro international d’un compte bancaire, à communiquer pour recevoir un paiement et à saisir pour en faire un.',
        long: 'En Suisse, il compte 21 caractères : CH, deux chiffres de contrôle, cinq chiffres pour la banque et douze caractères pour le compte. Il sert aux virements en Suisse et à l’étranger. Les chiffres de contrôle aident à repérer une faute de frappe, mais ne prouvent pas que le compte existe. Le QR-IBAN, de même longueur, est une variante réservée aux QR-factures qui portent une référence.'
    },
    qrBill: {
        name: 'QR-facture',
        aliases: ['facture QR', 'code QR', 'Swiss QR Code', 'bulletin de versement', 'section paiement', 'récépissé', 'BVR'],
        short: 'Facture suisse munie d’un code QR qui contient toutes les données nécessaires au paiement.',
        long: 'Elle se compose d’un récépissé et d’une section paiement. Pour payer, vous scannez le code avec l’application de votre banque ou dans l’e-banking ; vous pouvez aussi payer au guichet de la Poste ou envoyer un ordre de paiement à la banque par courrier. Introduite le 30 juin 2020, elle a remplacé les bulletins de versement rouges et orange, retirés le 30 septembre 2022.'
    },
    camt053: {
        name: 'Relevé camt.053',
        aliases: ['camt.053', 'camt053', 'fichier camt', 'extrait de compte électronique', 'relevé XML', 'ISO 20022', 'import bancaire'],
        short: 'Extrait de compte électronique fourni par votre banque, dans un format que les applications savent lire.',
        long: 'Son nom vient de la norme internationale ISO 20022, qui fixe la forme des messages bancaires. Le camt.053 donne les écritures d’un compte ; le camt.052 montre les mouvements en cours de journée et le camt.054 annonce les débits et les crédits, mais toutes les banques ne proposent pas ces deux derniers. Exemple : vous le téléchargez depuis votre e-banking, puis vous l’importez dans une application de budget.'
    }
};

export default texts;
