import type { AppLocale } from '@/plugins/i18n';

/**
 * Textes propres aux composants maison (boutons de fermeture, calendrier, listes vides…), repris de `vuetify/locale`
 * (Vuetify 3.12.8, licence MIT). Hors de `i18n` : un composant les donne dans la langue de son `AppLocaleProvider`, sur
 * les pages publiques comme dans l'application. Clé : `$ui.close`, `$ui.datePicker.ariaLabel.nextMonth`… ; `{0}` : valeur
 * insérée. Un test vérifie que chaque clé appelée existe dans les 4 langues, et que chacune sert.
 */
export interface UiMessages {
    [key: string]: string | UiMessages;
}

export const UI_MESSAGES: Record<AppLocale, UiMessages> = {
    fr: {
        badge: 'Badge',
        open: 'Ouvrir',
        close: 'Fermer',
        noDataText: 'Aucune donnée disponible',
        input: {
            clear: 'Vider {0}',
            prependAction: '{0} action avant',
            appendAction: '{0} action après'
        },
        datePicker: {
            title: 'Sélectionner une date',
            header: 'Entrer une date',
            ariaLabel: {
                previousMonth: 'Mois précédent',
                nextMonth: 'Mois suivant',
                selectYear: 'Sélectionner une année',
                previousYear: 'Année précédente',
                nextYear: 'Année suivante',
                selectMonth: 'Sélectionner un mois',
                selectDate: '{0}',
                currentDate: "Aujourd'hui, {0}"
            }
        }
    },
    en: {
        badge: 'Badge',
        open: 'Open',
        close: 'Close',
        noDataText: 'No data available',
        input: {
            clear: 'Clear {0}',
            prependAction: '{0} prepended action',
            appendAction: '{0} appended action'
        },
        datePicker: {
            title: 'Select date',
            header: 'Enter date',
            ariaLabel: {
                previousMonth: 'Previous month',
                nextMonth: 'Next month',
                selectYear: 'Select year',
                previousYear: 'Previous year',
                nextYear: 'Next year',
                selectMonth: 'Select month',
                selectDate: '{0}',
                currentDate: 'Today, {0}'
            }
        }
    },
    'de-CH': {
        badge: 'Abzeichen',
        open: 'Öffnen',
        close: 'Schließen',
        noDataText: 'Keine Daten vorhanden',
        input: {
            clear: '{0} leeren',
            prependAction: '{0} vorangestellte Aktion',
            appendAction: '{0} angehängte Aktion'
        },
        datePicker: {
            title: 'Datum auswählen',
            header: 'Datum eingeben',
            ariaLabel: {
                previousMonth: 'Vorheriger Monat',
                nextMonth: 'Nächster Monat',
                selectYear: 'Jahr auswählen',
                previousYear: 'Vorheriges Jahr',
                nextYear: 'Nächstes Jahr',
                selectMonth: 'Monat auswählen',
                selectDate: '{0}',
                currentDate: 'Heute, {0}'
            }
        }
    },
    'it-CH': {
        badge: 'Distintivo',
        open: 'Apri',
        close: 'Chiudi',
        noDataText: 'Nessun elemento disponibile',
        input: {
            clear: 'Cancella {0}',
            prependAction: 'Azione precedente {0}',
            appendAction: 'Azione successiva {0}'
        },
        datePicker: {
            title: 'Seleziona data',
            header: 'Inserisci data',
            ariaLabel: {
                previousMonth: 'Mese precedente',
                nextMonth: 'Mese successivo',
                selectYear: 'Seleziona anno',
                previousYear: 'Anno precedente',
                nextYear: 'Anno successivo',
                selectMonth: 'Seleziona mese',
                selectDate: '{0}',
                currentDate: 'Oggi, {0}'
            }
        }
    }
};

const PREFIX = '$ui.';

function lookup(locale: string, path: string): string | undefined {
    const found = path
        .split('.')
        .reduce<
            string | UiMessages | undefined
        >((node, part) => (typeof node === 'object' ? node[part] : undefined), UI_MESSAGES[locale as AppLocale]);
    return typeof found === 'string' ? found : undefined;
}

/**
 * Texte d'une clé `$ui.*` dans une langue, sinon en anglais, sinon la clé ; un autre texte est rendu tel quel. Les `{0}`,
 * `{1}`… reçoivent `params`.
 */
export function uiText(locale: string, key: string, params: unknown[] = []): string {
    let text = key;
    if (key.startsWith(PREFIX)) {
        const path = key.slice(PREFIX.length);
        text = lookup(locale, path) ?? lookup('en', path) ?? key;
    }
    return text.replace(/\{(\d+)\}/g, (_, index) => String(params[Number(index)]));
}
