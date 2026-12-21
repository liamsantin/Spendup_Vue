<script setup lang="ts">
/**
 * Banc visuel — choix et dates : v-checkbox et AppCheckbox, AppSwitch (v-switch), AppRadioButton (v-radio-group,
 * v-radio), AppDatePicker (champ + v-date-picker dans un menu), v-date-picker affiché à plat, AppColorPicker.
 *
 * Mêmes props que dans l'application (relevées dans `src`), dans leurs contextes réels, reproduits par une enveloppe
 * de classes globales (les règles qui retouchent ces composants en dépendent) :
 * - aucun contexte : rendu Vuetify seul et styles des enveloppes App* ;
 * - `.app-modal-base.su-modal` : modales (libellés 13 px, radio coché en bleu, champ compact du sélecteur de date) ;
 * - `.su-page` + `.su-switch-row` : lignes d'interrupteur des pages de réglages (libellé `for=`, explication) ;
 * - `.front-wraper.auth-shell` : authentification (case des conditions, `auth-terms`) ; `.front-wraper` : formulaire
 *   de contact du site public. Ces pages sont toujours en BLUE_THEME : leurs captures sombres ne sont pas des états réels.
 *
 * `date-picker--*` : le calendrier tel qu'AppDatePicker le configure (mêmes props, contrôles mois / année nommés repris
 * de son modèle), affiché à plat pour photographier chaque vue (jours, mois, années, bornes, premier jour de semaine)
 * dans les 12 thèmes et en allemand. Dans l'application, il n'apparaît que dans le menu d'AppDatePicker (capturé ouvert
 * par les tests). Le premier jour de semaine vient des réglages de l'utilisateur (lundi par défaut).
 *
 * `*--vraie-modale` : AppDatePicker et AppColorPicker dans une vraie modale (AppModalBase, donc v-dialog), ouverte par
 * un bouton, mêmes props que VehicleMaintenanceFormModal (dates d'entretien) et CategoryFormModal (couleur) ; lignes
 * de formulaire AssetFormRow. Le calendrier et la palette s'ouvrent alors par-dessus la modale (deux surcouches).
 *
 * Horloge du banc figée au 15.12.2026 : « aujourd'hui » est le 15 décembre 2026.
 * Les cas interactifs affichent leur journal sous la scène (`value`) : modèle et événements émis, lus par
 * `visual/behavior/choix-dates.spec.ts`.
 */
defineOptions({ name: 'ChoixDatesBench' });

import { computed, reactive } from 'vue';
import { useI18n } from 'vue-i18n';
import { useVuetifyText } from '@/components/shared/locale-provider/useVuetifyText';
import AuthLegalLink from '@/components/auth/AuthLegalLink.vue';
import AppCheckbox from '@/components/shared/checkbox/AppCheckbox.vue';
import AppColorPicker from '@/components/shared/color-picker/AppColorPicker.vue';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppRadioButton from '@/components/shared/radio/AppRadioButton.vue';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import { ACCOUNT_COLOR_PRESETS } from '@/features/accounts/types';
import AssetFormRow from '@/features/assets/components/forms/AssetFormRow.vue';
import { CATEGORY_COLOR_PRESETS } from '@/features/categories/types';
import BenchCase from '../BenchCase.vue';
import AppButton from '@/components/shared/button/AppButton.vue';
import AppCalendar from '@/components/shared/date-picker/AppCalendar.vue';
import AppCheckboxField from '@/components/shared/checkbox/AppCheckboxField.vue';
import AppSpacer from '@/components/shared/spacer/AppSpacer.vue';

/** Événement émis : nom, puis valeur s'il en porte une. */
type Emis = [string] | [string, unknown];

function noter(cible: { emis: Emis[] }, nom: string, ...valeur: unknown[]): void {
    cible.emis.push(valeur.length ? [nom, valeur[0]] : [nom]);
}

/** Journal d'un cas à v-model : modèle courant et événements émis. */
function journal<T>(modele: T) {
    return reactive({ modele, emis: [] as Emis[] });
}

/** Met à jour le modèle d'un journal et note l'événement `update:modelValue`. */
function maj<T>(cible: { modele: T; emis: Emis[] }, valeur: T): void {
    cible.modele = valeur;
    noter(cible, 'update:modelValue', valeur);
}

// ── v-checkbox ───────────────────────────────────────────────────────────────
const noteTiers = journal<boolean | null>(false);
const budgetsEchange = journal<string[]>(['courses', 'transports']);
const BUDGETS_ECHANGE = [
    { value: 'courses', title: 'Courses' },
    { value: 'loisirs', title: 'Loisirs et sorties' },
    { value: 'transports', title: 'Transports publics' }
];
function basculerBudget(valeur: string, coche: boolean): void {
    const suivant = budgetsEchange.modele.filter((v) => v !== valeur);
    if (coche) suivant.push(valeur);
    budgetsEchange.modele = suivant;
    noter(budgetsEchange, 'toggle', [valeur, coche]);
}
const conditions = journal<boolean | null>(false);
const reglesConditions = [(v: boolean) => v || 'Vous devez accepter les conditions générales d’utilisation pour créer un compte.'];
const consentement = journal<boolean | null>(false);

// ── AppCheckbox ──────────────────────────────────────────────────────────────
const codesNotes = journal<boolean | null>(false);
const ligneTransaction = journal<boolean | null>(false);
/** « Tout cocher » des suggestions de contrats : coché si tout est choisi, indéterminé si une partie l'est. */
const SUGGESTIONS = [
    { id: 'swisscom', nom: 'Swisscom inOne mobile' },
    { id: 'helsana', nom: 'Helsana assurance maladie' },
    { id: 'netflix', nom: 'Netflix Standard' }
];
const suggestions = reactive({ choisies: ['helsana'] as string[], emis: [] as Emis[] });
const toutesChoisies = computed(() => suggestions.choisies.length === SUGGESTIONS.length);
const certainesChoisies = computed(() => suggestions.choisies.length > 0 && !toutesChoisies.value);
function toutCocher(valeur: boolean | null): void {
    noter(suggestions, 'toggleAll', valeur);
    suggestions.choisies = valeur ? SUGGESTIONS.map((s) => s.id) : [];
}
function basculerSuggestion(id: string, valeur: boolean | null): void {
    noter(suggestions, 'toggle', [id, valeur]);
    suggestions.choisies = valeur ? [...suggestions.choisies, id] : suggestions.choisies.filter((v) => v !== id);
}
const etatSuggestions = computed(() => ({
    choisies: suggestions.choisies,
    toutes: toutesChoisies.value,
    indetermine: certainesChoisies.value,
    emis: suggestions.emis
}));
const sectionsHeritage = journal<string[]>(['essentials', 'accounts']);
const SECTIONS_HERITAGE = [
    { value: 'essentials', title: 'L’essentiel' },
    { value: 'originals', title: 'Documents originaux' },
    { value: 'accounts', title: 'Comptes et placements' }
];
function basculerSection(valeur: string, coche: boolean | null): void {
    noter(sectionsHeritage, 'toggle', [valeur, coche]);
    sectionsHeritage.modele = coche ? [...sectionsHeritage.modele, valeur] : sectionsHeritage.modele.filter((v) => v !== valeur);
}

// ── AppSwitch ────────────────────────────────────────────────────────────────
const centimes = journal<boolean>(true);
const proposerModele = journal<boolean>(true);
const aliasActif = journal<boolean>(true);
const budgetActif = journal<boolean>(true);

// ── AppRadioButton ───────────────────────────────────────────────────────────
const PORTEE = [
    { title: 'Cet événement', value: 'occurrence', disabled: true },
    { title: 'Cet événement et les suivants', value: 'following' },
    { title: 'Tous les événements', value: 'series' }
];
const SOURCE = [
    { title: 'Partir de 0', value: 'zero' },
    { title: 'Saisir un montant', value: 'manual' },
    { title: 'Reprendre le solde de mes comptes', value: 'accounts' }
];
const SENS = [
    { title: 'Sortie', value: false },
    { title: 'Entrée', value: true }
];
const portee = journal<string | number | boolean | null>('following');
const source = journal<string | number | boolean | null>('zero');
const sens = journal<string | number | boolean | null>(false);

// ── AppDatePicker ────────────────────────────────────────────────────────────
const AUJOURDHUI = '2026-12-15';
const acquisition = journal<string | null>(null);
const operation = journal<string | null>(null);
const releve = journal<string | null>(AUJOURDHUI);
const finContrat = journal<string | null>('2027-03-31');
const depart = journal<string | null>('2027-01-01');
const acquisitionModale = journal<string | null>('2025-09-01');

// ── v-date-picker à plat (calendrier d'AppDatePicker) ───────────────────────
/** Libellés du calendrier, dans la langue de Vuetify (comme AppDatePicker). */
const vuetifyT = useVuetifyText();
function controlLabel(key: 'selectMonth' | 'selectYear', visibleText: string): string {
    return `${vuetifyT(`$vuetify.datePicker.ariaLabel.${key}`)}, ${visibleText}`;
}
/** Jour calendaire `YYYY-MM-DD` → date locale, comme AppDatePicker. */
function jour(valeur: string): Date {
    const [y, m, d] = valeur.split('-').map(Number);
    return new Date(y, m - 1, d);
}
/**
 * Cas à plat : vues et bornes réellement utilisées (max = aujourd'hui, min = date de début, premier jour des réglages).
 * Vues des années en tête de section : Vuetify centre l'année courante quand la liste entre à l'écran
 * (IntersectionObserver) ; dans le premier écran, elles le sont dès l'ouverture, pour chaque capture de la section.
 */
const CALENDRIERS: Array<{ id: string; props: Record<string, unknown> }> = [
    { id: 'date-picker--annees', props: { viewMode: 'year' } },
    { id: 'date-picker--annees-max', props: { viewMode: 'year', max: AUJOURDHUI } },
    { id: 'date-picker--jours', props: {} },
    { id: 'date-picker--selection', props: { modelValue: jour('2026-12-03') } },
    { id: 'date-picker--jours-adjacents', props: { showAdjacentMonths: true } },
    { id: 'date-picker--dimanche', props: { firstDayOfWeek: 0 } },
    { id: 'date-picker--max', props: { max: AUJOURDHUI, modelValue: jour('2026-12-01') } },
    { id: 'date-picker--min', props: { min: '2026-12-10' } },
    { id: 'date-picker--mois', props: { viewMode: 'months', modelValue: jour('2026-12-03') } },
    { id: 'date-picker--mois-bornes', props: { viewMode: 'months', min: '2026-04-01' } }
];
const choixCalendrier = journal<string | null>(null);
function choisirJour(valeur: unknown): void {
    const date = valeur instanceof Date ? valeur : null;
    const ymd = date
        ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
        : null;
    maj(choixCalendrier, ymd);
}

// ── AppColorPicker ───────────────────────────────────────────────────────────
const couleurVide = journal<string | null>(null);
const couleurRemplie = journal<string | null>('#0EA5E9');
const couleurModale = journal<string | null>('#10B981');

// ── Vraies modales (AppModalBase, v-dialog) ──────────────────────────────────
const { t } = useI18n();
/**
 * Modale ouverte par un bouton : état, valeurs des champs, puis événements dans l'ordre (`modale:…` pour la modale,
 * `<champ>:update:modelValue` pour un champ).
 */
const entretien = reactive({
    ouverte: false,
    date: '2026-11-20' as string | null,
    prochaine: null as string | null,
    emis: [] as Emis[]
});
const categorie = reactive({ ouverte: false, couleur: '#10B981' as string | null, emis: [] as Emis[] });
function ouvrirModale(cible: { ouverte: boolean; emis: Emis[] }): void {
    cible.ouverte = true;
    noter(cible, 'declencheur');
}
function basculerModale(cible: { ouverte: boolean; emis: Emis[] }, valeur: boolean): void {
    cible.ouverte = valeur;
    noter(cible, 'modale:update:modelValue', valeur);
}
function majEntretien(champ: 'date' | 'prochaine', valeur: string | null): void {
    entretien[champ] = valeur;
    noter(entretien, `${champ}:update:modelValue`, valeur);
}
function majCategorie(valeur: string | null): void {
    categorie.couleur = valeur;
    noter(categorie, 'couleur:update:modelValue', valeur);
}
</script>

<template>
    <!-- ── v-date-picker à plat (calendrier d'AppDatePicker) ─────────────────────── -->
    <BenchCase v-for="cas in CALENDRIERS" :id="cas.id" :key="cas.id" :width="360">
        <div role="dialog" aria-label="Sélectionner une date">
            <AppCalendar color="primary" :show-adjacent-months="false" :first-day-of-week="1" v-bind="cas.props">
                <template
                    #controls="{ disabled: off, monthText, yearText, prevMonth, nextMonth, prevYear, nextYear, openMonths, openYears }"
                >
                    <div class="v-date-picker-controls__month">
                        <AppButton
                            icon="$prev"
                            :disabled="off.includes('prev-month')"
                            :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.previousMonth')"
                            @click="prevMonth"
                        />
                        <AppButton
                            class="v-date-picker-controls__only-month-btn"
                            density="default"
                            rounded
                            append-icon="$subgroup"
                            :text="monthText"
                            :disabled="off.includes('text')"
                            :aria-label="controlLabel('selectMonth', monthText)"
                            @click="openMonths"
                        />
                        <AppButton
                            icon="$next"
                            :disabled="off.includes('next-month')"
                            :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.nextMonth')"
                            @click="nextMonth"
                        />
                    </div>
                    <AppSpacer />
                    <div class="v-date-picker-controls__year">
                        <AppButton
                            icon="$prev"
                            :disabled="off.includes('prev-year')"
                            :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.previousYear')"
                            @click="prevYear"
                        />
                        <AppButton
                            class="v-date-picker-controls__only-year-btn"
                            density="default"
                            rounded
                            append-icon="$subgroup"
                            :text="yearText"
                            :disabled="off.includes('mode')"
                            :aria-label="controlLabel('selectYear', yearText)"
                            @click="openYears"
                        />
                        <AppButton
                            icon="$next"
                            :disabled="off.includes('next-year')"
                            :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.nextYear')"
                            @click="nextYear"
                        />
                    </div>
                </template>
            </AppCalendar>
        </div>
    </BenchCase>
    <!-- même calendrier, interactif (navigation et choix au clavier, valeur émise) -->
    <BenchCase id="date-picker--interactif" :width="360" :value="choixCalendrier">
        <div role="dialog" aria-label="Date du relevé">
            <AppCalendar
                :model-value="choixCalendrier.modele ? jour(choixCalendrier.modele) : null"
                color="primary"
                :max="AUJOURDHUI"
                :show-adjacent-months="false"
                :first-day-of-week="1"
                @update:model-value="choisirJour"
            >
                <template
                    #controls="{ disabled: off, monthText, yearText, prevMonth, nextMonth, prevYear, nextYear, openMonths, openYears }"
                >
                    <div class="v-date-picker-controls__month">
                        <AppButton
                            icon="$prev"
                            :disabled="off.includes('prev-month')"
                            :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.previousMonth')"
                            @click="prevMonth"
                        />
                        <AppButton
                            class="v-date-picker-controls__only-month-btn"
                            density="default"
                            rounded
                            append-icon="$subgroup"
                            :text="monthText"
                            :disabled="off.includes('text')"
                            :aria-label="controlLabel('selectMonth', monthText)"
                            @click="openMonths"
                        />
                        <AppButton
                            icon="$next"
                            :disabled="off.includes('next-month')"
                            :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.nextMonth')"
                            @click="nextMonth"
                        />
                    </div>
                    <AppSpacer />
                    <div class="v-date-picker-controls__year">
                        <AppButton
                            icon="$prev"
                            :disabled="off.includes('prev-year')"
                            :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.previousYear')"
                            @click="prevYear"
                        />
                        <AppButton
                            class="v-date-picker-controls__only-year-btn"
                            density="default"
                            rounded
                            append-icon="$subgroup"
                            :text="yearText"
                            :disabled="off.includes('mode')"
                            :aria-label="controlLabel('selectYear', yearText)"
                            @click="openYears"
                        />
                        <AppButton
                            icon="$next"
                            :disabled="off.includes('next-year')"
                            :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.nextYear')"
                            @click="nextYear"
                        />
                    </div>
                </template>
            </AppCalendar>
        </div>
    </BenchCase>

    <!-- ── v-checkbox (Vuetify seul : échanges, récurrences, tiers) ───────────────── -->
    <BenchCase id="checkbox--compact" :value="noteTiers">
        <AppCheckboxField
            :model-value="noteTiers.modele"
            color="primary"
            hide-details
            density="compact"
            label="Inclure la note du tiers"
            @update:model-value="maj(noteTiers, $event)"
        />
    </BenchCase>
    <BenchCase id="checkbox--compact-coche">
        <AppCheckboxField
            :model-value="true"
            color="primary"
            hide-details
            density="compact"
            label="Cet organisme reçoit des dons déductibles"
        />
    </BenchCase>
    <BenchCase id="checkbox--libelle-long" :width="280">
        <AppCheckboxField
            :model-value="false"
            color="primary"
            hide-details
            density="compact"
            label="Créer « Vacances d’été en famille au Tessin et au bord du lac Majeur »"
        />
    </BenchCase>
    <BenchCase id="checkbox--modale-liste" :value="budgetsEchange">
        <div class="app-modal-base su-modal">
            <AppCheckboxField
                v-for="item in BUDGETS_ECHANGE"
                :key="item.value"
                :model-value="budgetsEchange.modele.includes(item.value)"
                color="primary"
                hide-details
                density="compact"
                :label="item.title"
                @update:model-value="basculerBudget(item.value, !!$event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="checkbox--auth-conditions" :width="400" :value="conditions">
        <div class="front-wraper auth-shell" style="min-height: 0">
            <AppCheckboxField
                :model-value="conditions.modele"
                :rules="reglesConditions"
                color="primary"
                density="compact"
                hide-details="auto"
                class="auth-terms"
                @update:model-value="maj(conditions, $event)"
            >
                <template #label>
                    <span class="auth-terms__label"
                        >J’accepte les
                        <AuthLegalLink to="/conditions-utilisation">conditions générales d’utilisation</AuthLegalLink>
                        et la
                        <AuthLegalLink to="/protection-des-donnees">page Protection des données</AuthLegalLink>.</span
                    >
                </template>
            </AppCheckboxField>
        </div>
    </BenchCase>
    <BenchCase id="checkbox--public-consentement" :width="400" :value="consentement">
        <div class="front-wraper" style="min-height: 0">
            <AppCheckboxField
                :model-value="consentement.modele"
                color="primary"
                density="comfortable"
                @update:model-value="maj(consentement, $event)"
            >
                <template #label>
                    <span class="contact-consent"
                        >J’accepte que ces informations soient utilisées uniquement pour répondre à ma demande (voir la
                        <RouterLink to="/protection-des-donnees" @click.stop>page Protection des données</RouterLink>).</span
                    >
                </template>
            </AppCheckboxField>
        </div>
    </BenchCase>
    <BenchCase id="checkbox--public-consentement-erreur" :width="400">
        <div class="front-wraper" style="min-height: 0">
            <AppCheckboxField
                :model-value="false"
                color="primary"
                density="comfortable"
                error-messages="Votre accord est nécessaire pour que nous puissions vous répondre."
            >
                <template #label>
                    <span class="contact-consent"
                        >J’accepte que ces informations soient utilisées uniquement pour répondre à ma demande (voir la
                        <RouterLink to="/protection-des-donnees" @click.stop>page Protection des données</RouterLink>).</span
                    >
                </template>
            </AppCheckboxField>
        </div>
    </BenchCase>

    <!-- ── AppCheckbox ───────────────────────────────────────────────────────────── -->
    <BenchCase id="app-checkbox--non-coche" :value="codesNotes">
        <AppCheckbox
            :model-value="codesNotes.modele"
            label="J’ai enregistré mes codes de récupération"
            @update:model-value="maj(codesNotes, $event)"
        />
    </BenchCase>
    <BenchCase id="app-checkbox--coche">
        <AppCheckbox :model-value="true" density="compact" label="Règle active" />
    </BenchCase>
    <BenchCase id="app-checkbox--indetermine" :value="etatSuggestions">
        <AppCheckbox
            :model-value="toutesChoisies"
            :indeterminate="certainesChoisies"
            label="Tout cocher"
            @update:model-value="toutCocher"
        />
        <div v-for="s in SUGGESTIONS" :key="s.id" class="bench-ligne">
            <AppCheckbox
                :model-value="suggestions.choisies.includes(s.id)"
                :aria-label="s.nom"
                @update:model-value="basculerSuggestion(s.id, $event)"
            />
            <span>{{ s.nom }}</span>
        </div>
    </BenchCase>
    <BenchCase id="app-checkbox--desactive">
        <AppCheckbox :model-value="false" label="IBAN" disabled />
    </BenchCase>
    <BenchCase id="app-checkbox--desactive-coche">
        <AppCheckbox :model-value="true" label="Soldes" disabled />
    </BenchCase>
    <BenchCase id="app-checkbox--sans-libelle" :width="120" :value="ligneTransaction">
        <AppCheckbox
            :model-value="ligneTransaction.modele"
            density="compact"
            aria-label="Sélectionner Migros Genève Cornavin"
            @update:model-value="maj(ligneTransaction, $event)"
        />
    </BenchCase>
    <BenchCase id="app-checkbox--sans-libelle-coche" :width="120">
        <AppCheckbox :model-value="true" density="compact" aria-label="Sélectionner Loyer décembre" />
    </BenchCase>
    <BenchCase id="app-checkbox--libelle-long" :width="280">
        <AppCheckbox :model-value="false" label="Appliquer aussi aux lignes au même libellé que « TWINT *COOP PRONTO LAUSANNE GARE »" />
    </BenchCase>
    <BenchCase id="app-checkbox--slot-libelle">
        <AppCheckbox :model-value="true" density="compact">
            <template #label>
                <span>
                    <span>Compte courant UBS</span>
                    <span>12’480.35 CHF</span>
                </span>
            </template>
        </AppCheckbox>
    </BenchCase>
    <!-- message d'erreur : prop transmise à v-checkbox, aucun usage dans l'application à ce jour -->
    <BenchCase id="app-checkbox--erreur">
        <AppCheckbox
            :model-value="false"
            label="J’ai enregistré mes codes de récupération"
            hide-details="auto"
            error-messages="Confirmez avoir enregistré vos codes."
        />
    </BenchCase>
    <BenchCase id="app-checkbox--modale-liste" :value="sectionsHeritage">
        <div class="app-modal-base su-modal">
            <AppCheckbox
                v-for="section in SECTIONS_HERITAGE"
                :key="section.value"
                density="compact"
                :model-value="sectionsHeritage.modele.includes(section.value)"
                :label="section.title"
                @update:model-value="basculerSection(section.value, $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-checkbox--auth-perte" :width="400">
        <div class="front-wraper auth-shell" style="min-height: 0">
            <AppCheckbox :model-value="false" class="reset-vault__accept">
                <template #label>
                    <span class="reset-vault__accept-label">Je comprends que les champs du Coffre seront perdus.</span>
                </template>
            </AppCheckbox>
        </div>
    </BenchCase>

    <!-- ── AppSwitch (v-switch inset) ────────────────────────────────────────────── -->
    <BenchCase id="app-switch--ligne-reglage" :width="480" :value="centimes">
        <div class="su-page">
            <div class="su-switch-row">
                <div class="su-switch-row__text">
                    <label class="su-switch-row__label" for="banc-pref-centimes">Afficher les centimes</label>
                    <p class="su-field__hint">
                        Sinon, les montants affichés sont arrondis à l’unité (la saisie et les exports gardent les centimes).
                    </p>
                </div>
                <AppSwitch id="banc-pref-centimes" :model-value="centimes.modele" @update:model-value="maj(centimes, $event)" />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="app-switch--ligne-reglage-inactif" :width="480">
        <div class="su-page">
            <div class="su-switch-row">
                <div class="su-switch-row__text">
                    <label class="su-switch-row__label" for="banc-pref-filtres">Garder les filtres des listes</label>
                    <p class="su-field__hint">Filtres, tri et éléments inactifs retrouvés en revenant sur la liste, pendant la session.</p>
                </div>
                <AppSwitch id="banc-pref-filtres" :model-value="false" />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="app-switch--desactive" :width="480">
        <div class="su-page">
            <div class="su-switch-row">
                <div class="su-switch-row__text">
                    <label class="su-switch-row__label" for="banc-pref-2fa">Exiger la 2FA pour les actions sensibles</label>
                </div>
                <AppSwitch id="banc-pref-2fa" :model-value="false" disabled />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="app-switch--desactive-actif" :width="480">
        <div class="su-page">
            <div class="su-switch-row">
                <div class="su-switch-row__text">
                    <label class="su-switch-row__label" for="banc-module-accueil">Tableau de bord</label>
                </div>
                <AppSwitch id="banc-module-accueil" :model-value="true" disabled />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="app-switch--libelle" :value="proposerModele">
        <div class="app-modal-base su-modal">
            <AppSwitch
                :model-value="proposerModele.modele"
                label="Proposer ce modèle à l’import"
                @update:model-value="maj(proposerModele, $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-switch--libelle-inactif" :width="260">
        <div class="pa-3">
            <AppSwitch :model-value="false" label="Afficher les inactifs" />
        </div>
    </BenchCase>
    <BenchCase id="app-switch--sans-libelle" :width="120" :value="aliasActif">
        <AppSwitch :model-value="aliasActif.modele" aria-label="Actif" title="Actif" @update:model-value="maj(aliasActif, $event)" />
    </BenchCase>
    <BenchCase id="app-switch--sans-libelle-inactif" :width="120">
        <AppSwitch :model-value="false" aria-label="Actif" title="Inactif" />
    </BenchCase>
    <BenchCase id="app-switch--modale" :width="420" :value="budgetActif">
        <div class="app-modal-base su-modal">
            <div class="bench-ligne">
                <label for="banc-budget-actif">Actif</label>
                <AppSwitch id="banc-budget-actif" :model-value="budgetActif.modele" @update:model-value="maj(budgetActif, $event)" />
            </div>
        </div>
    </BenchCase>

    <!-- ── AppRadioButton (v-radio-group + v-radio) ─────────────────────────────── -->
    <BenchCase id="app-radio--option-desactivee" :value="portee">
        <div class="app-modal-base su-modal">
            <AppRadioButton :model-value="portee.modele" :items="PORTEE" class="cal-scope" @update:model-value="maj(portee, $event)" />
        </div>
    </BenchCase>
    <BenchCase id="app-radio--modale" :value="source">
        <div class="app-modal-base su-modal">
            <AppRadioButton
                :model-value="source.modele"
                :items="SOURCE"
                aria-label="Solde de départ"
                @update:model-value="maj(source, $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-radio--inline" :value="sens">
        <div class="app-modal-base su-modal">
            <AppRadioButton
                :model-value="sens.modele"
                :items="SENS"
                inline
                aria-label="Entrée ou sortie"
                @update:model-value="maj(sens, $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-radio--hors-modale">
        <AppRadioButton model-value="manual" :items="SOURCE" aria-label="Solde de départ" />
    </BenchCase>
    <BenchCase id="app-radio--sans-selection">
        <div class="app-modal-base su-modal">
            <AppRadioButton :model-value="null" :items="SOURCE" aria-label="Solde de départ" />
        </div>
    </BenchCase>
    <BenchCase id="app-radio--desactive">
        <div class="app-modal-base su-modal">
            <AppRadioButton model-value="zero" :items="SOURCE" aria-label="Solde de départ" disabled />
        </div>
    </BenchCase>

    <!-- ── AppColorPicker (comptes, catégories, tags : libellé masqué, préréglages) ─── -->
    <BenchCase id="app-color-picker--vide" :width="320" :value="couleurVide">
        <AppColorPicker
            :model-value="couleurVide.modele"
            :colors="CATEGORY_COLOR_PRESETS"
            label="Couleur"
            clear-label="Sans couleur"
            hide-label
            @update:model-value="maj(couleurVide, $event)"
        />
    </BenchCase>
    <BenchCase id="app-color-picker--rempli" :width="320" :value="couleurRemplie">
        <AppColorPicker
            :model-value="couleurRemplie.modele"
            :colors="ACCOUNT_COLOR_PRESETS"
            label="Couleur"
            clear-label="Sans couleur"
            hide-label
            @update:model-value="maj(couleurRemplie, $event)"
        />
    </BenchCase>
    <BenchCase id="app-color-picker--libelle" :width="320">
        <AppColorPicker model-value="#8B5CF6" :colors="ACCOUNT_COLOR_PRESETS" label="Couleur du compte" />
    </BenchCase>
    <BenchCase id="app-color-picker--alpha" :width="320">
        <AppColorPicker model-value="#EF444480" :colors="CATEGORY_COLOR_PRESETS" label="Couleur" clear-label="Sans couleur" hide-label />
    </BenchCase>
    <BenchCase id="app-color-picker--desactive" :width="320">
        <AppColorPicker
            model-value="#F59E0B"
            :colors="CATEGORY_COLOR_PRESETS"
            label="Couleur"
            clear-label="Sans couleur"
            hide-label
            disabled
        />
    </BenchCase>
    <BenchCase id="app-color-picker--modale" :width="320" :value="couleurModale">
        <div class="app-modal-base su-modal">
            <AppColorPicker
                :model-value="couleurModale.modele"
                :colors="CATEGORY_COLOR_PRESETS"
                label="Couleur"
                clear-label="Sans couleur"
                hide-label
                @update:model-value="maj(couleurModale, $event)"
            />
        </div>
    </BenchCase>

    <!-- ── AppDatePicker : champ (menu fermé) ───────────────────────────────────── -->
    <BenchCase id="app-date-picker--libelle" :width="320" :value="acquisition">
        <AppDatePicker
            :model-value="acquisition.modele"
            label="Date d’acquisition"
            clearable
            @update:model-value="maj(acquisition, $event)"
        />
    </BenchCase>
    <BenchCase id="app-date-picker--placeholder" :width="320">
        <AppDatePicker id="banc-contrat-debut" :model-value="null" />
    </BenchCase>
    <BenchCase id="app-date-picker--placeholder-personnalise" :width="320" :value="operation">
        <AppDatePicker
            :model-value="operation.modele"
            color="primary"
            hide-details="auto"
            :max="AUJOURDHUI"
            placeholder="Date d’opération"
            @update:model-value="maj(operation, $event)"
        />
    </BenchCase>
    <BenchCase id="app-date-picker--rempli" :width="320" :value="releve">
        <AppDatePicker
            :model-value="releve.modele"
            label="Date du relevé"
            :max="AUJOURDHUI"
            color="primary"
            hide-details
            :clearable="false"
            @update:model-value="maj(releve, $event)"
        />
    </BenchCase>
    <BenchCase id="app-date-picker--rempli-effacable" :width="320" :value="finContrat">
        <AppDatePicker
            :model-value="finContrat.modele"
            label="Date de fin"
            min="2026-12-10"
            clearable
            @update:model-value="maj(finContrat, $event)"
        />
    </BenchCase>
    <BenchCase id="app-date-picker--desactive" :width="320">
        <AppDatePicker id="banc-naissance" model-value="1988-06-14" :max="AUJOURDHUI" color="primary" hide-details disabled />
    </BenchCase>
    <!-- erreur : `error` et `error-messages` ne sont pas des props d'AppDatePicker (voir le test de comportement) -->
    <BenchCase id="app-date-picker--erreur" :width="320">
        <AppDatePicker :model-value="null" label="Début" error error-messages="La date de début est obligatoire." />
    </BenchCase>
    <BenchCase id="app-date-picker--aria-label" :width="320" :value="depart">
        <AppDatePicker
            :model-value="depart.modele"
            :clearable="false"
            aria-label="Date de départ"
            @update:model-value="maj(depart, $event)"
        />
    </BenchCase>
    <BenchCase id="app-date-picker--modale" :width="320" :value="acquisitionModale">
        <div class="app-modal-base su-modal">
            <AppDatePicker
                :model-value="acquisitionModale.modele"
                label="Date d’acquisition"
                clearable
                @update:model-value="maj(acquisitionModale, $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-date-picker--modale-vide" :width="320">
        <div class="app-modal-base su-modal">
            <AppDatePicker :model-value="null" label="Date de fin" min="2026-12-10" clearable />
        </div>
    </BenchCase>
    <BenchCase id="app-date-picker--page-filtre" :width="240">
        <div class="su-page">
            <AppDatePicker :model-value="null" label="Du" placeholder="Du" />
        </div>
    </BenchCase>

    <!-- ── Vraies modales (AppModalBase) : VehicleMaintenanceFormModal, CategoryFormModal ── -->
    <BenchCase id="app-date-picker--vraie-modale" :width="320" :value="entretien">
        <button type="button" class="su-btn su-btn--ink" @click="ouvrirModale(entretien)">
            {{ t('assetsPage.maintenances.createTitle') }}
        </button>
        <AppModalBase
            :model-value="entretien.ouverte"
            :title="t('assetsPage.maintenances.createTitle')"
            :subtitle="t('assetsPage.maintenances.subtitle')"
            :max-width="600"
            :height="720"
            scrollable
            mobile-layout="fullscreen"
            @update:model-value="basculerModale(entretien, $event)"
            @after-enter="noter(entretien, 'modale:after-enter')"
            @after-leave="noter(entretien, 'modale:after-leave')"
        >
            <AssetFormRow :label="t('assetsPage.maintenances.fields.maintenanceDate')" required>
                <AppDatePicker
                    :model-value="entretien.date"
                    :label="t('assetsPage.maintenances.fields.maintenanceDate')"
                    :max="AUJOURDHUI"
                    :clearable="false"
                    @update:model-value="majEntretien('date', $event)"
                />
            </AssetFormRow>
            <AssetFormRow :label="t('assetsPage.maintenances.fields.nextMaintenanceDate')">
                <AppDatePicker
                    :model-value="entretien.prochaine"
                    :label="t('assetsPage.maintenances.fields.nextMaintenanceDate')"
                    :min="entretien.date || undefined"
                    clearable
                    @update:model-value="majEntretien('prochaine', $event)"
                />
            </AssetFormRow>
            <template #footer="{ close }">
                <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.cancel') }}</button>
                <button type="button" class="su-btn su-btn--ink" @click="noter(entretien, 'clic:enregistrer')">
                    {{ t('common.save') }}
                </button>
            </template>
        </AppModalBase>
    </BenchCase>
    <BenchCase id="app-color-picker--vraie-modale" :width="320" :value="categorie">
        <button type="button" class="su-btn su-btn--ink" @click="ouvrirModale(categorie)">
            {{ t('categoriesPage.form.createTitle') }}
        </button>
        <AppModalBase
            :model-value="categorie.ouverte"
            :title="t('categoriesPage.form.createTitle')"
            :subtitle="t('categoriesPage.form.subtitle')"
            :max-width="600"
            :height="720"
            scrollable
            mobile-layout="fullscreen"
            @update:model-value="basculerModale(categorie, $event)"
            @after-enter="noter(categorie, 'modale:after-enter')"
            @after-leave="noter(categorie, 'modale:after-leave')"
        >
            <AssetFormRow :label="t('categoriesPage.form.fields.color')">
                <AppColorPicker
                    :model-value="categorie.couleur"
                    :colors="CATEGORY_COLOR_PRESETS"
                    :label="t('categoriesPage.form.fields.color')"
                    :clear-label="t('categoriesPage.form.clearColor')"
                    hide-label
                    @update:model-value="majCategorie($event)"
                />
            </AssetFormRow>
            <template #footer="{ close }">
                <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.cancel') }}</button>
                <button type="button" class="su-btn su-btn--ink" @click="noter(categorie, 'clic:enregistrer')">
                    {{ t('common.save') }}
                </button>
            </template>
        </AppModalBase>
    </BenchCase>
</template>

<style scoped>
/* rangée simple (case + texte, libellé + interrupteur) : mise en page du banc, sans règle de l'application */
.bench-ligne {
    display: flex;
    align-items: center;
    gap: 12px;
}
</style>
