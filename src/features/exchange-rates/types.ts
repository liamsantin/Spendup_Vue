/** Origine d'un cours. */
export type ExchangeRateSource =
    /** Cours de référence de la Banque centrale européenne : la source est citée à l'écran (condition de réutilisation). */
    | 'ecb'
    /** Saisie de secours de l'administrateur. */
    | 'manual'
    /** Cours figé du mode démonstration, jamais renvoyé par l'API. */
    | 'demo';

export type ExchangeRate = {
    currency: string;
    /** `1 currency = rate base`, à 10 décimales : un solde converti tombe au centime. Affiché par `formatRate`. */
    rate: number;
    /** Jour du cours (`yyyy-MM-dd`) : le dernier connu à la date demandée (week-end, jour férié, panne). */
    rateDate: string;
    source: ExchangeRateSource;
};

/** Montant et sa devise. */
export type Money = { amount: number; currency: string };

/** Réponse de `GET /api/exchange-rates`. Une devise absente = aucun cours connu : ne rien afficher, jamais 0 ni 1. */
export type ExchangeRates = {
    base: string;
    date: string;
    rates: ExchangeRate[];
};
