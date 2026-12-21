import type { AppLocale } from '@/plugins/i18n';

/**
 * Textes de Vuetify affichés par l'application (sortie de Vuetify, phase 1.6) : repris tels quels de `vuetify/locale`
 * (Vuetify 3.12.8 ; `de` et `it` pour `de-CH` et `it-CH`), pour les seules clés que les composants utilisés et le code
 * appellent (`$vuetify.close`, `$vuetify.datePicker.ariaLabel.nextMonth`…). `{0}` : valeur insérée (même syntaxe que
 * vue-i18n). Donnés à Vuetify (`plugins/vuetify.ts`) à la place de ses fichiers complets ; les composants maison les
 * reprendront. Un test vérifie que chaque texte est celui de Vuetify et qu'aucune clé appelée ne manque.
 */
export interface VuetifyMessages {
    [key: string]: string | VuetifyMessages;
}

export const VUETIFY_MESSAGES: Record<AppLocale, VuetifyMessages> = {
    fr: {
        badge: 'Badge',
        open: 'Ouvrir',
        close: 'Fermer',
        noDataText: 'Aucune donnée disponible',
        carousel: {
            prev: 'Visuel précédent',
            next: 'Visuel suivant'
        },
        input: {
            clear: 'Vider {0}',
            prependAction: '{0} action avant',
            appendAction: '{0} action après'
        },
        datePicker: {
            title: 'Sélectionner une date',
            header: 'Entrer une date',
            input: {
                placeholder: 'Entrer une date'
            },
            itemsSelected: '{0} sélectionné(s)',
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
        carousel: {
            prev: 'Previous visual',
            next: 'Next visual'
        },
        input: {
            clear: 'Clear {0}',
            prependAction: '{0} prepended action',
            appendAction: '{0} appended action'
        },
        datePicker: {
            title: 'Select date',
            header: 'Enter date',
            input: {
                placeholder: 'Enter date'
            },
            itemsSelected: '{0} selected',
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
        carousel: {
            prev: 'Vorheriges Bild',
            next: 'Nächstes Bild'
        },
        input: {
            clear: '{0} leeren',
            prependAction: '{0} vorangestellte Aktion',
            appendAction: '{0} angehängte Aktion'
        },
        datePicker: {
            title: 'Datum auswählen',
            header: 'Datum eingeben',
            input: {
                placeholder: 'Datum eingeben'
            },
            itemsSelected: '{0} ausgewählt',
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
        carousel: {
            prev: 'Vista precedente',
            next: 'Prossima vista'
        },
        input: {
            clear: 'Cancella {0}',
            prependAction: 'Azione precedente {0}',
            appendAction: 'Azione successiva {0}'
        },
        datePicker: {
            title: 'Seleziona data',
            header: 'Inserisci data',
            input: {
                placeholder: 'Inserisci data'
            },
            itemsSelected: '{0} selezionato/i',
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
