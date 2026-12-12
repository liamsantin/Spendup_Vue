/**
 * Lettre de résiliation (roadmap Contrats, D5) : texte composé sur l'appareil dans la langue choisie (FR, DE, IT, EN),
 * indépendante de celle de l'interface. Rien n'est enregistré ni envoyé : l'utilisateur imprime ou enregistre en PDF.
 */

export const CONTRACT_LETTER_LANGS = ['fr', 'de', 'it', 'en'] as const;
export type ContractLetterLang = (typeof CONTRACT_LETTER_LANGS)[number];

export type CancellationLetterInput = {
    lang: ContractLetterLang;
    contractName: string;
    contractNumber: string | null;
    /** Fin souhaitée `yyyy-MM-dd`, ou `null` : « prochaine échéance possible ». */
    effectiveOn: string | null;
    /** Lieu d'écriture (facultatif). */
    place: string;
    /** Date de la lettre `yyyy-MM-dd`. */
    date: string;
    senderName: string;
};

export type CancellationLetter = {
    placeDate: string;
    subject: string;
    reference: string | null;
    salutation: string;
    body: string[];
    closing: string;
    signature: string;
};

type Template = {
    dateLocale: string;
    placeDate: (place: string, date: string) => string;
    subject: (name: string) => string;
    reference: (number: string) => string;
    salutation: string;
    cancelOn: (date: string) => string;
    cancelNext: string;
    confirm: string;
    closing: string;
};

const TEMPLATES: Record<ContractLetterLang, Template> = {
    fr: {
        dateLocale: 'fr-CH',
        placeDate: (place, date) => (place ? `${place}, le ${date}` : `Le ${date}`),
        subject: (name) => `Résiliation du contrat « ${name} »`,
        reference: (number) => `N° de contrat ou de police : ${number}`,
        salutation: 'Madame, Monsieur,',
        cancelOn: (date) =>
            `Par la présente, je résilie le contrat mentionné ci-dessus pour le ${date}, dans le respect du délai de préavis.`,
        cancelNext:
            'Par la présente, je résilie le contrat mentionné ci-dessus pour la prochaine échéance possible, dans le respect du délai de préavis.',
        confirm: 'Je vous remercie de me confirmer par écrit la résiliation et la date de fin du contrat.',
        closing: 'Je vous prie d’agréer, Madame, Monsieur, mes salutations distinguées.'
    },
    de: {
        dateLocale: 'de-CH',
        placeDate: (place, date) => (place ? `${place}, ${date}` : date),
        subject: (name) => `Kündigung des Vertrags «${name}»`,
        reference: (number) => `Vertrags- oder Policennummer: ${number}`,
        salutation: 'Sehr geehrte Damen und Herren',
        cancelOn: (date) => `Hiermit kündige ich den oben genannten Vertrag fristgerecht per ${date}.`,
        cancelNext: 'Hiermit kündige ich den oben genannten Vertrag fristgerecht auf den nächstmöglichen Termin.',
        confirm: 'Bitte bestätigen Sie mir die Kündigung und das Vertragsende schriftlich.',
        closing: 'Freundliche Grüsse'
    },
    it: {
        dateLocale: 'it-CH',
        placeDate: (place, date) => (place ? `${place}, ${date}` : date),
        subject: (name) => `Disdetta del contratto «${name}»`,
        reference: (number) => `Numero di contratto o di polizza: ${number}`,
        salutation: 'Gentili Signore e Signori,',
        cancelOn: (date) => `Con la presente disdico il contratto sopra indicato per il ${date}, nel rispetto del termine di preavviso.`,
        cancelNext:
            'Con la presente disdico il contratto sopra indicato per la prossima scadenza possibile, nel rispetto del termine di preavviso.',
        confirm: 'Vi prego di confermarmi per iscritto la disdetta e la data di fine del contratto.',
        closing: 'Distinti saluti'
    },
    en: {
        dateLocale: 'en-GB',
        placeDate: (place, date) => (place ? `${place}, ${date}` : date),
        subject: (name) => `Cancellation of contract “${name}”`,
        reference: (number) => `Contract or policy number: ${number}`,
        salutation: 'Dear Sir or Madam,',
        cancelOn: (date) =>
            `I hereby give notice to cancel the above contract with effect from ${date}, in accordance with the notice period.`,
        cancelNext:
            'I hereby give notice to cancel the above contract at the earliest possible date, in accordance with the notice period.',
        confirm: 'Please confirm the cancellation and the end date of the contract in writing.',
        closing: 'Yours faithfully,'
    }
};

/** Langue de lettre proposée d'après la langue de l'interface (`fr`, `de-CH`…) ; français par défaut. */
export function contractLetterLangOf(locale: string | null | undefined): ContractLetterLang {
    const short = (locale ?? '').slice(0, 2).toLowerCase();
    return (CONTRACT_LETTER_LANGS as readonly string[]).includes(short) ? (short as ContractLetterLang) : 'fr';
}

/** Date `yyyy-MM-dd` en toutes lettres (« 31 mars 2027 »), sans décalage de fuseau. */
export function formatLetterDate(ymd: string, lang: ContractLetterLang): string {
    const [y, m, d] = ymd.split('-').map(Number);
    if (!y || !m || !d) return ymd;
    return new Intl.DateTimeFormat(TEMPLATES[lang].dateLocale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(Date.UTC(y, m - 1, d))
    );
}

/** Compose la lettre. Les blocs d'adresse (expéditeur, destinataire) restent du texte libre, hors de ce calcul. */
export function buildCancellationLetter(input: CancellationLetterInput): CancellationLetter {
    const tpl = TEMPLATES[input.lang];
    const number = input.contractNumber?.trim() || null;
    return {
        placeDate: tpl.placeDate(input.place.trim(), formatLetterDate(input.date, input.lang)),
        subject: tpl.subject(input.contractName.trim()),
        reference: number ? tpl.reference(number) : null,
        salutation: tpl.salutation,
        body: [input.effectiveOn ? tpl.cancelOn(formatLetterDate(input.effectiveOn, input.lang)) : tpl.cancelNext, tpl.confirm],
        closing: tpl.closing,
        signature: input.senderName.trim()
    };
}

/** Bloc expéditeur proposé : prénom, nom, puis rue et numéro du profil. */
export function senderBlockOf(
    profile: { firstName?: string | null; name?: string | null; street?: string | null; streetNumber?: string | null } | null
): string {
    if (!profile) return '';
    const name = [profile.firstName, profile.name]
        .map((v) => v?.trim())
        .filter(Boolean)
        .join(' ');
    const street = [profile.street, profile.streetNumber]
        .map((v) => v?.trim())
        .filter(Boolean)
        .join(' ');
    return [name, street].filter(Boolean).join('\n');
}
