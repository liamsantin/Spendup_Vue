import type { GlossaryTexts } from '@/features/glossary/types';

/** Textes allemands du glossaire (allemand de Suisse : « ss », jamais d’eszett) : mêmes clés et même ordre que `catalogue.ts`. */
const texts: GlossaryTexts = {
    /* ── Santé ── */
    supplementaryInsurance: {
        name: 'Zusatzversicherung (VVG)',
        aliases: ['VVG', 'Krankenzusatzversicherung', 'Privatversicherung', 'halbprivat', 'Privatabteilung', 'LCA'],
        short: 'Freiwillige Versicherung für Leistungen, die von der obligatorischen Krankenpflegeversicherung nicht gedeckt sind.',
        long: 'Sie kann zum Beispiel ein Einzel- oder Zweibettzimmer im Spital, Zahnbehandlungen, Brillen oder alternative Behandlungsmethoden decken. Sie untersteht dem Versicherungsvertragsgesetz (VVG): Der Versicherer darf nach Ihrer Gesundheit fragen und Ihren Antrag ablehnen. Leistungen und Preise unterscheiden sich je nach Versicherer. Sie können sie bei einem anderen Versicherer abschliessen als die Grundversicherung.'
    },
    basicInsurance: {
        name: 'Obligatorische Krankenpflegeversicherung (KVG)',
        aliases: ['KVG', 'OKP', 'Grundversicherung', 'Krankenkasse', 'Krankenversicherung', 'LAMal'],
        short: 'Grundversicherung bei Krankheit, die alle Personen mit Wohnsitz in der Schweiz haben müssen, mit gleichen Leistungen bei allen Versicherern.',
        long: 'Sie deckt Behandlungen bei Krankheit und Mutterschaft sowie bei Unfall, wenn keine Unfallversicherung dafür aufkommt. Sie wählen Ihren Versicherer frei; er muss Sie unabhängig von Alter und Gesundheitszustand aufnehmen. Wer in die Schweiz zieht, hat drei Monate Zeit, sich zu versichern; Versicherungsschutz und Prämien gelten dann ab der Wohnsitznahme. Sie zahlen eine Prämie und einen Teil der Behandlungskosten: Franchise, Selbstbehalt und Beitrag an Spitalaufenthalte.'
    },
    franchise: {
        name: 'Franchise',
        aliases: ['Jahresfranchise', 'ordentliche Franchise', 'wählbare Franchise', 'Kostenbeteiligung', 'Selbstbeteiligung'],
        short: 'Betrag, den Sie jedes Jahr selbst für Behandlungen zahlen, bevor die Krankenversicherung Kosten übernimmt.',
        long: 'Sie gilt pro Kalenderjahr; massgebend ist das Datum der Behandlung. Der Bundesrat legt die ordentliche Franchise für Erwachsene fest; Sie können gegen eine tiefere Prämie eine höhere wählen, und für Kinder gibt es keine ordentliche Franchise. Beispiel: Bei einer Franchise von 1000 Franken und Behandlungskosten von 1400 Franken im Jahr zahlen Sie zuerst 1000 Franken und dann den Selbstbehalt von 10 % auf den restlichen 400 Franken, insgesamt 1040 Franken.'
    },
    alternativeModels: {
        name: 'Alternative Versicherungsmodelle',
        aliases: ['Hausarztmodell', 'HMO', 'Telmed', 'Telemedizin', 'eingeschränkte Wahl', 'PRAXIS', 'TEL_DIG', 'PHARM', 'FLEX'],
        short: 'Formen der Grundversicherung, bei denen Sie sich zuerst an eine festgelegte Anlaufstelle wenden und dafür weniger Prämie zahlen können.',
        long: 'Je nach Modell ist diese erste Anlaufstelle eine Arztpraxis oder ein Ärztezentrum (Hausarzt, HMO), ein Dienst per Telefon oder online (Telemedizin) oder eine Partnerapotheke. Ab den Prämien 2027 teilt der offizielle Prämienrechner Priminfo die Modelle in PRAXIS, TEL_DIG und PHARM ein, dazu FLEX für Modelle mit mehreren Anlaufstellen zur Wahl. Die Regeln und die Prämienreduktion hängen vom Versicherer ab.'
    },
    premium: {
        name: 'Krankenkassenprämie',
        aliases: ['Prämie', 'Prämien', 'Monatsprämie', 'KVG-Prämie', 'Priminfo'],
        short: 'Betrag, den Sie Ihrem Krankenversicherer in der Regel monatlich zahlen, unabhängig davon, ob Sie Behandlungen brauchen.',
        long: 'Jeder Versicherer legt seine Prämien fest, und das Bundesamt für Gesundheit (BAG) genehmigt sie. Sie hängen nicht vom Einkommen ab, sondern vom Wohnort, von der Altersgruppe, vom Versicherungsmodell und von der gewählten Franchise. Kinder und junge Erwachsene zahlen weniger, und eine höhere Franchise senkt die Prämie. Der offizielle Prämienrechner Priminfo zeigt die Prämien des Jahres für alle Versicherer.'
    },
    quotePart: {
        name: 'Selbstbehalt',
        aliases: ['Kostenbeteiligung', 'Selbstbeteiligung', '10 Prozent', '10 %', 'Quote-part'],
        short: 'Anteil von 10 % der Behandlungskosten, den Sie nach Erreichen der Franchise zahlen, bis zu einem Höchstbetrag pro Jahr.',
        long: 'Über der Franchise zahlt die Versicherung 90 % der Kosten und Sie 10 %, bis zu einem jährlichen Höchstbetrag, den der Bundesrat festlegt und der für Kinder halb so hoch ist. Beispiel: Bei Kosten von 400 Franken über der Franchise zahlen Sie 40 Franken. Für bestimmte Arzneimittel ist der Selbstbehalt höher, ausser die Ärztin oder der Arzt verlangt aus medizinischen Gründen das Originalpräparat. Spezifische Mutterschaftsleistungen sind davon ausgenommen.'
    },
    premiumReduction: {
        name: 'Prämienverbilligung',
        aliases: ['IPV', 'individuelle Prämienverbilligung', 'Prämienreduktion', 'Subvention', 'Subside'],
        short: 'Beitrag der öffentlichen Hand, der die Krankenkassenprämien von Personen in bescheidenen wirtschaftlichen Verhältnissen senkt.',
        long: 'Ihr Wohnkanton bestimmt, wer Anspruch hat, wie hoch der Beitrag ist und wie das Verfahren läuft. Einige Kantone gewähren ihn automatisch, in anderen müssen Sie einen Antrag stellen. Der Kanton zahlt ihn direkt dem Versicherer, der ihn von Ihrer Prämie abzieht. Bund und Kantone finanzieren ihn gemeinsam.'
    },
    /* ── Prévoyance ── */
    avs13: {
        name: '13. AHV-Rente',
        aliases: ['13. Rente', 'dreizehnte Rente', 'dreizehnte AHV-Rente', 'Dezemberrente'],
        short: 'Zuschlag, der einmal im Jahr mit der Dezemberrente an alle Personen ausbezahlt wird, die eine Altersrente der AHV beziehen.',
        long: 'Die Ausgleichskassen der Alters- und Hinterlassenenversicherung (AHV) haben sie im Dezember 2026 zum ersten Mal ausbezahlt. Sie entspricht einem Zwölftel der im Jahr bezogenen monatlichen Altersrenten: Nach sechs Monatsrenten erhalten Sie also eine halbe Rente. Voraussetzung ist der Anspruch auf eine Altersrente im Dezember. Hinterlassenen- und Invalidenrenten werden weiterhin zwölfmal pro Jahr ausbezahlt, und die 13. Rente führt nicht zu tieferen Ergänzungsleistungen.'
    },
    lpp: {
        name: '2. Säule (BVG)',
        aliases: ['BVG', 'zweite Säule', 'berufliche Vorsorge', 'Pensionskasse', 'PK', 'BVG-Rente', 'LPP'],
        short: 'Berufliche Vorsorge: Alterskapital, das Sie zusammen mit dem Arbeitgeber in einer Pensionskasse ansparen, zusätzlich zur AHV.',
        long: 'Das Gesetz über die berufliche Vorsorge (BVG) macht sie für Angestellte obligatorisch, deren Jahreslohn eine Schwelle erreicht, die regelmässig angepasst wird; Selbstständige können sich freiwillig versichern. Die Beiträge werden vom Lohn abgezogen, und der Arbeitgeber zahlt mindestens so viel wie alle Angestellten zusammen. Mit der Alters- und Hinterlassenenversicherung (AHV) soll sie den gewohnten Lebensstandard im Alter weitgehend sichern. Sie deckt auch Invalidität und Tod.'
    },
    pillar3a: {
        name: 'Säule 3a',
        aliases: ['3a', 'dritte Säule', '3. Säule', 'gebundene Vorsorge', 'gebundene Selbstvorsorge', 'Einkauf 3a'],
        short: 'Freiwilliges privates Alterssparen, bis zu einem jährlichen Höchstbetrag vom Einkommen abziehbar, aber grundsätzlich gebunden.',
        long: 'Sie zahlen bei einer Bank oder Versicherung ein, wenn Sie ein AHV-pflichtiges Erwerbseinkommen haben (AHV: Alters- und Hinterlassenenversicherung). Der Höchstbetrag wird regelmässig angepasst; ohne 2. Säule hängt er vom Einkommen ab. Das Geld ist frühestens fünf Jahre vor dem Referenzalter verfügbar, mit Ausnahmen, zum Beispiel für den Kauf des eigenen Zuhauses, die Selbstständigkeit oder die endgültige Ausreise aus der Schweiz. Seit 2026 können Sie, sobald der Höchstbetrag des Jahres einbezahlt ist, auch fehlende Beiträge für 2025 und spätere Jahre innert zehn Jahren nachzahlen.'
    },
    pillar3b: {
        name: 'Säule 3b',
        aliases: ['3b', 'freie Vorsorge', 'freie Selbstvorsorge', 'ungebundene Selbstvorsorge', 'Lebensversicherung'],
        short: 'Privates Sparen ohne besondere Regeln: Konto, Anlagen oder Lebensversicherung, über die Sie jederzeit verfügen können.',
        long: 'Sie zahlen so viel ein, wie Sie möchten, und können das Geld jederzeit beziehen. Dafür lassen sich die Einzahlungen anders als bei der Säule 3a in der Regel nicht von den Steuern abziehen. Das Guthaben gehört jedes Jahr in die Steuererklärung und unterliegt in der Regel der Vermögenssteuer. Beispiel: ein Sparkonto oder eine Lebensversicherung für die Zeit nach der Pensionierung.'
    },
    referenceAge: {
        name: 'AHV-Referenzalter',
        aliases: [
            'Referenzalter',
            'Rentenalter',
            'Pensionsalter',
            'Pensionierungsalter',
            'Frühpensionierung',
            'flexible Pensionierung',
            'AHV 21'
        ],
        short: 'Alter, in dem die Altersrente der AHV ohne Kürzung und ohne Zuschlag ausbezahlt wird: grundsätzlich 65 Jahre.',
        long: 'Der Begriff ersetzt «Rentenalter» in der Alters- und Hinterlassenenversicherung (AHV). Für Frauen steigt es schrittweise: 64 Jahre und 3 Monate bei Jahrgang 1961, 64 Jahre und 6 Monate bei 1962, 64 Jahre und 9 Monate bei 1963, 65 Jahre ab 1964. Sie können Ihre Rente ganz oder teilweise ab 63 Jahren beziehen (Frauen mit Jahrgang 1961 bis 1969 ab 62) und spätestens mit 70. Eine vorbezogene Rente wird gekürzt, eine aufgeschobene Rente erhöht.'
    },
    ai: {
        name: 'Invalidenversicherung (IV)',
        aliases: ['IV', 'IV-Rente', 'Invalidenrente', 'IV-Stelle', 'Eingliederung', 'AI'],
        short: 'Obligatorische Versicherung, die Menschen mit dauerhaften Gesundheitsproblemen bei der Arbeit unterstützt oder ihnen eine Rente zahlt.',
        long: 'Sie umfasst die ganze Bevölkerung, ob erwerbstätig oder nicht. Die Invalidenversicherung (IV) hilft Ihnen zuerst mit Eingliederungsmassnahmen, eine Stelle zu behalten oder wieder eine zu finden. Einen Rentenanspruch prüft sie nur, wenn diese Massnahmen nicht ausreichen; die Höhe hängt dann vom Invaliditätsgrad ab. Sie melden sich bei der IV-Stelle Ihres Kantons an, und die Rente beginnt frühestens sechs Monate nach der Anmeldung.'
    },
    avs: {
        name: 'Alters- und Hinterlassenenversicherung (AHV)',
        aliases: ['AHV', 'AHV-Rente', 'Altersrente', 'Hinterlassenenrente', 'AHV-Beiträge', 'Beitragslücke', 'Ausgleichskasse', 'AVS'],
        short: 'Obligatorische staatliche Versicherung, die im Alter eine Rente zahlt oder nach einem Todesfall die Hinterlassenen unterstützt.',
        long: 'Grundsätzlich sind alle versichert, die in der Schweiz wohnen oder arbeiten. Die Rente deckt den Grundbedarf; ihre Höhe hängt von Ihrem Einkommen und Ihren Beitragsjahren ab. Für eine volle Rente braucht es 44 Beitragsjahre: Wer erst nach dem 20. Altersjahr in die Schweiz zieht, hat fehlende Jahre und eine tiefere Rente. Die Beiträge der Erwerbstätigen finanzieren die heutigen Renten.'
    },
    retirementAssets: {
        name: 'Altersguthaben',
        aliases: ['BVG-Guthaben', 'BVG-Kapital', 'Vorsorgeguthaben', 'Alterskapital', 'Altersgutschriften', 'BVG-Mindestzinssatz'],
        short: 'Kapital, das auf Ihren Namen in Ihrer Pensionskasse (2. Säule) angespart ist, samt Zinsen.',
        long: 'Jedes Jahr schreibt die Kasse Altersgutschriften gut, einen Prozentsatz des versicherten Lohns je nach Alter, sowie Zinsen. Der Bundesrat legt den Mindestzins für den obligatorischen Teil fest. Das Alterssparen beginnt am 1. Januar nach dem 24. Geburtstag. Bei der Pensionierung wird aus diesem Kapital die Rente berechnet; mindestens einen Viertel können Sie als Kapital verlangen, innert der von der Kasse festgelegten Frist.'
    },
    pensionCertificate: {
        name: 'Vorsorgeausweis',
        aliases: ['Pensionskassenausweis', 'BVG-Ausweis', 'Versicherungsausweis', 'Vorsorgezertifikat', 'PK-Ausweis'],
        short: 'Dokument, das Ihnen die Pensionskasse jedes Jahr abgibt und das Ihre Situation in der 2. Säule zusammenfasst.',
        long: 'Er zeigt Ihre Leistungsansprüche, den versicherten Lohn, den Beitragssatz und das Altersguthaben, also das bereits angesparte Kapital. Die Pensionskasse muss Sie zudem jedes Jahr über ihre Organisation und Finanzierung informieren. Beispiel: Für eine Schätzung Ihres Einkommens im Alter lesen Sie dort die voraussichtliche Rente und das angesparte Kapital ab.'
    },
    coordinationDeduction: {
        name: 'Koordinationsabzug',
        aliases: ['koordinierter Lohn', 'versicherter Lohn', 'BVG-Lohn', 'Eintrittsschwelle'],
        short: 'Betrag, der vom Bruttojahreslohn abgezogen wird, um den in der obligatorischen 2. Säule versicherten Lohn zu bestimmen.',
        long: 'Er stimmt die 2. Säule auf die 1. Säule ab, die bereits einen Teil des Lohns deckt. Beispiel: Bei einem Lohn von 80 000 Franken ergäbe ein Abzug von 25 000 Franken einen «koordinierten» Lohn von 55 000 Franken, auf dem die Beiträge berechnet werden. Der Betrag wird regelmässig an die Preis- und Lohnentwicklung angepasst. Die Pensionskassen können einen grösseren Teil des Lohns versichern als dieses gesetzliche Minimum.'
    },
    homeOwnershipPromotion: {
        name: 'Wohneigentumsförderung (WEF)',
        aliases: ['WEF', 'WEF-Vorbezug', 'Vorbezug', 'Verpfändung', 'Pensionskassengeld für Wohneigentum', 'EPL'],
        short: 'Möglichkeit, Geld der 2. Säule durch Vorbezug oder Verpfändung für selbst bewohntes Wohneigentum einzusetzen.',
        long: 'Damit können Sie das Zuhause kaufen, bauen oder renovieren oder die Hypothek zurückzahlen. Ein Vorbezug kürzt die künftigen Leistungen; er ist alle fünf Jahre möglich, nach 50 begrenzt und in der Regel mindestens drei Jahre vor der Pensionierung zu beantragen. Bei der Verpfändung bleibt das Geld in der Pensionskasse und sichert das Darlehen. Ehe- oder eingetragene Partner müssen schriftlich zustimmen; beim Verkauf ist der Vorbezug zurückzuzahlen.'
    },
    vestedBenefits: {
        name: 'Freizügigkeit',
        aliases: [
            'Freizügigkeitskonto',
            'Freizügigkeitspolice',
            'Freizügigkeitsleistung',
            'Freizügigkeitsguthaben',
            'Auffangeinrichtung',
            'Stellenwechsel'
        ],
        short: 'Übertragung Ihres Kapitals der 2. Säule auf ein gesperrtes Konto, wenn Sie eine Pensionskasse verlassen, ohne in eine neue einzutreten.',
        long: 'Das ist der Fall, wenn Sie keine Stelle mehr haben, ins Ausland gehen, für eine Ausbildung pausieren oder weniger als die Eintrittsschwelle verdienen. Sie eröffnen ein Freizügigkeitskonto bei einer Bank oder einem Finanzinstitut Ihrer Wahl, können aber nicht frei über das Geld verfügen. Sobald Sie wieder Beiträge zahlen, geht es an die Pensionskasse des neuen Arbeitgebers. Ohne Konto wird es an die Stiftung Auffangeinrichtung BVG überwiesen.'
    },
    supplementaryBenefits: {
        name: 'Ergänzungsleistungen (EL)',
        aliases: ['EL', 'EL zur AHV', 'EL zur IV', 'Zusatzleistungen', 'Existenzminimum', 'PC'],
        short: 'Geldleistung für Personen, deren AHV- oder IV-Rente und übriges Einkommen die minimalen Lebenskosten nicht decken.',
        long: 'Darauf besteht ein gesetzlicher Anspruch; es ist keine Sozialhilfe. Sie richten sich an Personen mit Wohnsitz in der Schweiz, die eine Rente der Alters- und Hinterlassenenversicherung (AHV) oder der Invalidenversicherung (IV) erhalten und deren Vermögen eine gesetzliche Schwelle nicht übersteigt. Die Höhe entspricht der Differenz zwischen den gesetzlich anerkannten Ausgaben und den anrechenbaren Einnahmen. Das Gesuch stellen Sie bei der Stelle, die Ihr Kanton bestimmt.'
    },
    lppBuyback: {
        name: 'Einkauf in die 2. Säule',
        aliases: ['Einkauf', 'BVG-Einkauf', 'Pensionskasseneinkauf', 'PK-Einkauf', 'Beitragslücke', 'Vorsorgelücke', 'Rückkauf'],
        short: 'Freiwillige Einzahlung in die Pensionskasse, um fehlende Beiträge in der 2. Säule auszugleichen.',
        long: 'Eine Lücke entsteht zum Beispiel, wenn Sie nicht immer Beiträge gezahlt haben, Ihr Lohn steigt oder die neue Kasse bessere Leistungen vorsieht. Das Reglement der Kasse bestimmt den möglichen Betrag, und die Einzahlung ist vom steuerbaren Einkommen abziehbar. Leistungen aus einem Einkauf dürfen drei Jahre lang nicht als Kapital bezogen werden. Ein Vorbezug für Wohneigentum muss in der Regel zuerst zurückgezahlt sein.'
    },
    threePillars: {
        name: 'Drei-Säulen-System',
        aliases: ['1. Säule', 'erste Säule', 'drei Säulen', '3-Säulen-System', 'Altersvorsorge', 'Vorsorge'],
        short: 'Aufbau der Altersvorsorge in der Schweiz: staatliche Rente, Pensionskasse über die Arbeit und privates Sparen.',
        long: 'Die 1. Säule ist obligatorisch und deckt den Grundbedarf: Sie besteht vor allem aus der AHV (Alters- und Hinterlassenenversicherung), bei Bedarf ergänzt durch Ergänzungsleistungen. Die 2. Säule ist die berufliche Vorsorge, für die meisten Angestellten obligatorisch; mit der 1. Säule entspricht sie etwa 60 % des Einkommens vor der Pensionierung. Die 3. Säule ist freiwilliges privates Sparen, gebunden (3a) oder frei (3b).'
    },
    conversionRate: {
        name: 'Umwandlungssatz',
        aliases: ['BVG-Umwandlungssatz', 'Mindestumwandlungssatz', 'Umrechnungsfaktor', 'Rentenberechnung', '6,8 %'],
        short: 'Prozentsatz, mit dem das in der Pensionskasse angesparte Kapital bei der Pensionierung in eine Jahresrente umgerechnet wird.',
        long: 'Für den obligatorischen Teil der 2. Säule beträgt er im Referenzalter von Gesetzes wegen mindestens 6,8 %: 100 000 Franken Kapital ergeben dann 6800 Franken Rente pro Jahr. Bei einer früheren Pensionierung gilt ein tieferer Satz. Für den Teil über dem gesetzlichen Minimum legt jede Kasse den Satz in ihrem Reglement fest. Der gesetzliche Satz blieb unverändert: Das Volk lehnte am 22. September 2024 die Reform ab, die ihn senken sollte.'
    },
    /* ── Impôts ── */
    taxInstalments: {
        name: 'Akontozahlungen (Steuern)',
        aliases: ['Akonto', 'Steuerraten', 'provisorische Raten', 'Ratenzahlung', 'provisorische Steuerrechnung', 'Restbetrag'],
        short: 'Provisorische Zahlungen während des Steuerjahrs, bevor der endgültige Steuerbetrag bekannt ist.',
        long: 'In den meisten Kantonen werden die Kantons- und Gemeindesteuern so in mehreren Raten bezahlt; Anzahl und Termine sind je nach Kanton verschieden. Ist die Veranlagung definitiv, zahlen Sie die Differenz oder erhalten sie zurück. Beispiel: Bei 6000 Franken bezahlten Raten und 6500 Franken definitiver Steuer bleiben 500 Franken zu zahlen. Die direkte Bundessteuer ist in der Regel im folgenden Jahr in einem Betrag fällig.'
    },
    taxAssessment: {
        name: 'Veranlagungsverfügung',
        aliases: ['Veranlagung', 'Steuerveranlagung', 'definitive Veranlagung', 'Steuerbescheid', 'Einsprache', 'Ermessensveranlagung'],
        short: 'Schreiben der Steuerverwaltung, das Ihr steuerbares Einkommen und Vermögen und den für ein Jahr geschuldeten Steuerbetrag festlegt.',
        long: 'Sie beruht auf Ihrer Steuererklärung, die von der Steuerverwaltung korrigiert werden kann. Sind Sie nicht einverstanden, können Sie schriftlich Einsprache erheben, in der Regel innert 30 Tagen; Frist und Adresse stehen in der Verfügung. Ohne Einsprache wird sie rechtskräftig, also endgültig. Fehlen Angaben, schätzt die Steuerverwaltung Einkommen und Vermögen selbst ein.'
    },
    medicalExpenses: {
        name: 'Abzug für Krankheits- und Unfallkosten',
        aliases: ['Krankheitskosten', 'Unfallkosten', 'Arztkosten', 'Zahnarztkosten', 'Gesundheitskosten', 'behinderungsbedingte Kosten'],
        short: 'Teil Ihrer selbst getragenen Krankheits- und Unfallkosten, den Sie vom steuerbaren Einkommen abziehen können.',
        long: 'Bei der direkten Bundessteuer zählt nur der Teil über 5 % des Einkommens nach Vornahme der übrigen Abzüge; die Kantone legen ihre eigene Schwelle fest. Beispiel: Bei 60 000 Franken Einkommen und 4000 Franken Kosten sind 1000 Franken abziehbar. Zahnbehandlungen, Medikamente und Brillen zählen, nicht aber Krankenkassenprämien und Prävention, etwa ein Fitnessabonnement. Behinderungsbedingte Kosten sind ohne diese Schwelle abziehbar; alle Kosten müssen sich belegen lassen.'
    },
    professionalExpenses: {
        name: 'Berufskosten',
        aliases: ['Berufsauslagen', 'Gewinnungskosten', 'Fahrkosten', 'Arbeitsweg', 'Verpflegungskosten', 'Berufskostenpauschale'],
        short: 'Ausgaben, die für Ihre Arbeit nötig sind und die Sie in der Steuererklärung vom Einkommen abziehen können.',
        long: 'Bei Angestellten sind es vor allem die Fahrten zwischen Wohnort und Arbeitsplatz und die auswärtige Verpflegung. Bei Selbstständigen zählen zum Beispiel die Büromiete oder die Abschreibung eines Fahrzeugs dazu. Zulässige Beträge, Pauschalen und Höchstbeträge ändern je nach Kanton und Jahr; sie stehen in der Wegleitung zur Steuererklärung.'
    },
    taxAtSource: {
        name: 'Quellensteuer',
        aliases: ['QST', 'Quellenbesteuerung', 'Ausweis B', 'nachträgliche ordentliche Veranlagung', 'NOV', 'Grenzgänger'],
        short: 'Steuer, die der Arbeitgeber jeden Monat vom Lohn abzieht, vor allem bei ausländischen Personen ohne Ausweis C.',
        long: 'Sie gilt für ausländische Personen mit Wohnsitz in der Schweiz, ausser sie oder ihr Ehepartner haben einen Ausweis C oder der Ehepartner hat den Schweizer Pass, und für Personen, die im Ausland wohnen und hier arbeiten. Sie ersetzt in der Regel die Einkommenssteuern von Bund, Kanton und Gemeinde. Wer etwa die Säule 3a abziehen will, muss bis am 31. März des Folgejahres eine ordentliche Veranlagung beantragen. Wer in der Schweiz wohnt, wird ab einem bestimmten Lohn immer so veranlagt.'
    },
    anticipatoryTax: {
        name: 'Verrechnungssteuer',
        aliases: [
            'VST',
            '35 %',
            'Steuer auf Zinsen',
            'Steuer auf Dividenden',
            'Wertschriftenverzeichnis',
            'Rückerstattung der Verrechnungssteuer'
        ],
        short: 'Steuer von 35 % auf Zinsen und Dividenden, die Sie zurückerhalten, wenn Sie die Erträge deklarieren.',
        long: 'Die Bank zahlt Ihnen 65 % des Betrags aus und überweist 35 % an den Bund, der so verhindern will, dass Erträge verschwiegen werden. Beispiel: Bei 300 Franken Zins erhalten Sie 195 Franken, 105 Franken werden zurückbehalten. Um sie zurückzuerhalten, tragen Sie Zinsen und Wertschriften im Wertschriftenverzeichnis der Steuererklärung ein. In der Regel zieht der Kanton den Betrag dann von der Rechnung für die kantonalen Steuern ab.'
    },
    federalTax: {
        name: 'Direkte Bundessteuer',
        aliases: ['dBSt', 'Bundessteuer', 'Einkommenssteuer des Bundes', 'Einkommenssteuer', 'Progression'],
        short: 'Einkommenssteuer des Bundes: in der ganzen Schweiz gleich, mit einem Satz, der mit dem Einkommen steigt.',
        long: 'Sie kommt zu den Steuern von Kanton und Gemeinde hinzu und betrifft das Einkommen von Privatpersonen und den Gewinn von Unternehmen. Ihr Kanton berechnet und erhebt sie für den Bund, gestützt auf Ihre Steuererklärung. Sie ist progressiv: Je höher das Einkommen, desto höher der Satz. Eine Vermögenssteuer erhebt der Bund nicht.'
    },
    wealthTax: {
        name: 'Vermögenssteuer',
        aliases: ['Vermögen', 'steuerbares Vermögen', 'Reinvermögen', 'Nettovermögen', 'Schuldenabzug'],
        short: 'Jährliche Steuer von Kanton und Gemeinde auf dem, was Sie besitzen, nach Abzug Ihrer Schulden.',
        long: 'Zum Vermögen gehören zum Beispiel Konten, Wertschriften, das Auto, Liegenschaften und Lebensversicherungen mit Rückkaufswert; Hausrat und persönliche Gebrauchsgegenstände zählen nicht dazu. Beispiel: 200 000 Franken Vermögenswerte und 150 000 Franken Schulden ergeben ein Reinvermögen von 50 000 Franken. Die Abzüge und der Betrag, ab dem die Steuer geschuldet ist, sind je nach Kanton verschieden.'
    },
    lumpSumTax: {
        name: 'Steuer auf Kapitalleistungen aus Vorsorge',
        aliases: ['Kapitalauszahlungssteuer', 'Kapitalbezugssteuer', 'Kapitalbezug', 'Bezug der Säule 3a', 'Kapitalsteuer Pensionskasse'],
        short: 'Einmalige Steuer, wenn Sie Geld aus der 2. Säule oder der Säule 3a als Kapital beziehen.',
        long: 'Das Kapital wird getrennt vom übrigen Einkommen besteuert, und zwar für das Jahr, in dem Sie es erhalten. Die Bundessteuer beträgt einen Fünftel des ordentlichen Tarifs; die Kantone haben eigene Regeln und Sätze. Auch ein Bezug für den Kauf des Eigenheims wird besteuert. Geht das Kapital der 2. Säule bei einem Stellenwechsel an eine andere Pensionskasse, ist hingegen nichts geschuldet.'
    },
    cantonalTax: {
        name: 'Kantons- und Gemeindesteuern',
        aliases: ['Kantonssteuer', 'Staatssteuer', 'Gemeindesteuer', 'Steuerfuss', 'Staats- und Gemeindesteuern', 'ICC'],
        short: 'Steuern des Kantons und der Gemeinde, in der Sie wohnen, auf Einkommen und Vermögen.',
        long: 'Jeder Kanton hat eigene Gesetze, deshalb wird das gleiche Einkommen nicht überall gleich besteuert. Die Steuer hängt von zwei Elementen ab: vom gesetzlich festgelegten Steuersatz und vom Steuerfuss, den Kanton und Gemeinde periodisch neu festlegen. Zwei Personen mit gleichem Einkommen können also in zwei Gemeinden desselben Kantons unterschiedlich viel zahlen.'
    },
    taxableIncome: {
        name: 'Steuerbares Einkommen',
        aliases: ['Nettoeinkommen', 'zu versteuerndes Einkommen', 'Steuerabzüge', 'Steuererklärung', 'Sozialabzüge'],
        short: 'Betrag, auf dem die Einkommenssteuer berechnet wird: Ihre Einkünfte minus die zulässigen Abzüge.',
        long: 'Beispiel: 80 000 Franken Einkünfte und 15 000 Franken Abzüge ergeben ein steuerbares Einkommen von 65 000 Franken. Es gibt Berufskosten, allgemeine Abzüge (Schuldzinsen, 3. Säule, Gesundheitskosten, Spenden) und Sozialabzüge (Kinder, Kinderbetreuung, AHV- oder IV-Renten). Was zulässig ist, unterscheidet sich je nach Kanton. Der Betrag kann deshalb bei der Bundessteuer und bei der Kantonssteuer verschieden sein.'
    },
    marginalRate: {
        name: 'Grenzsteuersatz',
        aliases: ['marginaler Steuersatz', 'Steuerprogression', 'Steuertarif', 'Steuersatz', 'letzter verdienter Franken'],
        short: 'Steueranteil, der auf jedem zusätzlichen Franken des steuerbaren Einkommens anfällt.',
        long: 'Er gilt nur für den letzten Teil des Einkommens, nicht für das ganze; weil die Einkommenssteuer progressiv ist, liegt er meist über dem Durchschnittssatz. Beispiel: Bei einem Grenzsteuersatz von 25 % kosten 1000 zusätzliche steuerbare Franken 250 Franken Steuern, und ein Abzug von 1000 Franken senkt die Steuer um rund 250 Franken. Er hängt vom Einkommen, von der Familiensituation, vom Kanton und von der Gemeinde ab.'
    },
    propertyTaxValue: {
        name: 'Steuerwert einer Liegenschaft',
        aliases: ['Steuerwert', 'amtlicher Wert', 'Katasterwert', 'amtliche Schatzung', 'Vermögenssteuerwert', 'Liegenschaftswert'],
        short: 'Wert einer Wohnung, eines Hauses oder eines Grundstücks, den der Kanton für die Vermögenssteuer verwendet.',
        long: 'Er wird vom Kanton festgelegt, der meist auf den Verkehrswert (Marktpreis), auf den Ertragswert (aus der Miete berechnet) oder auf eine Mischung aus beiden abstellt. Er kann deshalb vom Kauf- oder Verkaufspreis abweichen. Er wird nicht jedes Jahr, sondern periodisch neu festgelegt. Die Bezeichnung ist je nach Kanton verschieden, zum Beispiel «Katasterwert» oder «amtliche Schatzung».'
    },
    imputedRentalValue: {
        name: 'Eigenmietwert',
        aliases: ['fiktive Miete', 'Abschaffung Eigenmietwert', 'Wohneigentumsbesteuerung', 'Systemwechsel', 'Reform 2029'],
        short: 'Fiktives Einkommen, das Eigentümer für ihr selbst genutztes Wohneigentum deklarieren; ab 2029 wird es nicht mehr besteuert.',
        long: 'Er entspricht der Miete, die das Zuhause einbringen könnte; bis Ende 2028 zählt er zum steuerbaren Einkommen, und Hypothekarzinsen und Unterhaltskosten sind abziehbar. Nach der Abstimmung vom 28. September 2025 hat der Bundesrat das Ende dieser Besteuerung auf den 1. Januar 2029 festgelegt. Ab dann sind bei der direkten Bundessteuer die Unterhaltskosten des selbst genutzten Wohneigentums nicht mehr und die Schuldzinsen nur noch beschränkt abziehbar.'
    },
    /* ── Travail ── */
    thirteenthSalary: {
        name: '13. Monatslohn',
        aliases: ['dreizehnter Monatslohn', '13. Lohn', 'Dreizehnter', 'Jahresendlohn', 'Gratifikation'],
        short: 'Zusätzlicher Monatslohn neben den zwölf Löhnen des Jahres, sofern Ihr Vertrag ihn vorsieht.',
        long: 'Das Gesetz schreibt ihn nicht vor: Er ist geschuldet, wenn der Arbeitsvertrag oder ein Gesamtarbeitsvertrag ihn vorsieht. Er gehört zum Lohn und steht deshalb im Lohnausweis. Beispiel: Bei 6000 Franken brutto im Monat und einem vollen 13. Monatslohn beträgt der Bruttojahreslohn 78 000 Franken.'
    },
    familyAllowances: {
        name: 'Familienzulagen',
        aliases: ['Kinderzulage', 'Ausbildungszulage', 'Kindergeld', 'Geburtszulage', 'Adoptionszulage', 'FAK', 'Familienausgleichskasse'],
        short: 'Betrag, den Eltern jeden Monat erhalten, um einen Teil der Kosten für ein Kind zu decken.',
        long: 'Die Kinderzulage wird bis Ende des Monats bezahlt, in dem das Kind 16 wird. Die Ausbildungszulage ersetzt sie, sobald das Kind nach der obligatorischen Schule eine Ausbildung beginnt, frühestens mit 15, und läuft bis zu deren Ende, längstens bis 25. Der Bund legt einen Mindestbetrag fest; die Kantone können mehr zahlen und eine Geburts- oder Adoptionszulage vorsehen. Das Gesuch läuft über den Arbeitgeber oder, wenn Sie selbstständig oder nicht erwerbstätig sind, über die Familienausgleichskasse.'
    },
    apg: {
        name: 'Erwerbsersatz (EO)',
        aliases: [
            'EO',
            'Erwerbsersatzordnung',
            'Mutterschaftsentschädigung',
            'Mutterschaftsurlaub',
            'Vaterschaftsurlaub',
            'Adoptionsurlaub',
            'APG'
        ],
        short: 'Versicherung, die einen Teil des Einkommens während Militär- oder Zivildienst oder bei der Ankunft eines Kindes ersetzt.',
        long: 'Sie deckt die Diensttage in Armee, Zivildienst und Zivilschutz sowie die 14 Wochen nach einer Geburt. Dazu kommen zwei Wochen für den anderen Elternteil, zwei Wochen bei der Adoption eines Kindes unter vier Jahren und bis zu 14 Wochen für die Betreuung eines gesundheitlich schwer beeinträchtigten Kindes. Grundsätzlich müssen Sie erwerbstätig sein. Zur Finanzierung wird auf jedem Lohn ein Beitrag abgezogen.'
    },
    accidentInsurance: {
        name: 'Unfallversicherung (UVG)',
        aliases: ['UVG', 'Suva', 'NBUV', 'BUV', 'Berufsunfall', 'Nichtberufsunfall', 'Freizeitunfall', 'LAA'],
        short: 'Obligatorische Versicherung für Angestellte, die nach einem Unfall die Behandlung und einen Teil des Lohns zahlt.',
        long: 'Ihr Arbeitgeber muss Sie nach dem Unfallversicherungsgesetz (UVG) versichern. Ab acht Arbeitsstunden pro Woche bei ihm sind auch Freizeitunfälle gedeckt; darunter nur Berufsunfälle, der Arbeitsweg eingeschlossen. Behandlungen werden ohne Franchise und Selbstbehalt bezahlt, und ab dem 3. Tag nach dem Unfall erhalten Sie 80 % des Lohns. Wer weder angestellt noch arbeitslos gemeldet ist, ist in der Regel über die obligatorische Krankenversicherung gedeckt.'
    },
    unemploymentInsurance: {
        name: 'Arbeitslosenversicherung (ALV)',
        aliases: ['ALV', 'Arbeitslosigkeit', 'Arbeitslosengeld', 'Arbeitslosenentschädigung', 'Taggeld', 'RAV', 'Arbeitslosenkasse', 'AC'],
        short: 'Versicherung, die Angestellten nach dem Verlust der Stelle einen Teil des früheren Lohns zahlt.',
        long: 'Grundsätzlich müssen Sie in den letzten zwei Jahren mindestens 12 Monate angestellt gewesen sein und sich beim Regionalen Arbeitsvermittlungszentrum (RAV) anmelden, spätestens am ersten Tag, für den Sie Leistungen beanspruchen. Die Entschädigung beträgt in der Regel 70 % des versicherten Lohns, in gewissen Fällen 80 %, zum Beispiel wenn Sie für Kinder sorgen. Die Dauer hängt vor allem von Alter und Beitragsmonaten ab. Der Beitrag wird vom Lohn abgezogen.'
    },
    salaryCertificate: {
        name: 'Lohnausweis',
        aliases: ['Jahreslohnausweis', 'Lohnbescheinigung', 'Lohnausweisformular', 'Formular 11', 'Salärausweis'],
        short: 'Jährliches Formular, das alle Zahlungen Ihres Arbeitgebers bescheinigt und für die Steuererklärung nötig ist.',
        long: 'Er enthält den Lohn, aber auch weitere erhaltene Leistungen und Zulagen. Der Arbeitgeber muss Ihnen jedes Jahr einen ausstellen, üblicherweise bis Ende Januar; bei zwei Stellen im Jahr erhalten Sie zwei. In mehreren Kantonen schickt er ihn direkt an die Steuerverwaltung. Fehlt der Lohnausweis oder enthält er einen Fehler, verlangen Sie beim Arbeitgeber einen neuen.'
    },
    sickPay: {
        name: 'Krankentaggeld',
        aliases: ['Krankentaggeldversicherung', 'KTG', 'Taggeldversicherung', 'Lohnfortzahlung', 'Lohn bei Krankheit', 'Erwerbsausfall'],
        short: 'Freiwillige Versicherung, die einen Teil des Lohns ersetzt, wenn Sie wegen Krankheit nicht arbeiten können.',
        long: 'Arbeitgeber schliessen sie sehr oft für ihr Personal ab, ohne gesetzlich dazu verpflichtet zu sein; Höhe und Dauer hängen vom Vertrag ab. Ohne sie muss der Arbeitgeber den Lohn trotzdem für beschränkte Zeit zahlen: im ersten Dienstjahr grundsätzlich drei Wochen, danach je nach Dienstdauer länger. Was gilt, steht in Ihrem Vertrag oder im Reglement des Betriebs.'
    },
    grossNetSalary: {
        name: 'Bruttolohn und Nettolohn',
        aliases: ['Bruttolohn', 'Nettolohn', 'brutto', 'netto', 'Lohnabzüge', 'Sozialabgaben', 'Lohnabrechnung'],
        short: 'Brutto ist der Lohn vor den Abzügen; netto bleibt nach Abzug der Sozialversicherungsbeiträge übrig.',
        long: 'Abgezogen wird Ihr Anteil an den staatlichen Sozialversicherungen (Alter, Invalidität, Erwerbsersatz, Arbeitslosigkeit), an der Nichtberufsunfallversicherung und an der 2. Säule. Beispiel: 6000 Franken brutto minus 800 Franken Beiträge ergeben 5200 Franken netto. Der Nettolohn im Lohnausweis gehört in die Steuererklärung. Auf Ihr Konto kommt unter Umständen weniger, zum Beispiel wenn auch die Quellensteuer abgezogen wird.'
    },
    /* ── Logement ── */
    amortization: {
        name: 'Direkte und indirekte Amortisation',
        aliases: ['Amortisation', 'Rückzahlung der Hypothek', 'Hypothek amortisieren', 'Verpfändung', 'indirekte Amortisation'],
        short: 'Rückzahlung eines Teils der Hypothek: direkt an die Bank oder über ein verpfändetes Sparguthaben.',
        long: 'Bei der direkten Amortisation sinkt die Schuld mit jeder Zahlung. Bei der indirekten Amortisation zahlen Sie das Geld zum Beispiel in eine verpfändete Säule 3a ein, und die Schuld bleibt in dieser Zeit gleich. Nach den von der Finanzmarktaufsicht (FINMA) anerkannten Regeln der Banken muss die Schuld innert höchstens 15 Jahren auf zwei Drittel des Werts sinken, den die Bank für das Objekt annimmt. Beispiel: bei einem Wert von 900 000 Franken auf 600 000 Franken.'
    },
    chargesStatement: {
        name: 'Nebenkostenabrechnung',
        aliases: ['Nebenkosten', 'NK-Abrechnung', 'akonto', 'Heizkostenabrechnung', 'Heizkosten', 'NK'],
        short: 'Abrechnung, die Ihre Anzahlungen mit den tatsächlichen Kosten für Heizung, Warmwasser und Weiteres vergleicht.',
        long: 'Nebenkosten kommen zum Mietzins hinzu. Zahlen Sie sie «akonto», also als Anzahlung, muss der Vermieter mindestens einmal im Jahr eine detaillierte Abrechnung erstellen. Beispiel: Bei 1800 Franken Anzahlungen und 1950 Franken effektiven Kosten sind noch 150 Franken zu zahlen; im umgekehrten Fall erhalten Sie Geld zurück. Sie schulden nur, was im Mietvertrag vereinbart ist, und dürfen die Belege einsehen.'
    },
    rentDeposit: {
        name: 'Mietkaution',
        aliases: ['Kaution', 'Depot', 'Mietzinsdepot', 'Mietkautionskonto', 'Mietdepot', 'Sicherheit'],
        short: 'Betrag, den Sie zu Beginn der Miete als Sicherheit für den Vermieter auf ein spezielles Konto auf Ihren Namen einzahlen.',
        long: 'Für eine Wohnung darf sie höchstens drei Monatsmieten betragen: bei einer Miete von 1500 Franken also maximal 4500 Franken. Beim Auszug erhalten Sie sie mit Zins zurück. Die Bank gibt sie frei, wenn beide Parteien einverstanden sind; hat der Vermieter innert eines Jahres nach Mietende weder ein Gerichtsverfahren noch eine Betreibung eingeleitet, können Sie die Rückgabe auch ohne seine Zustimmung verlangen.'
    },
    mortgageRanks: {
        name: '1. und 2. Hypothek',
        aliases: ['Hypothek', 'erste Hypothek', 'zweite Hypothek', '1. Rang', '2. Rang', 'Hypothekarkredit', 'Eigenmittel', 'Eigenkapital'],
        short: 'Die beiden Teile eines Immobilienkredits: Der erste reicht bis etwa 65 % des Objektwerts, der zweite bis 80 %.',
        long: 'Die Bank leiht das Geld gegen Zins und nimmt die Liegenschaft als Pfand. Der zweite Teil ist für sie riskanter; die meisten Banken verlangen deshalb einen höheren Zins. Der Rest stammt aus Ihren Eigenmitteln, in der Regel mindestens 20 % des Preises, wovon ein Teil nicht aus der Pensionskasse kommen darf. Beispiel für ein Objekt von 800 000 Franken: 520 000 Franken als 1. Hypothek, 120 000 Franken als 2. Hypothek und 160 000 Franken Eigenmittel.'
    },
    saron: {
        name: 'SARON',
        aliases: ['Swiss Average Rate Overnight', 'Geldmarktzins', 'SARON-Hypothek', 'Geldmarkthypothek', 'variable Hypothek', 'Leitzins'],
        short: 'Sehr kurzfristiger Zinssatz in Franken, der als Referenz für bestimmte Hypotheken mit variablem Zins dient.',
        long: 'Der Name steht für «Swiss Average Rate Overnight»: Er beruht auf besicherten Krediten, die sich Banken für eine Nacht gewähren. Die Schweizerische Nationalbank (SNB) sorgt dafür, dass er nahe an ihrem Leitzins bleibt. Ändert die SNB diesen Zins, ändert sich deshalb auch der Zins einer SARON-Hypothek, nach oben oder nach unten. Eine Festhypothek behält dagegen während der ganzen Laufzeit den gleichen Zins.'
    },
    referenceRate: {
        name: 'Hypothekarischer Referenzzinssatz',
        aliases: ['Referenzzinssatz', 'Referenzzins', 'Mietzinssenkung', 'Mietzinserhöhung', 'Mietzinsanpassung'],
        short: 'Offizieller Zinssatz, abgeleitet vom Durchschnitt der Hypothekarzinsen, der für die Anpassung der Mieten gilt.',
        long: 'Er wird alle drei Monate veröffentlicht, auf ein Viertelprozent gerundet und gilt für die ganze Schweiz. Sinkt er, können Sie grundsätzlich eine Senkung des Mietzinses verlangen; steigt er, darf der Vermieter ihn erhöhen. Die Wirkung hängt vom einzelnen Mietverhältnis ab, weil auch andere Faktoren wie die Teuerung zählen, und betrifft nur den Mietzins ohne Nebenkosten. Er ist nicht der Leitzins der Schweizerischen Nationalbank.'
    },
    /* ── Banque et paiements ── */
    ebill: {
        name: 'eBill',
        aliases: ['E-Rechnung', 'elektronische Rechnung', 'Onlinerechnung', 'Dauerfreigabe', 'Rechnung im E-Banking'],
        short: 'Dienst, der Ihre Rechnungen direkt ins E-Banking liefert, wo Sie sie prüfen und die Zahlung freigeben.',
        long: 'Dort finden Sie den Betrag, das Fälligkeitsdatum und die Rechnung als PDF, ohne Umweg über E-Mail. Nichts wird ohne Ihre Freigabe bezahlt, ausser Sie haben eine Dauerfreigabe eingerichtet. Das ist der Unterschied zur Lastschrift, bei der das Unternehmen Ihr Konto selbst belastet. Der Empfang ist kostenlos; nötig sind ein E-Banking bei einer Bank, die eBill anbietet, und die Aktivierung des Dienstes.'
    },
    debtRegister: {
        name: 'Betreibungsregisterauszug',
        aliases: ['Betreibungsauszug', 'Betreibung', 'Betreibungsregister', 'Betreibungsamt', 'Schulden'],
        short: 'Amtliches Dokument, das zeigt, ob in den letzten fünf Jahren Betreibungen gegen Sie eingeleitet wurden.',
        long: 'Mit einer Betreibung fordert eine Person oder Firma auf amtlichem Weg Geld ein, das Sie ihr schulden. Der Auszug wird oft verlangt, wenn Sie eine Wohnung mieten, einen Kredit oder ein Leasing aufnehmen oder sich einbürgern lassen möchten. Sie bestellen ihn beim Betreibungsamt mit einer Kopie Ihres Ausweises. Ein Eintrag wird fünf Jahre nach Abschluss des Verfahrens gelöscht; vorher kann der Gläubiger ihn zurückziehen, und das Amt berichtigt Fehler.'
    },
    iban: {
        name: 'IBAN',
        aliases: ['Kontonummer', 'Bankverbindung', 'QR-IBAN', 'International Bank Account Number', 'IID'],
        short: 'Internationale Nummer eines Bankkontos, die Sie für Zahlungseingänge angeben und für Überweisungen eintragen.',
        long: 'In der Schweiz hat sie 21 Stellen: CH, zwei Prüfziffern, fünf Ziffern für die Bank und zwölf Zeichen für das Konto. Sie gilt für Überweisungen im Inland und ins Ausland. Die Prüfziffern helfen, Tippfehler zu erkennen, beweisen aber nicht, dass das Konto existiert. Die gleich lange QR-IBAN ist eine Variante, die nur für QR-Rechnungen mit Referenz verwendet wird.'
    },
    qrBill: {
        name: 'QR-Rechnung',
        aliases: ['QR-Code', 'Swiss QR Code', 'Einzahlungsschein', 'Zahlteil', 'Empfangsschein', 'ESR'],
        short: 'Schweizer Rechnung mit einem QR-Code, der alle für die Zahlung nötigen Angaben enthält.',
        long: 'Sie besteht aus einem Empfangsschein und einem Zahlteil. Zum Bezahlen scannen Sie den Code mit der App Ihrer Bank oder im E-Banking; Sie können auch am Postschalter zahlen oder der Bank einen Zahlungsauftrag per Post schicken. Die QR-Rechnung wurde am 30. Juni 2020 eingeführt und hat die roten und orangen Einzahlungsscheine ersetzt, die am 30. September 2022 vom Markt genommen wurden.'
    },
    camt053: {
        name: 'camt.053-Auszug',
        aliases: ['camt.053', 'camt053', 'camt-Datei', 'elektronischer Kontoauszug', 'XML-Auszug', 'ISO 20022', 'Bankimport'],
        short: 'Elektronischer Kontoauszug Ihrer Bank in einem Format, das Anwendungen lesen können.',
        long: 'Der Name stammt aus der internationalen Norm ISO 20022, die die Form von Bankmeldungen festlegt. Der camt.053 enthält die Buchungen eines Kontos; der camt.052 zeigt die Bewegungen während des Tages, und der camt.054 meldet Belastungen und Gutschriften, doch bieten nicht alle Banken die beiden letzten an. Beispiel: Sie laden ihn im E-Banking herunter und importieren ihn in eine Budget-Anwendung.'
    }
};

export default texts;
