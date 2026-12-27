import type { GlossaryTexts } from '@/features/glossary/types';

/** Textes italiens du glossaire (termes de la Suisse italienne) : mêmes clés et même ordre que `catalogue.ts`. */
const texts: GlossaryTexts = {
    /* ── Santé ── */
    supplementaryInsurance: {
        name: 'Assicurazione complementare (LCA)',
        aliases: ['LCA', 'assicurazione privata', 'reparto semiprivato', 'reparto privato', 'VVG'],
        short: 'Assicurazione facoltativa per prestazioni non coperte dall’assicurazione obbligatoria delle cure medico-sanitarie.',
        long: 'Può riguardare per esempio una camera a uno o due letti in ospedale, cure dentarie, occhiali o terapie alternative. È disciplinata dalla legge sul contratto d’assicurazione (LCA): l’assicuratore può porle domande sulla salute e rifiutare di assicurarla. Le prestazioni e i prezzi cambiano da un assicuratore all’altro. Può stipularla presso un assicuratore diverso da quello dell’assicurazione di base.'
    },
    basicInsurance: {
        name: 'Assicurazione obbligatoria delle cure medico-sanitarie (LAMal)',
        aliases: ['LAMal', 'AOMS', 'assicurazione di base', 'assicurazione malattie', 'cassa malati', 'KVG'],
        short: 'Assicurazione malattie di base obbligatoria per chi è domiciliato in Svizzera, con le stesse prestazioni presso tutti gli assicuratori.',
        long: 'Copre le cure in caso di malattia e di maternità, e gli infortuni se nessuna assicurazione contro gli infortuni li prende a carico. Può scegliere liberamente l’assicuratore, che deve accettarla indipendentemente dall’età e dallo stato di salute. Chi si trasferisce in Svizzera ha tre mesi per assicurarsi; la copertura e i premi decorrono allora dal giorno in cui ha preso domicilio. Paga un premio e una parte dei costi delle cure: franchigia, aliquota percentuale e contributo alle degenze in ospedale.'
    },
    franchise: {
        name: 'Franchigia',
        aliases: ['franchigia annua', 'franchigia ordinaria', 'franchigia opzionale', 'partecipazione ai costi', 'franchise'],
        short: 'Importo che paga di tasca propria ogni anno per le cure prima che l’assicurazione malattie inizi a rimborsare.',
        long: 'Vale per anno civile ed è determinante la data della cura. Il Consiglio federale stabilisce la franchigia ordinaria degli adulti; può sceglierne una più alta in cambio di un premio ridotto, e per i bambini non c’è una franchigia ordinaria. Esempio: con una franchigia di 1000 franchi e cure per 1400 franchi nell’anno, paga dapprima 1000 franchi, poi l’aliquota percentuale del 10 % sui 400 franchi rimanenti, in tutto 1040 franchi.'
    },
    alternativeModels: {
        name: 'Modelli assicurativi alternativi',
        aliases: ['medico di famiglia', 'HMO', 'telemedicina', 'Telmed', 'scelta limitata', 'PRAXIS', 'TEL_DIG', 'PHARM', 'FLEX'],
        short: 'Forme dell’assicurazione di base in cui si rivolge dapprima a un interlocutore stabilito, con un premio che può essere più basso.',
        long: 'Secondo il modello, questo primo interlocutore è uno studio o un centro medico (medico di famiglia, HMO), un servizio per telefono o online (telemedicina) o una farmacia partner. Dai premi 2027 il calcolatore ufficiale Priminfo li suddivide in PRAXIS, TEL_DIG e PHARM, più FLEX per i modelli che lasciano la scelta tra più interlocutori. Le regole da seguire e la riduzione del premio dipendono dall’assicuratore.'
    },
    premium: {
        name: 'Premio dell’assicurazione malattie',
        aliases: ['premio', 'premi', 'premio mensile', 'premio LAMal', 'premio cassa malati', 'Priminfo'],
        short: 'Importo che versa all’assicuratore malattie, di regola ogni mese, che abbia bisogno di cure o no.',
        long: 'Ogni assicuratore stabilisce i propri premi e l’Ufficio federale della sanità pubblica (UFSP) li approva. Non dipendono dal reddito, ma dal domicilio, dalla fascia d’età, dal modello assicurativo e dalla franchigia scelta. I bambini e i giovani adulti pagano meno, e una franchigia più alta riduce il premio. Il calcolatore ufficiale Priminfo mostra i premi dell’anno di tutti gli assicuratori.'
    },
    quotePart: {
        name: 'Aliquota percentuale',
        aliases: ['partecipazione ai costi', 'quota del 10 per cento', '10 %', 'quota parte', 'quote-part'],
        short: 'Quota del 10 % dei costi delle cure che paga una volta raggiunta la franchigia, fino a un massimo annuo.',
        long: 'Oltre la franchigia l’assicurazione paga il 90 % dei costi e lei il 10 %, fino a un massimo annuo stabilito dal Consiglio federale e dimezzato per i bambini. Esempio: su 400 franchi di costi oltre la franchigia, paga 40 franchi. L’aliquota è più alta per determinati medicamenti, salvo se il medico esige il preparato originale per motivi medici. Le prestazioni specifiche di maternità ne sono esenti.'
    },
    premiumReduction: {
        name: 'Riduzione dei premi (sussidio)',
        aliases: ['sussidio', 'sussidi', 'sussidio cassa malati', 'riduzione individuale dei premi', 'RIPAM', 'aiuto per i premi'],
        short: 'Aiuto pubblico che riduce il premio dell’assicurazione malattie delle persone di condizioni economiche modeste.',
        long: 'Il suo Cantone di domicilio decide chi vi ha diritto, per quale importo e con quale procedura. Alcuni Cantoni la concedono automaticamente, in altri deve richiederla. Il Cantone la versa direttamente all’assicuratore, che la deduce dal suo premio. La finanziano insieme la Confederazione e i Cantoni.'
    },
    /* ── Prévoyance ── */
    avs13: {
        name: '13a mensilità AVS',
        aliases: ['13a rendita', '13a rendita AVS', 'tredicesima AVS', 'tredicesima rendita', 'rendita di dicembre'],
        short: 'Supplemento versato una volta all’anno, con la rendita di dicembre, a chi riceve una rendita di vecchiaia dell’AVS.',
        long: 'Le casse di compensazione dell’assicurazione per la vecchiaia e per i superstiti (AVS) l’hanno versata per la prima volta nel dicembre 2026. Corrisponde a un dodicesimo delle rendite di vecchiaia mensili ricevute nell’anno: dopo sei rendite mensili riceve quindi mezza rendita. Bisogna avere diritto a una rendita di vecchiaia in dicembre. Le rendite per superstiti e d’invalidità restano versate dodici volte all’anno, e la 13a mensilità non riduce le prestazioni complementari.'
    },
    lpp: {
        name: '2° pilastro (LPP)',
        aliases: ['LPP', 'secondo pilastro', 'previdenza professionale', 'cassa pensioni', 'cassa pensione', 'rendita LPP', 'BVG'],
        short: 'Previdenza professionale: risparmio per la vecchiaia costituito con il datore di lavoro in una cassa pensioni, oltre all’AVS.',
        long: 'La legge sulla previdenza professionale (LPP) la rende obbligatoria per i dipendenti il cui salario annuo raggiunge una soglia, adeguata regolarmente; gli indipendenti possono assicurarsi facoltativamente. I contributi sono trattenuti dal salario e il datore di lavoro versa almeno quanto tutti i dipendenti insieme. Con l’assicurazione per la vecchiaia e per i superstiti (AVS) deve permettere di mantenere in gran parte il tenore di vita dopo il pensionamento. Copre anche l’invalidità e il decesso.'
    },
    pillar3a: {
        name: 'Pilastro 3a',
        aliases: ['3a', 'terzo pilastro', '3° pilastro', 'previdenza vincolata', 'previdenza individuale vincolata', 'riscatto 3a'],
        short: 'Risparmio privato e facoltativo per la vecchiaia, deducibile dal reddito fino a un massimo annuo, ma di regola vincolato.',
        long: 'Versa i contributi presso una banca o un’assicurazione se ha un reddito da lavoro soggetto all’AVS (assicurazione per la vecchiaia e per i superstiti). Il massimo annuo è adeguato regolarmente; senza un 2° pilastro dipende dal reddito. Il denaro si ritira al più presto cinque anni prima dell’età di riferimento, salvo eccezioni, per esempio per acquistare la propria abitazione, mettersi in proprio o lasciare definitivamente la Svizzera. Dal 2026, una volta versato il massimo dell’anno, può anche recuperare i contributi mancanti del 2025 e degli anni seguenti, entro dieci anni.'
    },
    pillar3b: {
        name: 'Pilastro 3b',
        aliases: ['3b', 'previdenza libera', 'previdenza individuale libera', '3° pilastro B', 'assicurazione sulla vita'],
        short: 'Risparmio privato senza regole particolari: conto, investimenti o assicurazione sulla vita di cui dispone quando vuole.',
        long: 'Versa quanto desidera e può ritirare il denaro in qualsiasi momento. In cambio, di regola i versamenti non sono deducibili dalle imposte, a differenza del pilastro 3a. Il capitale va indicato ogni anno nella dichiarazione d’imposta ed è in genere soggetto all’imposta sulla sostanza. Esempio: un conto di risparmio o un’assicurazione sulla vita destinati alla vecchiaia.'
    },
    referenceAge: {
        name: 'Età di riferimento AVS',
        aliases: [
            'età di pensionamento',
            'età pensionabile',
            'età della pensione',
            'pensionamento anticipato',
            'pensionamento flessibile',
            'AVS 21'
        ],
        short: 'Età in cui la rendita di vecchiaia dell’AVS è versata senza riduzione né supplemento: in linea di principio 65 anni.',
        long: 'Questo termine sostituisce «età di pensionamento» nell’assicurazione per la vecchiaia e per i superstiti (AVS). Per le donne aumenta a tappe: 64 anni e 3 mesi se nate nel 1961, 64 anni e 6 mesi nel 1962, 64 anni e 9 mesi nel 1963, 65 anni dal 1964. Può riscuotere la rendita, in tutto o in parte, dai 63 anni (62 per le donne nate dal 1961 al 1969) e al più tardi a 70 anni. Una rendita anticipata è ridotta; una rendita rinviata è aumentata.'
    },
    ai: {
        name: 'Assicurazione invalidità (AI)',
        aliases: ['AI', 'rendita AI', 'rendita d’invalidità', 'ufficio AI', 'integrazione professionale', 'IV'],
        short: 'Assicurazione obbligatoria che aiuta a lavorare chi ha un danno alla salute duraturo, oppure gli versa una rendita.',
        long: 'Copre tutta la popolazione, con o senza attività lucrativa. L’assicurazione invalidità (AI) cerca dapprima di permetterle di mantenere un posto di lavoro o di ritrovarne uno, con provvedimenti d’integrazione. Esamina il diritto a una rendita solo se questi provvedimenti non bastano; l’importo dipende allora dal grado d’invalidità. La domanda si presenta all’ufficio AI del suo Cantone e la rendita inizia al più presto sei mesi dopo.'
    },
    avs: {
        name: 'Assicurazione per la vecchiaia e per i superstiti (AVS)',
        aliases: [
            'AVS',
            'rendita AVS',
            'rendita di vecchiaia',
            'rendita per superstiti',
            'contributi AVS',
            'lacuna contributiva',
            'cassa di compensazione',
            'AHV'
        ],
        short: 'Assicurazione statale obbligatoria che versa una rendita in età avanzata, o ai superstiti in caso di decesso.',
        long: 'Di regola è assicurato chi vive o lavora in Svizzera. La rendita copre i bisogni di base; l’importo dipende dai redditi e dagli anni di contribuzione. Una rendita completa richiede 44 anni: se si stabilisce in Svizzera dopo i 20 anni, le mancano degli anni e la rendita è ridotta. I contributi delle persone attive finanziano le rendite attuali.'
    },
    retirementAssets: {
        name: 'Avere di vecchiaia',
        aliases: ['avere LPP', 'capitale LPP', 'capitale di vecchiaia', 'accrediti di vecchiaia', 'tasso d’interesse minimo LPP'],
        short: 'Capitale risparmiato a suo nome nella sua cassa pensioni (2° pilastro), interessi compresi.',
        long: 'Ogni anno la cassa vi aggiunge gli accrediti di vecchiaia, cioè una percentuale del salario assicurato che dipende dall’età, e un interesse. Il Consiglio federale stabilisce l’interesse minimo per la parte obbligatoria. Il risparmio per la vecchiaia inizia il 1° gennaio dopo il compimento dei 24 anni. Al pensionamento questo capitale serve a calcolare la rendita; può chiederne almeno un quarto in capitale, entro il termine fissato dalla cassa.'
    },
    pensionCertificate: {
        name: 'Certificato di previdenza',
        aliases: ['certificato LPP', 'certificato della cassa pensioni', 'certificato d’assicurazione', 'attestato LPP'],
        short: 'Documento che la sua cassa pensioni le consegna ogni anno e che riassume la sua situazione nel 2° pilastro.',
        long: 'Indica i diritti alle prestazioni, il salario assicurato, il tasso di contribuzione e l’avere di vecchiaia, cioè il capitale già risparmiato. Ogni anno la cassa deve inoltre informarla sulla propria organizzazione e sul finanziamento. Esempio: per stimare il reddito dopo il pensionamento, vi trova la rendita prevista e il capitale accumulato.'
    },
    coordinationDeduction: {
        name: 'Deduzione di coordinamento',
        aliases: ['trattenuta di coordinamento', 'salario coordinato', 'salario assicurato LPP', 'soglia di accesso LPP'],
        short: 'Importo dedotto dal salario lordo annuo per ottenere il salario assicurato nel 2° pilastro obbligatorio.',
        long: 'Coordina il 2° pilastro con il 1°, che copre già una parte del salario. Esempio: per un salario di 80 000 franchi, una deduzione di 25 000 franchi darebbe un salario «coordinato» di 55 000 franchi, su cui si calcolano i contributi. L’importo è adeguato regolarmente all’evoluzione dei prezzi e dei salari. Le casse pensioni possono assicurare una parte maggiore del salario rispetto a questo minimo legale.'
    },
    homeOwnershipPromotion: {
        name: 'Promozione della proprietà d’abitazioni (PPA)',
        aliases: ['PPA', 'prelievo anticipato', 'costituzione in pegno', 'prelievo LPP per l’abitazione', 'WEF', 'EPL'],
        short: 'Possibilità di usare il denaro del 2° pilastro, prelevandolo o costituendolo in pegno, per l’abitazione principale.',
        long: 'Può servire ad acquistare, costruire o ristrutturare questa abitazione, o a rimborsare l’ipoteca. Un prelievo riduce le prestazioni future; è possibile ogni cinque anni, limitato dopo i 50 anni e da chiedere di regola almeno tre anni prima del pensionamento. Con la costituzione in pegno il denaro resta nella cassa pensioni e garantisce il prestito. Il coniuge o il partner registrato deve dare il consenso scritto; se vende l’abitazione, il prelievo va rimborsato.'
    },
    vestedBenefits: {
        name: 'Libero passaggio',
        aliases: [
            'conto di libero passaggio',
            'polizza di libero passaggio',
            'prestazione di libero passaggio',
            'istituto collettore',
            'cambio di lavoro LPP'
        ],
        short: 'Trasferimento del capitale del 2° pilastro su un conto bloccato quando lascia una cassa pensioni senza entrare in un’altra.',
        long: 'Succede se non ha più un impiego, va all’estero, fa una pausa per formarsi o guadagna meno della soglia minima. Apre un conto di libero passaggio presso la banca o l’istituto finanziario che preferisce, ma non può disporre liberamente del denaro. Quando torna a versare contributi, questo passa alla cassa pensioni del nuovo datore di lavoro. Se non apre un conto, è depositato presso la Fondazione istituto collettore LPP.'
    },
    supplementaryBenefits: {
        name: 'Prestazioni complementari (PC)',
        aliases: ['PC', 'PC AVS', 'PC AI', 'fabbisogno vitale', 'aiuto ai pensionati', 'EL'],
        short: 'Aiuto versato quando la rendita AVS o AI e gli altri redditi non bastano a coprire il fabbisogno vitale.',
        long: 'È un diritto previsto dalla legge e non un aiuto sociale. Riguarda chi è domiciliato in Svizzera e riceve una rendita dell’assicurazione per la vecchiaia e per i superstiti (AVS) o dell’assicurazione invalidità (AI), se la sostanza non supera una soglia fissata dalla legge. L’importo corrisponde alla differenza tra le spese riconosciute dalla legge e i redditi computabili. La domanda si presenta all’organo designato dal suo Cantone.'
    },
    lppBuyback: {
        name: 'Riscatto nel 2° pilastro',
        aliases: ['riscatto', 'riscatto LPP', 'riscatto cassa pensioni', 'riscatto di anni di contribuzione', 'lacuna previdenziale'],
        short: 'Versamento volontario alla cassa pensioni per colmare i contributi mancanti nel 2° pilastro.',
        long: 'Una lacuna nasce per esempio se non ha sempre versato contributi, se il salario aumenta o se la nuova cassa prevede prestazioni migliori. Il regolamento della cassa stabilisce l’importo possibile e il versamento è deducibile dal reddito imponibile. Le prestazioni derivanti da un riscatto non possono essere versate in capitale per tre anni. Dopo un prelievo per l’abitazione, di regola questo va rimborsato prima di un riscatto volontario.'
    },
    threePillars: {
        name: 'Sistema dei tre pilastri',
        aliases: ['1° pilastro', 'primo pilastro', 'tre pilastri', '3 pilastri', 'previdenza per la vecchiaia', 'pensione in Svizzera'],
        short: 'Organizzazione della previdenza in Svizzera: una rendita statale, una cassa pensioni legata al lavoro e un risparmio privato.',
        long: 'Il 1° pilastro, obbligatorio, copre i bisogni di base: è soprattutto l’AVS (assicurazione per la vecchiaia e per i superstiti), completata se necessario dalle prestazioni complementari. Il 2° pilastro è la previdenza professionale, obbligatoria per la maggior parte dei dipendenti; con il 1° corrisponde a circa il 60 % del reddito prima del pensionamento. Il 3° pilastro è un risparmio privato e facoltativo, vincolato (3a) o libero (3b).'
    },
    conversionRate: {
        name: 'Aliquota di conversione',
        aliases: ['tasso di conversione', 'fattore di conversione', 'aliquota minima di conversione', 'calcolo della rendita LPP', '6,8 %'],
        short: 'Percentuale che trasforma il capitale risparmiato nella cassa pensioni in una rendita annua al momento del pensionamento.',
        long: 'Per la parte obbligatoria del 2° pilastro la legge la fissa ad almeno il 6,8 % all’età di riferimento: 100 000 franchi di capitale danno allora 6800 franchi di rendita all’anno. In caso di pensionamento anticipato si applica un’aliquota più bassa. Per la parte oltre il minimo legale ogni cassa stabilisce la propria aliquota nel regolamento. L’aliquota legale non è cambiata: il 22 settembre 2024 il popolo ha respinto una riforma che doveva ridurla.'
    },
    /* ── Impôts ── */
    taxInstalments: {
        name: 'Acconti d’imposta',
        aliases: ['acconti', 'acconto', 'rate provvisorie', 'rate', 'fattura provvisoria', 'saldo d’imposta'],
        short: 'Pagamenti provvisori versati durante l’anno fiscale, prima di conoscere l’importo definitivo dell’imposta.',
        long: 'Nella maggior parte dei Cantoni le imposte cantonali e comunali si pagano così, in più rate; numero e date cambiano da un Cantone all’altro. Quando la tassazione è definitiva, versa la differenza o le viene rimborsata. Esempio: con 6000 franchi di acconti versati e un’imposta definitiva di 6500 franchi restano da pagare 500 franchi. L’imposta federale diretta è di regola esigibile in una sola volta, l’anno seguente.'
    },
    taxAssessment: {
        name: 'Decisione di tassazione',
        aliases: ['tassazione', 'notifica di tassazione', 'tassazione definitiva', 'reclamo', 'tassazione d’ufficio'],
        short: 'Lettera dell’amministrazione fiscale che stabilisce il reddito e la sostanza imponibili e l’imposta da pagare per un anno.',
        long: 'Si basa sulla sua dichiarazione d’imposta, che l’amministrazione può correggere. Se non è d’accordo, può presentare un reclamo scritto, di regola entro 30 giorni; la decisione indica il termine e l’indirizzo. Senza reclamo diventa definitiva. Se mancano informazioni, l’amministrazione stima da sé il reddito e la sostanza.'
    },
    medicalExpenses: {
        name: 'Deduzione delle spese di malattia e infortunio',
        aliases: ['spese di malattia', 'spese mediche', 'spese dentarie', 'spese d’infortunio', 'spese per disabilità'],
        short: 'Parte delle spese di malattia e d’infortunio non rimborsate che può dedurre dal reddito imponibile.',
        long: 'Per l’imposta federale diretta conta solo la parte che supera il 5 % del reddito, una volta fatte le altre deduzioni; i Cantoni stabiliscono la propria soglia. Esempio: con 60 000 franchi di reddito e 4000 franchi di spese, sono deducibili 1000 franchi. Contano le cure dentarie, i medicamenti e gli occhiali, ma non i premi della cassa malati né la prevenzione, per esempio un abbonamento fitness. Le spese per disabilità si deducono senza questa soglia; tutte queste spese devono poter essere comprovate.'
    },
    professionalExpenses: {
        name: 'Spese professionali',
        aliases: ['spese di trasporto', 'spese per i pasti', 'tragitto casa-lavoro', 'spese effettive', 'deduzione forfettaria'],
        short: 'Spese necessarie per il suo lavoro che può dedurre dal reddito nella dichiarazione d’imposta.',
        long: 'Per chi è dipendente sono soprattutto i tragitti tra casa e lavoro e i pasti fuori casa. Per chi è indipendente si tratta per esempio dell’affitto di un ufficio o dell’ammortamento di un veicolo. Gli importi ammessi, le deduzioni forfettarie e i limiti massimi cambiano secondo il Cantone e l’anno; figurano nelle istruzioni allegate alla dichiarazione.'
    },
    taxAtSource: {
        name: 'Imposta alla fonte',
        aliases: ['imposizione alla fonte', 'ritenuta alla fonte', 'permesso B', 'tassazione ordinaria ulteriore', 'TOU', 'frontaliere'],
        short: 'Imposta trattenuta ogni mese sul salario dal datore di lavoro, soprattutto per le persone straniere senza permesso C.',
        long: 'Riguarda le persone straniere domiciliate in Svizzera, salvo se loro o il coniuge hanno un permesso C o se il coniuge è svizzero, e chi abita all’estero ma lavora in Svizzera. Di regola sostituisce le imposte federale, cantonale e comunale sul reddito. Per dedurre per esempio il pilastro 3a bisogna chiedere una tassazione ordinaria entro il 31 marzo dell’anno seguente. Se abita in Svizzera, questa tassazione diventa obbligatoria a partire da un certo salario.'
    },
    anticipatoryTax: {
        name: 'Imposta preventiva',
        aliases: ['35 %', 'imposta sugli interessi', 'imposta sui dividendi', 'elenco dei titoli', 'rimborso dell’imposta preventiva'],
        short: 'Imposta del 35 % trattenuta su interessi e dividendi, poi rimborsata se li dichiara.',
        long: 'La banca le versa il 65 % dell’importo e trasferisce il 35 % alla Confederazione, che vuole così evitare che dei redditi restino nascosti. Esempio: su 300 franchi d’interessi riceve 195 franchi e 105 franchi sono trattenuti. Per recuperarli, indichi interessi e titoli nell’elenco dei titoli della dichiarazione d’imposta. Di regola il Cantone deduce poi la somma dalla fattura delle imposte cantonali.'
    },
    federalTax: {
        name: 'Imposta federale diretta (IFD)',
        aliases: ['IFD', 'imposta federale', 'imposta della Confederazione', 'imposta sul reddito', 'progressione'],
        short: 'Imposta della Confederazione sul reddito, uguale in tutta la Svizzera e più alta quando il reddito aumenta.',
        long: 'Si aggiunge alle imposte del Cantone e del Comune e riguarda il reddito delle persone fisiche e l’utile delle imprese. Il suo Cantone la calcola e la riscuote per la Confederazione, in base alla dichiarazione d’imposta. È progressiva: più il reddito è alto, più l’aliquota sale. La Confederazione non preleva un’imposta sulla sostanza.'
    },
    wealthTax: {
        name: 'Imposta sulla sostanza',
        aliases: ['sostanza', 'sostanza imponibile', 'sostanza netta', 'imposta sul patrimonio', 'debiti deducibili'],
        short: 'Imposta cantonale e comunale annua su ciò che possiede, una volta dedotti i debiti.',
        long: 'La sostanza comprende per esempio conti, titoli, l’automobile, gli immobili e le assicurazioni sulla vita con un valore di riscatto; la mobilia domestica e gli oggetti personali non ne fanno parte. Esempio: 200 000 franchi di beni e 150 000 franchi di debiti danno una sostanza netta di 50 000 franchi. Le deduzioni e l’importo a partire dal quale l’imposta è dovuta cambiano da un Cantone all’altro.'
    },
    lumpSumTax: {
        name: 'Imposta sulle prestazioni in capitale della previdenza',
        aliases: ['imposta sul prelievo', 'imposta sul capitale di previdenza', 'prelievo del pilastro 3a', 'prelievo del 2° pilastro'],
        short: 'Imposta unica dovuta quando ritira in capitale il denaro del 2° pilastro o del pilastro 3a.',
        long: 'Questo capitale è imposto a parte, senza essere aggiunto agli altri redditi, per l’anno in cui lo riceve. L’imposta federale corrisponde a un quinto della tariffa ordinaria; i Cantoni hanno regole e aliquote proprie. Anche un prelievo per acquistare la sua abitazione è imposto. Se invece il capitale del 2° pilastro passa a un’altra cassa pensioni quando cambia lavoro, non è dovuto nulla.'
    },
    cantonalTax: {
        name: 'Imposte cantonale e comunale (ICC)',
        aliases: ['ICC', 'imposta cantonale', 'imposta comunale', 'coefficiente d’imposta', 'moltiplicatore comunale'],
        short: 'Imposte del Cantone e del Comune in cui abita, sul reddito e sulla sostanza.',
        long: 'Ogni Cantone ha le proprie leggi, perciò lo stesso reddito non è tassato allo stesso modo da un Cantone all’altro. L’imposta dipende da due elementi: un’aliquota fissata dalla legge e un coefficiente, rivisto periodicamente dal Cantone e dal Comune. Due persone con lo stesso reddito possono quindi pagare un importo diverso in due Comuni dello stesso Cantone.'
    },
    taxableIncome: {
        name: 'Reddito imponibile',
        aliases: ['reddito netto', 'reddito soggetto all’imposta', 'deduzioni fiscali', 'dichiarazione d’imposta', 'deduzioni sociali'],
        short: 'Importo su cui è calcolata l’imposta sul reddito: i suoi redditi meno le deduzioni ammesse.',
        long: 'Esempio: 80 000 franchi di redditi e 15 000 franchi di deduzioni danno un reddito imponibile di 65 000 franchi. Si distinguono le spese professionali, le deduzioni generali (interessi passivi, 3° pilastro, spese di salute, donazioni) e le deduzioni sociali (figli, cura dei figli, rendite AVS o AI). Ciò che è ammesso cambia da un Cantone all’altro. Può quindi essere diverso per l’imposta federale e per quella cantonale.'
    },
    marginalRate: {
        name: 'Aliquota marginale',
        aliases: ['aliquota fiscale marginale', 'progressione fiscale', 'tariffa d’imposta', 'tasso marginale', 'ultimo franco guadagnato'],
        short: 'Quota d’imposta prelevata su ogni franco supplementare di reddito imponibile.',
        long: 'Si applica solo all’ultima parte del reddito, non a tutto; poiché l’imposta sul reddito è progressiva, di regola è più alta dell’aliquota media. Esempio: con un’aliquota marginale del 25 %, 1000 franchi imponibili in più costano 250 franchi d’imposta e una deduzione di 1000 franchi riduce l’imposta di circa 250 franchi. Dipende dal reddito, dalla situazione familiare, dal Cantone e dal Comune.'
    },
    propertyTaxValue: {
        name: 'Valore fiscale di un immobile',
        aliases: ['valore fiscale', 'valore di stima', 'valore ufficiale di stima', 'stima ufficiale', 'valore catastale'],
        short: 'Valore di un’abitazione o di un terreno usato dal Cantone per calcolare l’imposta sulla sostanza.',
        long: 'È fissato dal Cantone, che si basa per lo più sul valore di mercato, sul valore di reddito (ricavato dalla pigione) o su una combinazione dei due. Può quindi scostarsi dal prezzo di acquisto o di vendita. Non è ricalcolato ogni anno, ma rivisto periodicamente. Il nome cambia secondo il Cantone, per esempio «valore di stima» o «valore catastale».'
    },
    imputedRentalValue: {
        name: 'Valore locativo',
        aliases: [
            'reddito fittizio',
            'pigione fittizia',
            'abolizione del valore locativo',
            'imposizione della proprietà abitativa',
            'riforma 2029'
        ],
        short: 'Reddito teorico che i proprietari dichiarano per l’abitazione a uso proprio; dal 2029 non sarà più tassato.',
        long: 'Corrisponde alla pigione che l’abitazione potrebbe rendere; fino alla fine del 2028 si aggiunge al reddito imponibile, e gli interessi ipotecari e le spese di manutenzione sono deducibili. Dopo la votazione del 28 settembre 2025 il Consiglio federale ha fissato la fine di questa imposizione al 1° gennaio 2029. Da quella data le spese di manutenzione dell’abitazione a uso proprio non saranno più deducibili dall’imposta federale diretta, e la deduzione degli interessi sarà limitata.'
    },
    /* ── Travail ── */
    thirteenthSalary: {
        name: 'Tredicesima',
        aliases: ['13a mensilità', 'tredicesima mensilità', 'tredicesimo salario', '13° salario', 'gratifica'],
        short: 'Salario mensile supplementare versato oltre ai dodici salari dell’anno, se il contratto lo prevede.',
        long: 'La legge non la impone: è dovuta quando il contratto di lavoro o un contratto collettivo la prevede. Fa parte del salario e figura quindi nel certificato di salario. Esempio: con 6000 franchi lordi al mese e una tredicesima completa, il salario lordo annuo è di 78 000 franchi.'
    },
    familyAllowances: {
        name: 'Assegni familiari',
        aliases: ['assegno per i figli', 'assegno di formazione', 'assegno di nascita', 'assegno di adozione', 'CAF'],
        short: 'Somma versata ogni mese ai genitori per coprire una parte delle spese legate a un figlio.',
        long: 'L’assegno per i figli è versato fino alla fine del mese dei 16 anni. L’assegno di formazione lo sostituisce quando il figlio inizia una formazione dopo la scuola dell’obbligo, al più presto a 15 anni, e dura fino al termine di questa, al più tardi a 25 anni. La Confederazione fissa un importo minimo; ogni Cantone può versare di più e aggiungere un assegno di nascita o di adozione. La domanda passa dal datore di lavoro o, se è indipendente o senza attività lucrativa, dalla cassa di compensazione per assegni familiari.'
    },
    apg: {
        name: 'Indennità di perdita di guadagno (IPG)',
        aliases: [
            'IPG',
            'indennità di maternità',
            'congedo maternità',
            'congedo di paternità',
            'congedo di adozione',
            'servizio militare',
            'EO'
        ],
        short: 'Assicurazione che sostituisce una parte del reddito durante un servizio militare o civile, o all’arrivo di un figlio.',
        long: 'Copre i giorni di servizio nell’esercito, nel servizio civile e nella protezione civile, nonché le 14 settimane dopo un parto. Copre anche due settimane per l’altro genitore, due settimane in caso di adozione di un bambino sotto i quattro anni e fino a 14 settimane per assistere un figlio con gravi problemi di salute. Di principio bisogna esercitare un’attività lucrativa. Per finanziarla, un contributo è trattenuto da ogni salario.'
    },
    accidentInsurance: {
        name: 'Assicurazione contro gli infortuni (LAINF)',
        aliases: [
            'LAINF',
            'Suva',
            'AINP',
            'infortunio professionale',
            'infortunio non professionale',
            'infortunio nel tempo libero',
            'UVG'
        ],
        short: 'Assicurazione obbligatoria per i dipendenti, che paga le cure e una parte del salario dopo un infortunio.',
        long: 'Il datore di lavoro deve assicurarla secondo la legge sull’assicurazione contro gli infortuni (LAINF). Da otto ore di lavoro alla settimana presso di lui sono coperti anche gli infortuni nel tempo libero; al di sotto, solo quelli professionali, tragitto compreso. Le cure sono rimborsate senza franchigia né aliquota percentuale e riceve l’80 % del salario dal 3° giorno dopo l’infortunio. Chi non è dipendente né disoccupato è di regola coperto dall’assicurazione malattie obbligatoria.'
    },
    unemploymentInsurance: {
        name: 'Assicurazione contro la disoccupazione (AD)',
        aliases: ['AD', 'disoccupazione', 'indennità di disoccupazione', 'guadagno assicurato', 'URC', 'cassa di disoccupazione', 'ALV'],
        short: 'Assicurazione che versa ai dipendenti che perdono il lavoro una parte del salario precedente.',
        long: 'Di principio bisogna essere stati dipendenti per almeno 12 mesi negli ultimi due anni e iscriversi all’ufficio regionale di collocamento (URC), al più tardi il primo giorno per cui si chiede un’indennità. Questa corrisponde di regola al 70 % del guadagno assicurato, o all’80 % in certi casi, per esempio con figli a carico. La durata dipende soprattutto dall’età e dai mesi di contribuzione. Il contributo è trattenuto dal salario.'
    },
    salaryCertificate: {
        name: 'Certificato di salario',
        aliases: ['attestato di salario', 'Lohnausweis', 'modulo 11', 'certificato annuale di salario', 'dichiarazione di salario'],
        short: 'Modulo annuale che attesta tutto ciò che il datore di lavoro le ha versato, da usare per la dichiarazione d’imposta.',
        long: 'Riporta il salario, ma anche gli altri vantaggi e le indennità ricevute. Il datore di lavoro deve consegnargliene uno all’anno, di solito entro la fine di gennaio; con due impieghi nell’anno ne riceve due. In alcuni Cantoni lo invia direttamente all’autorità fiscale. Se manca o contiene un errore, ne chieda uno nuovo al datore di lavoro.'
    },
    sickPay: {
        name: 'Indennità giornaliera per malattia',
        aliases: [
            'indennità giornaliera',
            'perdita di guadagno per malattia',
            'assicurazione perdita di guadagno',
            'salario in caso di malattia',
            'IGM'
        ],
        short: 'Assicurazione facoltativa che sostituisce una parte del salario quando una malattia le impedisce di lavorare.',
        long: 'Molto spesso il datore di lavoro la stipula per il personale, senza che la legge lo obblighi; importo e durata dipendono dal contratto. Senza di essa, il datore di lavoro deve comunque pagare il salario per un tempo limitato: di principio tre settimane nel primo anno di servizio, poi più a lungo secondo l’anzianità. Il contratto o il regolamento dell’azienda indica che cosa è previsto.'
    },
    grossNetSalary: {
        name: 'Salario lordo e salario netto',
        aliases: [
            'salario lordo',
            'salario netto',
            'lordo',
            'netto',
            'contributi sociali',
            'oneri sociali',
            'busta paga',
            'conteggio salariale'
        ],
        short: 'Il lordo è il salario prima delle trattenute; il netto è ciò che resta una volta dedotti i contributi sociali.',
        long: 'Sono trattenute la sua quota alle assicurazioni sociali dello Stato (vecchiaia, invalidità, perdita di guadagno, disoccupazione), quella all’assicurazione contro gli infortuni non professionali e quella al 2° pilastro. Esempio: 6000 franchi lordi meno 800 franchi di contributi danno 5200 franchi netti. Il netto del certificato di salario va riportato nella dichiarazione d’imposta. Sul conto può arrivare meno, per esempio se è trattenuta anche l’imposta alla fonte.'
    },
    /* ── Logement ── */
    amortization: {
        name: 'Ammortamento diretto e indiretto',
        aliases: ['ammortamento', 'rimborso dell’ipoteca', 'ammortamento ipotecario', 'costituzione in pegno', 'ammortizzare'],
        short: 'Rimborso di una parte dell’ipoteca: direttamente alla banca, o tramite un risparmio costituito in pegno.',
        long: 'Con l’ammortamento diretto il debito diminuisce a ogni versamento. Con l’ammortamento indiretto versa il denaro per esempio su un pilastro 3a costituito in pegno e nel frattempo il debito resta uguale. Secondo le regole delle banche riconosciute dall’autorità di vigilanza (FINMA), il debito deve scendere ai due terzi del valore dell’immobile stimato dalla banca entro 15 anni al massimo. Esempio: per un valore di 900 000 franchi deve scendere a 600 000 franchi.'
    },
    chargesStatement: {
        name: 'Conteggio delle spese accessorie',
        aliases: ['spese accessorie', 'acconto spese', 'spese di riscaldamento', 'conguaglio', 'conteggio del riscaldamento'],
        short: 'Conteggio che confronta le spese pagate in anticipo con i costi reali di riscaldamento, acqua calda e altri servizi.',
        long: 'Le spese accessorie si aggiungono alla pigione. Se le paga in acconto, il locatore deve allestire un conteggio dettagliato almeno una volta all’anno. Esempio: con 1800 franchi di acconti e 1950 franchi di costi reali restano da pagare 150 franchi; nel caso inverso il denaro le è restituito. Deve solo le spese previste nel contratto di locazione e può chiedere di vedere le fatture.'
    },
    rentDeposit: {
        name: 'Garanzia di locazione (cauzione)',
        aliases: ['cauzione', 'deposito di garanzia', 'garanzia di affitto', 'conto di garanzia', 'deposito cauzionale'],
        short: 'Somma versata all’inizio della locazione, su un conto bancario speciale a suo nome, come garanzia per il locatore.',
        long: 'Per un’abitazione non può superare tre mesi di pigione: al massimo 4500 franchi per una pigione di 1500 franchi. Quando lascia l’alloggio, la recupera con gli interessi. La banca la libera con l’accordo di entrambe le parti; se entro un anno dalla fine del contratto il locatore non ha avviato né una procedura giudiziaria né un’esecuzione, può ottenerne la restituzione anche senza il suo consenso.'
    },
    mortgageRanks: {
        name: 'Ipoteca di 1° e 2° grado',
        aliases: [
            'ipoteca',
            'prima ipoteca',
            'seconda ipoteca',
            '1° grado',
            '2° grado',
            'credito ipotecario',
            'mezzi propri',
            'capitale proprio'
        ],
        short: 'Le due parti di un credito immobiliare: la prima arriva a circa il 65 % del valore dell’immobile, la seconda fino all’80 %.',
        long: 'La banca presta il denaro in cambio di interessi e prende l’abitazione in garanzia. La seconda parte è più rischiosa per la banca; la maggior parte delle banche chiede perciò un tasso più alto. Il resto proviene dai suoi mezzi propri, di regola almeno il 20 % del prezzo, di cui una parte deve provenire da fonti diverse dalla cassa pensioni. Esempio per un immobile di 800 000 franchi: 520 000 franchi di 1° grado, 120 000 franchi di 2° grado e 160 000 franchi di mezzi propri.'
    },
    saron: {
        name: 'SARON',
        aliases: [
            'Swiss Average Rate Overnight',
            'tasso del mercato monetario',
            'ipoteca SARON',
            'ipoteca a tasso variabile',
            'tasso guida'
        ],
        short: 'Tasso d’interesse a brevissimo termine in franchi, che serve da riferimento per certe ipoteche a tasso variabile.',
        long: 'Il nome sta per «Swiss Average Rate Overnight»: si basa su prestiti garantiti che le banche si concedono per una notte. La Banca nazionale svizzera (BNS) fa in modo che resti vicino al suo tasso guida. Quando la BNS modifica questo tasso, cambia quindi anche l’interesse di un’ipoteca SARON, al rialzo o al ribasso. Un’ipoteca a tasso fisso mantiene invece lo stesso tasso per tutta la durata.'
    },
    referenceRate: {
        name: 'Tasso ipotecario di riferimento',
        aliases: [
            'tasso di riferimento',
            'tasso d’interesse di riferimento',
            'riduzione della pigione',
            'aumento della pigione',
            'adeguamento dell’affitto'
        ],
        short: 'Tasso ufficiale, ricavato dal tasso medio delle ipoteche in Svizzera, che serve ad adeguare le pigioni.',
        long: 'È pubblicato ogni tre mesi, arrotondato al quarto di punto percentuale, e vale per tutta la Svizzera. Se scende, può di regola chiedere una riduzione della pigione; se sale, il locatore può aumentarla. L’effetto dipende dal singolo contratto, perché contano anche altri fattori come il rincaro, e riguarda solo la pigione senza le spese accessorie. Non è il tasso guida della Banca nazionale svizzera.'
    },
    /* ── Banque et paiements ── */
    ebill: {
        name: 'eBill',
        aliases: ['fattura elettronica', 'fattura online', 'autorizzazione permanente', 'fattura nell’e-banking'],
        short: 'Servizio che invia le fatture direttamente nell’e-banking, dove le controlla e autorizza il pagamento.',
        long: 'Vi trova l’importo, la data di scadenza e la fattura in PDF, senza passare da un’e-mail. Nulla è pagato senza la sua approvazione, salvo se ha creato un’autorizzazione permanente. È la differenza rispetto all’addebito diretto, in cui è l’azienda stessa ad addebitare l’importo sul suo conto. La ricezione è gratuita; servono l’e-banking di una banca che offre eBill e l’attivazione del servizio.'
    },
    debtRegister: {
        name: 'Estratto del registro delle esecuzioni',
        aliases: ['estratto delle esecuzioni', 'esecuzione', 'precetto esecutivo', 'ufficio esecuzioni', 'debiti'],
        short: 'Documento ufficiale che indica se negli ultimi cinque anni sono state avviate esecuzioni per debiti contro di lei.',
        long: 'Un’esecuzione è la procedura ufficiale con cui una persona o un’azienda chiede il denaro che le è dovuto. L’estratto è spesso richiesto per affittare un alloggio, ottenere un prestito o un leasing, o chiedere la nazionalità svizzera. Si ordina all’ufficio esecuzioni con una copia del documento d’identità. Un’iscrizione è cancellata cinque anni dopo la fine della procedura; prima, il creditore può ritirarla e l’ufficio corregge gli errori.'
    },
    iban: {
        name: 'IBAN',
        aliases: ['numero di conto', 'coordinate bancarie', 'QR-IBAN', 'International Bank Account Number', 'IID'],
        short: 'Numero internazionale di un conto bancario, da comunicare per ricevere un pagamento e da inserire per farne uno.',
        long: 'In Svizzera ha 21 caratteri: CH, due cifre di controllo, cinque cifre per la banca e dodici caratteri per il conto. Serve per i bonifici in Svizzera e all’estero. Le cifre di controllo aiutano a scoprire un errore di battitura, ma non provano che il conto esista. Il QR-IBAN, della stessa lunghezza, è una variante riservata alle QR-fatture con un riferimento.'
    },
    qrBill: {
        name: 'QR-fattura',
        aliases: ['fattura QR', 'codice QR', 'Swiss QR Code', 'polizza di versamento', 'sezione pagamento', 'ricevuta', 'PVR'],
        short: 'Fattura svizzera munita di un codice QR che contiene tutti i dati necessari al pagamento.',
        long: 'È composta da una ricevuta e da una sezione pagamento. Per pagare scansiona il codice con l’app della banca o nell’e-banking; può anche pagare allo sportello della Posta o inviare alla banca un ordine di pagamento per posta. Introdotta il 30 giugno 2020, ha sostituito le polizze di versamento rosse e arancioni, ritirate il 30 settembre 2022.'
    },
    camt053: {
        name: 'Estratto camt.053',
        aliases: ['camt.053', 'camt053', 'file camt', 'estratto conto elettronico', 'estratto XML', 'ISO 20022', 'importazione bancaria'],
        short: 'Estratto conto elettronico fornito dalla banca, in un formato che le applicazioni sanno leggere.',
        long: 'Il nome viene dalla norma internazionale ISO 20022, che definisce la forma dei messaggi bancari. Il camt.053 riporta le registrazioni di un conto; il camt.052 mostra i movimenti durante la giornata e il camt.054 segnala addebiti e accrediti, ma non tutte le banche offrono questi ultimi due. Esempio: lo scarica dall’e-banking e poi lo importa in un’applicazione di budget.'
    }
};

export default texts;
