/**
 * Valeurs acceptées dans un fichier, avec leur libellé dans les quatre langues (les mêmes que dans l'app : un test les
 * compare aux fichiers de langue) et d'autres écritures courantes.
 */
import type { Choice } from '@/features/data-imports/types';

export const CATEGORY_TYPES: readonly Choice[] = [
    {
        value: 'depense',
        labels: ['Dépense', 'Expense', 'Ausgabe', 'Spesa'],
        also: ['dépenses', 'expenses', 'ausgaben', 'spese', 'uscite', 'débit', 'debit']
    },
    { value: 'revenu', labels: ['Revenu', 'Income', 'Einnahme', 'Entrata'], also: ['revenus', 'einnahmen', 'entrate', 'crédit', 'credit'] },
    { value: 'transfert', labels: ['Transfert', 'Transfer', 'Übertrag', 'Trasferimento'], also: ['transferts', 'transfers', 'virement'] },
    { value: 'mixte', labels: ['Mixte', 'Mixed', 'Gemischt', 'Mista'], also: ['misto', 'both', 'beides'] }
];

export const SPENDING_KINDS: readonly Choice[] = [
    { value: 'obligatoire', labels: ['Obligatoire', 'Essential', 'Notwendig', 'Necessario'], also: ['besoin', 'needs', 'need', 'fixe'] },
    { value: 'plaisir', labels: ['Plaisir', 'Lifestyle', 'Vergnügen', 'Piacere'], also: ['envie', 'wants', 'want', 'loisir'] },
    { value: 'epargne', labels: ['Épargne', 'Savings', 'Sparen', 'Risparmio'] }
];

export const TAX_NATURES: readonly Choice[] = [
    {
        value: 'pillar3aContribution',
        labels: ['Cotisation 3e pilier A', 'Pillar 3a contribution', 'Beitrag Säule 3a', 'Contributo pilastro 3a'],
        also: ['3a', '3e pilier a']
    },
    {
        value: 'pillar2BuyIn',
        labels: ['Rachat dans le 2e pilier', 'Pillar 2 buy-in', 'Einkauf in die 2. Säule', 'Riscatto nel 2° pilastro'],
        also: ['rachat lpp']
    },
    {
        value: 'healthInsurancePremium',
        labels: ['Prime d’assurance maladie', 'Health insurance premium', 'Krankenkassenprämie', "Premio dell'assicurazione malattia"],
        also: ['prime lamal']
    },
    {
        value: 'lifeInsurancePremium',
        labels: [
            'Prime d’assurance vie, accident ou 3e pilier B',
            'Life, accident or pillar 3b premium',
            'Prämie für Lebens-, Unfallversicherung oder Säule 3b',
            'Premio di assicurazione vita, infortuni o pilastro 3b'
        ],
        also: ['3b']
    },
    {
        value: 'medicalExpense',
        labels: ['Frais médicaux à ma charge', 'Medical expenses I bear', 'Selbst getragene Arztkosten', 'Spese mediche a mio carico'],
        also: ['frais médicaux']
    },
    {
        value: 'medicalReimbursement',
        labels: [
            'Remboursement de frais médicaux',
            'Medical expense reimbursement',
            'Rückerstattung von Arztkosten',
            'Rimborso di spese mediche'
        ]
    },
    {
        value: 'disabilityExpense',
        labels: ['Frais liés à un handicap', 'Disability-related expenses', 'Behinderungsbedingte Kosten', 'Spese legate a una disabilità']
    },
    {
        value: 'childcare',
        labels: ['Frais de garde d’un enfant', 'Childcare costs', 'Kinderbetreuungskosten', 'Spese di custodia di un figlio'],
        also: ['frais de garde']
    },
    {
        value: 'alimonyPaid',
        labels: ['Pension alimentaire versée', 'Alimony paid', 'Bezahlte Unterhaltsbeiträge', 'Contributi alimentari versati'],
        also: ['pension alimentaire']
    },
    { value: 'commuting', labels: ['Trajet domicile-travail', 'Commute to work', 'Arbeitsweg', 'Tragitto casa-lavoro'] },
    {
        value: 'jobExpense',
        labels: ['Autre frais professionnel', 'Other job expense', 'Andere Berufskosten', 'Altra spesa professionale'],
        also: ['frais professionnels']
    },
    {
        value: 'trainingExpense',
        labels: [
            'Formation ou perfectionnement',
            'Training or professional development',
            'Aus- oder Weiterbildung',
            'Formazione o perfezionamento'
        ],
        also: ['formation']
    },
    {
        value: 'donation',
        labels: [
            'Don à une organisation d’utilité publique',
            'Donation to a public-benefit organisation',
            'Spende an eine gemeinnützige Organisation',
            "Donazione a un'organizzazione di pubblica utilità"
        ],
        also: ['don', 'dons', 'spende', 'donazione']
    },
    {
        value: 'politicalContribution',
        labels: [
            'Cotisation ou don à un parti politique',
            'Political party contribution or donation',
            'Beitrag oder Spende an eine politische Partei',
            'Contributo o donazione a un partito politico'
        ]
    },
    {
        value: 'debtInterest',
        labels: [
            'Intérêts d’une dette ou d’une hypothèque',
            'Debt or mortgage interest',
            'Zinsen einer Schuld oder Hypothek',
            "Interessi di un debito o di un'ipoteca"
        ],
        also: ['intérêts passifs', 'schuldzinsen']
    },
    { value: 'taxPayment', labels: ['Paiement d’impôts', 'Tax payment', 'Steuerzahlung', 'Pagamento di imposte'], also: ['impôts'] }
];

export const ACCOUNT_TYPES: readonly Choice[] = [
    {
        value: 'courant',
        labels: ['Courant', 'Checking', 'Privatkonto', 'Conto corrente'],
        also: [
            'compte courant',
            'compte privé',
            'current',
            'current account',
            'bank',
            'banque',
            'girokonto',
            'kontokorrent',
            'corrente',
            'conto privato'
        ]
    },
    {
        value: 'epargne',
        labels: ['Épargne', 'Savings', 'Sparkonto', 'Risparmio'],
        also: ['compte épargne', 'saving', 'savings account', 'sparen', 'conto risparmio']
    },
    {
        value: 'credit',
        labels: ['Crédit', 'Credit', 'Kredit', 'Credito'],
        also: ['carte de crédit', 'credit card', 'kreditkarte', 'carta di credito']
    },
    { value: 'cash', labels: ['Espèces', 'Cash', 'Bargeld', 'Contanti'], also: ['liquide', 'portefeuille', 'wallet', 'bar', 'cassa'] },
    {
        value: 'investissement',
        labels: ['Investissement', 'Investment', 'Anlage', 'Investimento'],
        also: ['titres', 'dépôt', 'depot', 'brokerage', 'investments', 'investimenti']
    },
    { value: 'crypto', labels: ['Crypto', 'Crypto', 'Krypto', 'Cripto'], also: ['cryptomonnaie', 'bitcoin'] },
    { value: 'other', labels: ['Autre', 'Other', 'Andere', 'Altro'], also: ['autres', 'others', 'sonstige'] }
];

export const CURRENCIES: readonly Choice[] = [
    { value: 'CHF', labels: ['CHF', 'CHF', 'CHF', 'CHF'], also: ['fr', 'sfr', 'francs', 'franc suisse', 'franken', 'franchi'] },
    { value: 'EUR', labels: ['EUR', 'EUR', 'EUR', 'EUR'], also: ['euro', 'euros', '€'] },
    { value: 'USD', labels: ['USD', 'USD', 'USD', 'USD'], also: ['dollar', 'dollars', '$'] },
    { value: 'GBP', labels: ['GBP', 'GBP', 'GBP', 'GBP'], also: ['livre', 'pound', 'pounds', 'pfund', 'sterlina', '£'] }
];

export const TIER_NATURES: readonly Choice[] = [
    {
        value: 'person',
        labels: ['Personne', 'Person', 'Person', 'Persona'],
        also: ['particulier', 'individual', 'privatperson', 'privato']
    },
    {
        value: 'company',
        labels: ['Entreprise', 'Company', 'Unternehmen', 'Impresa'],
        also: ['société', 'business', 'firma', 'azienda', 'società']
    },
    {
        value: 'organization',
        labels: ['Organisation', 'Organization', 'Organisation', 'Organizzazione'],
        also: ['association', 'fondation', 'verein', 'stiftung', 'associazione', 'fondazione']
    },
    {
        value: 'administration',
        labels: ['Administration', 'Administration', 'Behörde', 'Amministrazione'],
        also: ['authority', 'verwaltung', 'autorità']
    },
    {
        value: 'unknown',
        labels: ['Non précisé', 'Unspecified', 'Nicht angegeben', 'Non specificato'],
        also: ['inconnu', 'unknown', 'unbekannt']
    }
];

export const TIER_ROLES: readonly Choice[] = [
    {
        value: 'contactPersonnel',
        labels: ['Contact personnel', 'Personal contact', 'Persönlicher Kontakt', 'Contatto personale'],
        also: ['contact', 'ami', 'friend', 'kontakt']
    },
    { value: 'banque', labels: ['Banque', 'Bank', 'Bank', 'Banca'] },
    { value: 'assurance', labels: ['Assurance', 'Insurance', 'Versicherung', 'Assicurazione'] },
    { value: 'employeur', labels: ['Employeur', 'Employer', 'Arbeitgeber', 'Datore di lavoro'] },
    { value: 'bailleur', labels: ['Bailleur', 'Landlord', 'Vermieter', 'Locatore'], also: ['propriétaire', 'régie'] },
    { value: 'service', labels: ['Service', 'Service', 'Dienstleistung', 'Servizio'] },
    { value: 'fournisseur', labels: ['Fournisseur', 'Supplier', 'Lieferant', 'Fornitore'], also: ['commerçant', 'merchant', 'vendor'] },
    { value: 'administration', labels: ['Administration', 'Administration', 'Behörde', 'Amministrazione'] },
    { value: 'medecin', labels: ['Médecin', 'Doctor', 'Arzt', 'Medico'] },
    { value: 'preteur', labels: ['Prêteur', 'Lender', 'Kreditgeber', 'Creditore'] },
    { value: 'emprunteur', labels: ['Emprunteur', 'Borrower', 'Kreditnehmer', 'Debitore'] },
    { value: 'other', labels: ['Autre', 'Other', 'Andere', 'Altro'] }
];

export const PAYMENT_METHOD_TYPES: readonly Choice[] = [
    {
        value: 'carte',
        labels: ['Carte', 'Card', 'Karte', 'Carta'],
        also: [
            'carte de débit',
            'carte de crédit',
            'debit card',
            'credit card',
            'debitkarte',
            'kreditkarte',
            'maestro',
            'visa',
            'mastercard'
        ]
    },
    { value: 'virement', labels: ['Virement', 'Bank transfer', 'Überweisung', 'Bonifico'], also: ['transfer', 'e-banking', 'ebanking'] },
    {
        value: 'prelevement',
        labels: ['Prélèvement', 'Direct debit', 'Lastschrift', 'Addebito diretto'],
        also: ['lsv', 'ebill', 'recouvrement direct']
    },
    { value: 'cash', labels: ['Espèces', 'Cash', 'Bargeld', 'Contanti'], also: ['liquide', 'bar'] },
    { value: 'twint', labels: ['TWINT', 'TWINT', 'TWINT', 'TWINT'] },
    { value: 'paypal', labels: ['PayPal', 'PayPal', 'PayPal', 'PayPal'] },
    { value: 'applePay', labels: ['Apple Pay', 'Apple Pay', 'Apple Pay', 'Apple Pay'], also: ['applepay'] },
    { value: 'googlePay', labels: ['Google Pay', 'Google Pay', 'Google Pay', 'Google Pay'], also: ['googlepay'] },
    { value: 'other', labels: ['Autre', 'Other', 'Andere', 'Altro'] }
];

export const RULE_SENS: readonly Choice[] = [
    {
        value: 'tous',
        labels: ['Dépenses et revenus', 'Expenses and income', 'Ausgaben und Einnahmen', 'Uscite ed entrate'],
        also: ['tous', 'tout', 'all', 'both', 'alle', 'tutti']
    },
    {
        value: 'debit',
        labels: ['Dépenses', 'Expenses', 'Ausgaben', 'Uscite'],
        also: ['dépense', 'expense', 'ausgabe', 'spesa', 'spese', 'débit']
    },
    { value: 'credit', labels: ['Revenus', 'Income', 'Einnahmen', 'Entrate'], also: ['revenu', 'einnahme', 'entrata', 'crédit'] }
];

export const EXPENSE_TYPES: readonly Choice[] = [
    {
        value: 'virement',
        labels: ['Virement permanent', 'Standing transfer', 'Dauerauftrag', 'Ordine permanente'],
        also: ['virement', 'ordre permanent', 'standing order', 'transfer']
    },
    { value: 'leasing', labels: ['Leasing', 'Leasing', 'Leasing', 'Leasing'], also: ['lease'] },
    { value: 'assurance', labels: ['Assurance', 'Insurance', 'Versicherung', 'Assicurazione'] },
    {
        value: 'credit',
        labels: ['Crédit', 'Loan', 'Kredit', 'Credito'],
        also: ['prêt', 'hypothèque', 'mortgage', 'hypothek', 'ipoteca', 'darlehen']
    },
    { value: 'abonnement', labels: ['Abonnement', 'Subscription', 'Abo', 'Abbonamento'], also: ['abonnements', 'subscriptions'] },
    { value: 'loyer', labels: ['Loyer', 'Rent', 'Miete', 'Affitto'] },
    { value: 'impot', labels: ['Impôt', 'Tax', 'Steuer', 'Imposta'], also: ['impôts', 'taxes', 'steuern', 'imposte'] },
    { value: 'service', labels: ['Service', 'Service', 'Dienstleistung', 'Servizio'] },
    { value: 'entretien', labels: ['Entretien', 'Maintenance', 'Unterhalt', 'Manutenzione'] },
    { value: 'other', labels: ['Autre', 'Other', 'Andere', 'Altro'], also: ['autres', 'sonstige'] }
];

export const INCOME_TYPES: readonly Choice[] = [
    { value: 'salaire', labels: ['Salaire', 'Salary', 'Lohn', 'Stipendio'], also: ['wage', 'gehalt', 'paie'] },
    { value: 'prime', labels: ['Prime', 'Bonus', 'Prämie', 'Premio'] },
    { value: 'treiziemeSalaire', labels: ['13e salaire', '13th salary', '13. Monatslohn', 'Tredicesima'], also: ['treizième salaire'] },
    {
        value: 'freelance',
        labels: ['Freelance', 'Freelance', 'Freelance', 'Freelance'],
        also: ['indépendant', 'self employed', 'selbständig']
    },
    { value: 'loyerEncaisse', labels: ['Loyer encaissé', 'Rent received', 'Mieteinnahme', 'Affitto incassato'], also: ['loyer'] },
    { value: 'dividende', labels: ['Dividende', 'Dividend', 'Dividende', 'Dividendo'], also: ['dividendes', 'dividends'] },
    { value: 'interet', labels: ['Intérêt', 'Interest', 'Zins', 'Interesse'], also: ['intérêts', 'zinsen', 'interessi'] },
    { value: 'rente', labels: ['Rente', 'Annuity', 'Rente', 'Rendita'] },
    { value: 'pension', labels: ['Pension', 'Pension', 'Pension', 'Pensione'], also: ['retraite'] },
    { value: 'allocation', labels: ['Allocation', 'Benefit', 'Zulage', 'Assegno'], also: ['allocations familiales', 'kinderzulage'] },
    { value: 'remboursement', labels: ['Remboursement', 'Refund', 'Rückerstattung', 'Rimborso'] },
    { value: 'other', labels: ['Autre', 'Other', 'Andere', 'Altro'], also: ['autres', 'sonstige'] }
];

const WEEKLY: Choice = {
    value: 'hebdomadaire',
    labels: ['Hebdomadaire', 'Weekly', 'Wöchentlich', 'Settimanale'],
    also: ['semaine', 'week', 'woche', 'settimana', 'chaque semaine']
};
const MONTHLY: Choice = {
    value: 'mensuel',
    labels: ['Mensuel', 'Monthly', 'Monatlich', 'Mensile'],
    also: ['mensuelle', 'mois', 'month', 'monat', 'mese', 'chaque mois']
};
const QUARTERLY: Choice = {
    value: 'trimestriel',
    labels: ['Trimestriel', 'Quarterly', 'Vierteljährlich', 'Trimestrale'],
    also: ['trimestrielle', 'trimestre', 'quarter', 'quartal', 'quartalsweise']
};
const HALF_YEARLY: Choice = {
    value: 'semestriel',
    labels: ['Semestriel', 'Biannual', 'Halbjährlich', 'Semestrale'],
    also: ['semestrielle', 'semestre', 'half-yearly', 'halbjahr']
};
const YEARLY: Choice = {
    value: 'annuel',
    labels: ['Annuel', 'Yearly', 'Jährlich', 'Annuale'],
    also: ['annuelle', 'année', 'an', 'annual', 'year', 'jahr', 'anno', 'chaque année']
};

export const EXPENSE_FREQUENCIES: readonly Choice[] = [
    {
        value: 'quotidien',
        labels: ['Quotidien', 'Daily', 'Täglich', 'Giornaliero'],
        also: ['quotidienne', 'jour', 'day', 'tag', 'giorno', 'chaque jour']
    },
    WEEKLY,
    MONTHLY,
    QUARTERLY,
    HALF_YEARLY,
    YEARLY
];
export const INCOME_FREQUENCIES: readonly Choice[] = [WEEKLY, MONTHLY, QUARTERLY, HALF_YEARLY, YEARLY];
export const BUDGET_PERIODS: readonly Choice[] = [WEEKLY, MONTHLY, QUARTERLY, YEARLY];

export const BUDGET_ROLLOVERS: readonly Choice[] = [
    {
        value: 'aucun',
        labels: ['Aucun report', 'No rollover', 'Kein Übertrag', 'Nessun riporto'],
        also: ['aucun', 'non', 'none', 'no', 'kein', 'nein', 'nessuno']
    },
    {
        value: 'reliquat',
        labels: ['Reporter le reste', "Roll over what's left", 'Rest übertragen', 'Riporta il resto'],
        also: ['reliquat', 'oui', 'yes', 'ja', 'sì']
    },
    {
        value: 'integral',
        labels: [
            'Reporter le reste et le dépassement',
            "Roll over what's left and overspending",
            'Rest und Überschreitung übertragen',
            'Riporta il resto e lo sforamento'
        ],
        also: ['intégral', 'full']
    }
];

export const BOOLEANS: readonly Choice[] = [
    {
        value: 'true',
        labels: ['Oui', 'Yes', 'Ja', 'Sì'],
        also: ['o', 'y', 'j', 's', 'si', '1', 'x', 'true', 'vrai', 'wahr', 'vero', 'actif', 'active', 'aktiv', 'attivo']
    },
    {
        value: 'false',
        labels: ['Non', 'No', 'Nein', 'No'],
        also: ['n', '0', 'false', 'faux', 'falsch', 'falso', 'inactif', 'inactive', 'inaktiv', 'inattivo']
    }
];
