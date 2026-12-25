<script setup lang="ts">
/**
 * Banc visuel — champs texte : AppTextField (et `<AppTextField>`), AppTextarea, AppForm, AppLabel et les enveloppes maison
 * qui portent un champ texte (AppAmountRangeFields, AuthPasswordField, OtpDigitsInput).
 *
 * Mêmes props que dans l'application (relevées dans `src`), dans leurs contextes réels, reproduits par une enveloppe
 * de classes globales (les règles qui retouchent `.kit-field` en dépendent) :
 * - aucun contexte : rendu du composant seul (défauts `outlined` / `comfortable` / `primary` et SCSS globaux) ;
 * - `.su-page` : pages de l'application (règles identiques à celles des modales `.app-modal-base.su-modal`) ;
 * - `.app-modal-base.su-modal` : modales (AppLabel au-dessus du champ des réglages, champ compact) ;
 * - `.tax-form__field` : formulaires du module Impôts (champ de 42 px, `_tax.scss`) ;
 * - `.front-wraper.auth-shell` : pages d'authentification (AuthShell) ; `.front-wraper` : site public (formulaire
 *   de contact). Ces pages sont toujours en BLUE_THEME (BlankLayout) : leurs captures sombres ne sont pas des états
 *   réels. `min-height: 0` neutralise la hauteur d'écran de `.front-wraper` (règle de page, sans effet sur les champs) ;
 *   `padding-top` garde dans la capture le libellé flottant, qui y dépasse au-dessus du champ ;
 * - `.su-menu` : contenu des filtres ; AppAmountRangeFields aussi dans un vrai AppDropdownFilter (règles scopées du
 *   menu : contour primaire d'un champ rempli), ouvert par les tests.
 *
 * Les cas interactifs affichent leur journal sous la scène (`value`) : modèle et événements émis, lus par
 * `visual/behavior/champs-texte.spec.ts`.
 */
defineOptions({ name: 'ChampsTexteBench' });

import { reactive } from 'vue';
import { CoinIcon, SearchIcon } from 'vue-tabler-icons';
import AppAmountRangeFields from '@/components/shared/dropdown-filter/AppAmountRangeFields.vue';
import AppDropdownFilter from '@/components/shared/dropdown-filter/AppDropdownFilter.vue';
import AuthPasswordField from '@/components/auth/AuthPasswordField.vue';
import OtpDigitsInput from '@/components/auth/OtpDigitsInput.vue';
import BenchCase from '../BenchCase.vue';
import AppForm from '@/components/shared/form/AppForm.vue';
import AppLabel from '@/components/shared/label/AppLabel.vue';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

/** Événement émis : nom, puis valeur s'il en porte une. */
type Emis = [string] | [string, unknown];

function noter(cible: { emis: Emis[] }, nom: string, ...valeur: unknown[]): void {
    cible.emis.push(valeur.length ? [nom, valeur[0]] : [nom]);
}

const LONG_TEXT = 'Remboursement des frais de déplacement — séminaire annuel de l’équipe à Lausanne';
const NOTES_MULTILIGNE = [
    'Contrat signé le 3 mars.',
    'Résiliation possible chaque année au 31 décembre.',
    'Préavis : trois mois.',
    'Interlocutrice : Mme Rochat.',
    'Numéro de police : 48-2291-07.',
    'Documents scannés dans le coffre.'
].join('\n');

// Champ texte — cas interactifs (sans contexte) : modèle (v-model) + événements émis
const saisie = reactive({ modele: '' as string | null, emis: [] as Emis[] });
const libelle = reactive({ modele: '' as string | null, emis: [] as Emis[] });
const suffixe = reactive({ modele: 1250.5 as number | string | null, emis: [] as Emis[] });
const indiceFocus = reactive({ modele: '' as string | null, emis: [] as Emis[] });
const compteur = reactive({ modele: 'Anna' as string | null, emis: [] as Emis[] });
const desactive = reactive({ modele: '🔒 Illisible' as string | null, emis: [] as Emis[] });
const lectureSeule = reactive({ modele: '1 234.00' as string | null, emis: [] as Emis[] });
const nombre = reactive({ modele: 3 as number | string | null, emis: [] as Emis[] });
const recherche = reactive({ modele: 'Anna' as string | null, emis: [] as Emis[] });
const autofocus = reactive({ ouvert: false, modele: '' as string | null, emis: [] as Emis[] });

// Zone de texte — cas interactifs
const notes = reactive({ modele: '' as string | null, emis: [] as Emis[] });
const notesFixes = reactive({ modele: NOTES_MULTILIGNE as string | null, emis: [] as Emis[] });
/** Compteur sans maxlength (comme la note d'un échange) : la saisie peut dépasser, le champ passe en erreur. */
const NOTE_MAX = 20;
const noteEchange = reactive({ modele: 'Merci pour le repas de dimanche !' as string | null, emis: [] as Emis[] });

/** Message du formulaire de contact public : le compteur affiche la longueur sans les espaces de bord (counter-value). */
const CONTACT_MESSAGE_MAX = 2000;
const MESSAGE_TROP_COURT = 'Bonjour';
const messageContact = reactive({ modele: 'Bonjour, comment exporter mes transactions ?' as string | null, emis: [] as Emis[] });

// Enveloppes maison
const motDePasse = reactive({ modele: '', emis: [] as Emis[] });
const otp = reactive({ modele: '', emis: [] as Emis[] });
const montants = reactive({ min: '', max: '', emis: [] as Emis[] });
/** Filtre « Montant » des récurrences (AppDropdownFilter + AppAmountRangeFields), un minimum déjà saisi. */
const montantsMenu = reactive({ min: '50', max: '', emis: [] as Emis[] });

function reinitialiserMontants(): void {
    noter(montantsMenu, 'reset');
    montantsMenu.min = '';
    montantsMenu.max = '';
}

function majMotDePasse(valeur: string): void {
    motDePasse.modele = valeur;
    noter(motDePasse, 'update:modelValue', valeur);
}

// Formulaire (AppForm) : règles comme RegisterForm
const formulaire = reactive({
    valide: null as boolean | null,
    identifiant: '',
    motDePasse: '',
    envois: 0,
    emis: [] as Emis[]
});
const reglesIdentifiant = [(v: string) => !!v?.trim() || 'Saisissez un nom d’utilisateur ou un e-mail.'];
const reglesMotDePasse = [
    (v: string) => !!v || 'Le mot de passe doit contenir au moins 8 caractères, une lettre, un chiffre et un caractère spécial.',
    (v: string) => v.length >= 8 || 'Le mot de passe doit contenir au moins 8 caractères, une lettre, un chiffre et un caractère spécial.'
];

function envoyer(): void {
    formulaire.envois += 1;
    noter(formulaire, 'submit');
}
</script>

<template>
    <!-- ── AppTextField, rendu du composant seul ─────────────────────────────────────── -->
    <BenchCase id="text-field--vide" :width="320" :value="saisie">
        <AppTextField
            v-model="saisie.modele"
            aria-label="Nom du compte"
            color="primary"
            variant="outlined"
            hide-details="auto"
            @update:model-value="noter(saisie, 'update:modelValue', $event)"
            @update:focused="noter(saisie, 'update:focused', $event)"
            @keydown.enter.prevent="noter(saisie, 'keydown.enter')"
            @blur="noter(saisie, 'blur')"
        />
    </BenchCase>
    <BenchCase id="text-field--rempli" :width="320">
        <AppTextField model-value="Compte courant" aria-label="Nom du compte" color="primary" variant="outlined" hide-details="auto" />
    </BenchCase>
    <BenchCase id="text-field--placeholder" :width="320">
        <AppTextField
            model-value=""
            aria-label="Prime mensuelle"
            placeholder="Prime"
            inputmode="decimal"
            color="primary"
            variant="outlined"
            hide-details
        />
    </BenchCase>
    <BenchCase id="text-field--libelle" :width="320" :value="libelle">
        <AppTextField
            v-model="libelle.modele"
            label="Libellé contient"
            color="primary"
            variant="outlined"
            hide-details="auto"
            @update:model-value="noter(libelle, 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="text-field--libelle-rempli" :width="320">
        <AppTextField model-value="Abonnement Swisscom" label="Nom de la règle" color="primary" variant="outlined" hide-details="auto" />
    </BenchCase>
    <BenchCase id="text-field--libelle-placeholder" :width="320">
        <AppTextField model-value="" label="Canton" placeholder="Non déclaré" color="primary" variant="outlined" hide-details />
    </BenchCase>
    <BenchCase id="text-field--libelle-long" :width="320">
        <AppTextField
            model-value=""
            label="Montant estimé de la valeur de rachat de la police d’assurance"
            color="primary"
            variant="outlined"
            hide-details="auto"
        />
    </BenchCase>
    <BenchCase id="text-field--suffixe" :width="320" :value="suffixe">
        <AppTextField
            v-model.number="suffixe.modele"
            aria-label="Solde initial"
            type="number"
            step="0.01"
            min="0"
            suffix="CHF"
            color="primary"
            variant="outlined"
            hide-details="auto"
            @update:model-value="noter(suffixe, 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="text-field--suffixe-pourcent" :width="320">
        <AppTextField
            model-value="2.5"
            aria-label="Rendement attendu"
            type="text"
            inputmode="decimal"
            suffix="%"
            color="primary"
            variant="outlined"
            hide-details
        />
    </BenchCase>
    <BenchCase id="text-field--prefixe" :width="320">
        <AppTextField
            model-value="5D87FF"
            label="Couleur"
            prefix="#"
            maxlength="8"
            placeholder="RRGGBB"
            spellcheck="false"
            autocomplete="off"
            color="primary"
            variant="outlined"
            hide-details="auto"
        />
    </BenchCase>
    <BenchCase id="text-field--erreur" :width="320">
        <AppTextField
            model-value=""
            aria-label="Nom du compte"
            color="primary"
            variant="outlined"
            hide-details="auto"
            required
            error
            error-messages="Le nom est obligatoire."
        />
    </BenchCase>
    <BenchCase id="text-field--erreur-libelle" :width="320">
        <AppTextField
            model-value="Loyer"
            label="Nom de la règle"
            color="primary"
            variant="outlined"
            hide-details="auto"
            error
            error-messages="Une règle porte déjà ce nom."
        />
    </BenchCase>
    <BenchCase id="text-field--erreur-sans-message" :width="320">
        <AppTextField
            model-value=""
            aria-label="Prime pour une franchise de 300 CHF"
            placeholder="Prime"
            inputmode="decimal"
            color="primary"
            variant="outlined"
            hide-details
            error
        />
    </BenchCase>
    <BenchCase id="text-field--erreur-message-long" :width="320">
        <AppTextField
            model-value="12,345.678"
            aria-label="Montant"
            inputmode="decimal"
            color="primary"
            variant="outlined"
            hide-details="auto"
            error
            error-messages="Le montant doit être un nombre positif avec au plus deux décimales, par exemple 1250.50."
        />
    </BenchCase>
    <BenchCase id="text-field--indice-persistant" :width="320">
        <AppTextField
            model-value="10"
            label="Priorité"
            hint="De 0 à 1000. La plus haute l’emporte ; à égalité, le texte le plus long."
            persistent-hint
            inputmode="numeric"
            autocomplete="off"
            color="primary"
            variant="outlined"
            hide-details="auto"
        />
    </BenchCase>
    <BenchCase id="text-field--indice-au-focus" :width="320" :value="indiceFocus">
        <AppTextField
            v-model="indiceFocus.modele"
            aria-label="IBAN"
            hint="Format suisse : CH suivi de 19 chiffres."
            spellcheck="false"
            autocomplete="off"
            color="primary"
            variant="outlined"
            hide-details="auto"
            @update:model-value="noter(indiceFocus, 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="text-field--compteur" :width="320" :value="compteur">
        <AppTextField
            v-model="compteur.modele"
            aria-label="Surnom"
            placeholder="Ex. Mon pote"
            variant="outlined"
            hide-details="auto"
            maxlength="40"
            counter
            @update:model-value="noter(compteur, 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="text-field--desactive" :width="320" :value="desactive">
        <AppTextField
            v-model="desactive.modele"
            aria-label="Numéro de contribuable"
            variant="outlined"
            hide-details="auto"
            disabled
            @update:model-value="noter(desactive, 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="text-field--lecture-seule" :width="320" :value="lectureSeule">
        <AppTextField
            v-model="lectureSeule.modele"
            label="Confédération"
            placeholder="Non déclaré"
            color="primary"
            variant="outlined"
            hide-details
            readonly
            @update:model-value="noter(lectureSeule, 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="text-field--texte-long" :width="320">
        <AppTextField :model-value="LONG_TEXT" aria-label="Libellé" color="primary" variant="outlined" hide-details="auto" />
    </BenchCase>
    <BenchCase id="text-field--mot-de-passe" :width="320">
        <AppTextField
            model-value="Spendup-2026"
            aria-label="Mot de passe actuel"
            color="primary"
            variant="outlined"
            type="password"
            autocomplete="current-password"
            density="comfortable"
            hide-details
            class="mb-2"
        />
    </BenchCase>
    <BenchCase id="text-field--email" :width="320">
        <AppTextField
            model-value="anna.muller@exemple.ch"
            type="email"
            autocomplete="email"
            variant="outlined"
            color="primary"
            label="E-mail"
            hide-details="auto"
        />
    </BenchCase>
    <BenchCase id="text-field--nombre" :width="320" :value="nombre">
        <AppTextField
            v-model.number="nombre.modele"
            aria-label="Quantité"
            type="number"
            min="0"
            step="0.01"
            color="primary"
            variant="outlined"
            hide-details="auto"
            @update:model-value="noter(nombre, 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="text-field--date" :width="320">
        <AppTextField model-value="2026-12-15" aria-label="Date d’émission" type="date" color="primary" variant="outlined" hide-details />
    </BenchCase>
    <BenchCase id="text-field--date-vide" :width="320">
        <AppTextField model-value="" aria-label="Échéance" type="date" color="primary" variant="outlined" hide-details />
    </BenchCase>
    <BenchCase id="text-field--heure" :width="320">
        <AppTextField model-value="09:30" aria-label="Heure de début" type="time" color="primary" variant="outlined" hide-details="auto" />
    </BenchCase>
    <BenchCase id="text-field--compact" :width="320">
        <AppTextField
            model-value="500"
            type="number"
            min="0"
            step="0.01"
            variant="outlined"
            color="primary"
            density="compact"
            label="Montant"
            hide-details="auto"
        />
    </BenchCase>
    <BenchCase id="text-field--compact-suffixe" :width="200">
        <AppTextField
            model-value="24"
            inputmode="numeric"
            variant="outlined"
            color="primary"
            density="compact"
            hide-details
            aria-label="Horizon personnalisé"
            suffix="mois"
        />
    </BenchCase>
    <BenchCase id="text-field--compact-placeholder" :width="320">
        <AppTextField
            model-value=""
            color="primary"
            variant="outlined"
            density="compact"
            hide-details
            maxlength="100"
            label="Enfant concerné"
            placeholder="Prénom de l’enfant gardé"
        />
    </BenchCase>
    <BenchCase id="text-field--recherche" :width="320">
        <AppTextField
            model-value=""
            placeholder="Rechercher un ami"
            aria-label="Rechercher un ami"
            variant="outlined"
            color="primary"
            hide-details
            clearable
        >
            <template #prepend-inner>
                <SearchIcon stroke-width="1.5" size="18" class="text-medium-emphasis" aria-hidden="true" />
            </template>
        </AppTextField>
    </BenchCase>
    <BenchCase id="text-field--recherche-remplie" :width="320" :value="recherche">
        <AppTextField
            v-model="recherche.modele"
            placeholder="Rechercher un ami"
            aria-label="Rechercher un ami"
            variant="outlined"
            color="primary"
            hide-details
            clearable
            @update:model-value="noter(recherche, 'update:modelValue', $event)"
            @click:clear="noter(recherche, 'click:clear')"
        >
            <template #prepend-inner>
                <SearchIcon stroke-width="1.5" size="18" class="text-medium-emphasis" aria-hidden="true" />
            </template>
        </AppTextField>
    </BenchCase>
    <BenchCase id="text-field--recherche-desactivee" :width="320">
        <AppTextField
            model-value=""
            placeholder="Rechercher un ami"
            aria-label="Rechercher un ami"
            variant="outlined"
            color="primary"
            hide-details
            clearable
            disabled
        >
            <template #prepend-inner>
                <SearchIcon stroke-width="1.5" size="18" class="text-medium-emphasis" aria-hidden="true" />
            </template>
        </AppTextField>
    </BenchCase>
    <BenchCase id="text-field--autofocus" :width="320" :value="autofocus">
        <button type="button" class="su-btn" @click="autofocus.ouvert = !autofocus.ouvert">
            {{ autofocus.ouvert ? 'Masquer le champ' : 'Afficher le champ' }}
        </button>
        <AppTextField
            v-if="autofocus.ouvert"
            v-model="autofocus.modele"
            label="Nom du modèle"
            color="primary"
            variant="outlined"
            hide-details="auto"
            maxlength="80"
            autofocus
            class="mt-3"
            @update:focused="noter(autofocus, 'update:focused', $event)"
        />
    </BenchCase>

    <!-- ── AppTextField dans une page de l'application (.su-page ; mêmes règles dans les modales) ── -->
    <BenchCase id="text-field--page-vide" :width="320">
        <div class="su-page">
            <AppTextField model-value="" aria-label="Nom du compte" color="primary" variant="outlined" hide-details="auto" />
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-rempli" :width="320">
        <div class="su-page">
            <AppTextField model-value="Compte courant" aria-label="Nom du compte" color="primary" variant="outlined" hide-details="auto" />
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-placeholder" :width="320">
        <div class="su-page">
            <AppTextField
                model-value=""
                aria-label="Montant"
                placeholder="0"
                inputmode="decimal"
                color="primary"
                variant="outlined"
                hide-details
            />
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-libelle-rempli" :width="320">
        <div class="su-page">
            <AppTextField
                model-value="Abonnement Swisscom"
                label="Nom de la règle"
                color="primary"
                variant="outlined"
                hide-details="auto"
            />
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-suffixe" :width="320">
        <div class="su-page">
            <AppTextField
                :model-value="1250.5"
                aria-label="Solde initial"
                type="number"
                step="0.01"
                suffix="CHF"
                color="primary"
                variant="outlined"
                hide-details="auto"
            />
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-erreur" :width="320">
        <div class="su-page">
            <AppTextField
                model-value=""
                aria-label="Nom du compte"
                color="primary"
                variant="outlined"
                hide-details="auto"
                required
                error
                error-messages="Le nom est obligatoire."
            />
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-erreur-sans-message" :width="320">
        <div class="su-page">
            <AppTextField
                model-value=""
                aria-label="Prime pour une franchise de 300 CHF"
                placeholder="Prime"
                inputmode="decimal"
                color="primary"
                variant="outlined"
                density="compact"
                hide-details
                error
            />
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-indice-persistant" :width="320">
        <div class="su-page">
            <AppTextField
                model-value=""
                label="Ligne d’en-tête"
                hint="Numéro de ligne affiché. 0 = fichier sans en-tête. Vide = recherche automatique."
                persistent-hint
                placeholder="Détection automatique"
                inputmode="numeric"
                color="primary"
                variant="outlined"
                hide-details="auto"
            />
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-compteur" :width="320">
        <div class="su-page">
            <AppTextField
                model-value="Testament"
                aria-label="Titre"
                variant="outlined"
                color="primary"
                hide-details="auto"
                maxlength="120"
                counter
            />
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-desactive" :width="320">
        <div class="su-page">
            <AppTextField
                model-value="UBS Switzerland AG"
                aria-label="Banque"
                color="primary"
                variant="outlined"
                hide-details="auto"
                disabled
                readonly
            />
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-lecture-seule" :width="320">
        <div class="su-page">
            <AppTextField
                model-value="JBSWY3DPEHPK3PXP"
                aria-label="Clé secrète"
                variant="outlined"
                readonly
                hide-details
                density="comfortable"
            />
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-texte-long" :width="320">
        <div class="su-page">
            <AppTextField :model-value="LONG_TEXT" aria-label="Libellé" color="primary" variant="outlined" hide-details="auto" />
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-recherche-remplie" :width="320">
        <div class="su-page">
            <AppTextField
                model-value="Anna"
                placeholder="Rechercher un ami"
                aria-label="Rechercher un ami"
                variant="outlined"
                color="primary"
                hide-details
                clearable
            >
                <template #prepend-inner>
                    <SearchIcon stroke-width="1.5" size="18" class="text-medium-emphasis" aria-hidden="true" />
                </template>
            </AppTextField>
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-date" :width="320">
        <div class="su-page">
            <AppTextField
                model-value="2026-12-15"
                aria-label="Date du document"
                type="date"
                color="primary"
                variant="outlined"
                hide-details
            />
        </div>
    </BenchCase>
    <BenchCase id="text-field--page-compact" :width="320">
        <div class="su-page">
            <AppTextField
                model-value="500"
                type="number"
                min="0"
                step="0.01"
                variant="outlined"
                color="primary"
                density="compact"
                label="Montant"
                hide-details="auto"
            />
        </div>
    </BenchCase>

    <!-- ── AppTextField dans une modale (.app-modal-base.su-modal) ───────────────── -->
    <BenchCase id="text-field--modale-compact-desactive" :width="320">
        <div class="app-modal-base su-modal">
            <AppTextField
                model-value=""
                color="primary"
                variant="outlined"
                density="compact"
                hide-details
                maxlength="100"
                label="Enfant concerné"
                placeholder="Prénom de l’enfant gardé"
                disabled
            />
        </div>
    </BenchCase>

    <!-- ── formulaires du module Impôts (.tax-form__field : 42 px) ─────────────────── -->
    <BenchCase id="text-field--tax-form-indice" :width="400">
        <div class="su-page">
            <div class="tax-form__field">
                <AppTextField
                    model-value=""
                    aria-label="Acomptes déduits"
                    inputmode="decimal"
                    hint="Laissé vide : la somme des tranches payées saisies."
                    persistent-hint
                    color="primary"
                    variant="outlined"
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="text-field--tax-form-verrouille" :width="400">
        <div class="su-page">
            <div class="tax-form__field">
                <AppTextField
                    model-value="🔒 Illisible"
                    aria-label="Numéro de contribuable"
                    variant="outlined"
                    hide-details="auto"
                    disabled
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="text-field--tax-form-placeholder" :width="400">
        <div class="app-modal-base su-modal">
            <div class="tax-form__field">
                <AppTextField
                    model-value=""
                    aria-label="Nouveau montant"
                    placeholder="Non déclaré"
                    color="primary"
                    variant="outlined"
                    hide-details
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="textarea--tax-form" :width="400">
        <div class="app-modal-base su-modal">
            <div class="tax-form__field tax-form__field--wide">
                <AppTextarea
                    model-value=""
                    aria-label="Motif"
                    maxlength="500"
                    placeholder="Ex. certificat de salaire rectifié par l’employeur"
                    rows="3"
                    auto-grow
                    color="primary"
                    variant="outlined"
                    hide-details
                />
            </div>
        </div>
    </BenchCase>

    <!-- ── AppTextarea ─────────────────────────────────────────────────────────── -->
    <BenchCase id="textarea--vide" :width="360" :value="notes">
        <AppTextarea
            v-model="notes.modele"
            aria-label="Notes"
            color="primary"
            variant="outlined"
            hide-details="auto"
            rows="3"
            auto-grow
            maxlength="500"
            @update:model-value="noter(notes, 'update:modelValue', $event)"
            @update:rows="noter(notes, 'update:rows', $event)"
        />
    </BenchCase>
    <BenchCase id="textarea--rempli" :width="360">
        <AppTextarea
            model-value="Contrat signé le 3 mars."
            aria-label="Notes"
            color="primary"
            variant="outlined"
            hide-details="auto"
            rows="3"
            auto-grow
            maxlength="500"
        />
    </BenchCase>
    <BenchCase id="textarea--multiligne" :width="360">
        <AppTextarea
            :model-value="NOTES_MULTILIGNE"
            aria-label="Notes"
            color="primary"
            variant="outlined"
            hide-details="auto"
            rows="3"
            auto-grow
            maxlength="500"
        />
    </BenchCase>
    <BenchCase id="textarea--placeholder" :width="360">
        <AppTextarea
            model-value=""
            aria-label="Description"
            variant="outlined"
            color="primary"
            hide-details="auto"
            rows="3"
            auto-grow
            placeholder="Notes, contexte, référence…"
        />
    </BenchCase>
    <BenchCase id="textarea--erreur" :width="360">
        <AppTextarea
            model-value="Prêt accordé à Marc pour l’achat de son vélo."
            aria-label="Notes"
            color="primary"
            variant="outlined"
            hide-details="auto"
            rows="3"
            auto-grow
            maxlength="500"
            error
            error-messages="Les notes ne peuvent pas dépasser 500 caractères."
        />
    </BenchCase>
    <BenchCase id="textarea--indice-compteur" :width="360">
        <AppTextarea
            model-value="Commencez par le classeur bleu du bureau, puis appelez Me Favre."
            aria-label="Introduction"
            variant="outlined"
            color="primary"
            rows="5"
            auto-grow
            hide-details="auto"
            maxlength="2000"
            counter
            hint="Quelques lignes à lire en premier : par où commencer, qui appeler."
            persistent-hint
        />
    </BenchCase>
    <BenchCase id="textarea--fixe" :width="360" :value="notesFixes">
        <AppTextarea
            v-model="notesFixes.modele"
            aria-label="Notes"
            color="primary"
            variant="outlined"
            density="comfortable"
            hide-details="auto"
            rows="3"
            maxlength="500"
            @update:model-value="noter(notesFixes, 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="textarea--compteur-depasse" :width="360" :value="noteEchange">
        <AppTextarea
            v-model="noteEchange.modele"
            aria-label="Note"
            variant="outlined"
            color="primary"
            rows="2"
            auto-grow
            :counter="NOTE_MAX"
            :error="(noteEchange.modele ?? '').length > NOTE_MAX"
            hide-details="auto"
            @update:model-value="noter(noteEchange, 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="textarea--page-vide" :width="360">
        <div class="su-page">
            <AppTextarea
                model-value=""
                aria-label="Notes"
                color="primary"
                variant="outlined"
                hide-details="auto"
                rows="3"
                auto-grow
                maxlength="500"
            />
        </div>
    </BenchCase>
    <BenchCase id="textarea--page-multiligne" :width="360">
        <div class="su-page">
            <AppTextarea
                :model-value="NOTES_MULTILIGNE"
                aria-label="Notes"
                color="primary"
                variant="outlined"
                hide-details="auto"
                rows="3"
                auto-grow
                maxlength="500"
            />
        </div>
    </BenchCase>
    <BenchCase id="textarea--page-erreur" :width="360">
        <div class="su-page">
            <AppTextarea
                model-value=""
                aria-label="Description"
                color="primary"
                variant="outlined"
                hide-details="auto"
                rows="3"
                auto-grow
                error
                error-messages="La description est obligatoire."
            />
        </div>
    </BenchCase>
    <BenchCase id="textarea--page-indice-compteur" :width="360">
        <div class="su-page">
            <AppTextarea
                model-value="Votre nom et votre adresse complète."
                aria-label="Expéditeur"
                variant="outlined"
                color="primary"
                rows="2"
                auto-grow
                hide-details="auto"
                maxlength="400"
                counter
                hint="Votre nom et votre adresse complète (NPA et localité compris)."
                persistent-hint
            />
        </div>
    </BenchCase>

    <!-- ── AppLabel au-dessus d'un champ (modales des réglages) ─────────────────────── -->
    <BenchCase id="label--champ-mot-de-passe" :width="360">
        <div class="app-modal-base su-modal">
            <AppLabel for="banc-label-mot-de-passe" class="mb-1 font-weight-medium">Nouveau mot de passe</AppLabel>
            <AppTextField
                id="banc-label-mot-de-passe"
                model-value=""
                color="primary"
                variant="outlined"
                type="password"
                autocomplete="new-password"
                density="comfortable"
                hide-details
                class="mb-2"
            />
            <AppLabel for="banc-label-phrase" class="mb-1 font-weight-medium">Phrase du coffre</AppLabel>
            <AppTextField
                id="banc-label-phrase"
                model-value=""
                color="primary"
                variant="outlined"
                type="password"
                autocomplete="off"
                density="comfortable"
                hint="La phrase choisie à la création du coffre."
                persistent-hint
                class="mb-2"
            />
        </div>
    </BenchCase>

    <!-- ── site public : formulaire de contact (.front-wraper, sans hide-details) ─────────── -->
    <BenchCase id="text-field--public-vide" :width="400">
        <div class="front-wraper" style="min-height: 0; padding-top: 12px">
            <AppTextField model-value="" label="Nom et prénom" variant="outlined" color="primary" autocomplete="name" maxlength="100" />
        </div>
    </BenchCase>
    <BenchCase id="text-field--public-erreur" :width="400">
        <div class="front-wraper" style="min-height: 0; padding-top: 12px">
            <AppTextField
                model-value="anna.muller@exemple"
                label="Adresse e-mail"
                type="email"
                variant="outlined"
                color="primary"
                autocomplete="email"
                error-messages="Indiquez une adresse e-mail valide."
            />
        </div>
    </BenchCase>
    <BenchCase id="textarea--public-compteur" :width="400" :value="messageContact">
        <div class="front-wraper" style="min-height: 0; padding-top: 12px">
            <AppTextarea
                v-model="messageContact.modele"
                label="Votre message"
                variant="outlined"
                color="primary"
                rows="6"
                auto-grow
                :maxlength="CONTACT_MESSAGE_MAX"
                :counter="CONTACT_MESSAGE_MAX"
                :counter-value="() => (messageContact.modele ?? '').trim().length"
                @update:model-value="noter(messageContact, 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="textarea--public-erreur" :width="400">
        <div class="front-wraper" style="min-height: 0; padding-top: 12px">
            <AppTextarea
                :model-value="MESSAGE_TROP_COURT"
                label="Votre message"
                variant="outlined"
                color="primary"
                rows="6"
                auto-grow
                :maxlength="CONTACT_MESSAGE_MAX"
                :counter="CONTACT_MESSAGE_MAX"
                :counter-value="() => MESSAGE_TROP_COURT.trim().length"
                error-messages="Votre message doit compter au moins 10 caractères."
            />
        </div>
    </BenchCase>

    <!-- ── authentification (AuthShell : .front-wraper.auth-shell) ─────────────────────── -->
    <BenchCase id="text-field--auth-identifiant" :width="400">
        <div class="front-wraper auth-shell" style="min-height: 0">
            <div class="auth-field">
                <label for="banc-auth-identifiant" class="auth-field__label">Nom d’utilisateur / Email</label>
                <AppTextField
                    id="banc-auth-identifiant"
                    model-value=""
                    placeholder="Nom d’utilisateur ou e-mail"
                    required
                    hide-details="auto"
                    class="auth-field__control"
                    autocomplete="username"
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="auth-password-field--vide" :width="400" :value="motDePasse">
        <div class="front-wraper auth-shell" style="min-height: 0">
            <AuthPasswordField :model-value="motDePasse.modele" label="Mot de passe" @update:model-value="majMotDePasse" />
        </div>
    </BenchCase>
    <BenchCase id="auth-password-field--rempli-indice" :width="400">
        <div class="front-wraper auth-shell" style="min-height: 0">
            <AuthPasswordField
                model-value="Spendup-2026"
                label="Mot de passe"
                hint="8 caractères minimum, dont une lettre, un chiffre et un caractère spécial."
                autocomplete="new-password"
            />
        </div>
    </BenchCase>
    <BenchCase id="otp-digits-input--vide" :width="400" :value="otp">
        <div class="front-wraper auth-shell" style="min-height: 0">
            <p id="banc-otp-libelle" class="auth-field__label">Saisissez votre code à 6 chiffres</p>
            <OtpDigitsInput
                v-model="otp.modele"
                labelledby="banc-otp-libelle"
                field-class="two-step-otp"
                @update:model-value="noter(otp, 'update:modelValue', $event)"
                @complete="noter(otp, 'complete', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="otp-digits-input--partiel" :width="400">
        <div class="front-wraper auth-shell" style="min-height: 0">
            <p id="banc-otp-partiel-libelle" class="auth-field__label">Saisissez votre code à 6 chiffres</p>
            <OtpDigitsInput model-value="482" labelledby="banc-otp-partiel-libelle" field-class="two-step-otp" />
        </div>
    </BenchCase>
    <BenchCase id="otp-digits-input--complet" :width="400">
        <div class="front-wraper auth-shell" style="min-height: 0">
            <p id="banc-otp-complet-libelle" class="auth-field__label">Saisissez votre code à 6 chiffres</p>
            <OtpDigitsInput model-value="482913" labelledby="banc-otp-complet-libelle" field-class="two-step-otp" />
        </div>
    </BenchCase>
    <BenchCase id="otp-digits-input--desactive" :width="400">
        <div class="front-wraper auth-shell" style="min-height: 0">
            <p id="banc-otp-desactive-libelle" class="auth-field__label">Code de confirmation</p>
            <OtpDigitsInput model-value="" labelledby="banc-otp-desactive-libelle" field-class="confirm-email-otp" disabled />
        </div>
    </BenchCase>
    <BenchCase id="otp-digits-input--modale" :width="400">
        <div class="app-modal-base su-modal">
            <div class="mb-4">
                <AppLabel id="banc-otp-modale" class="mb-2 font-weight-medium">Code d’authentification</AppLabel>
                <OtpDigitsInput model-value="73" labelledby="banc-otp-modale" />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="form--validation" :width="400" :value="formulaire">
        <div class="front-wraper auth-shell" style="min-height: 0">
            <div class="auth-form">
                <AppForm
                    v-model="formulaire.valide"
                    @update:model-value="noter(formulaire, 'update:modelValue', $event)"
                    @submit.prevent="envoyer"
                >
                    <div class="auth-field">
                        <label for="banc-form-identifiant" class="auth-field__label">Nom d’utilisateur / Email</label>
                        <AppTextField
                            id="banc-form-identifiant"
                            v-model="formulaire.identifiant"
                            :rules="reglesIdentifiant"
                            placeholder="Nom d’utilisateur ou e-mail"
                            required
                            hide-details="auto"
                            class="auth-field__control"
                            autocomplete="username"
                        />
                    </div>
                    <AuthPasswordField
                        v-model="formulaire.motDePasse"
                        label="Mot de passe"
                        :rules="reglesMotDePasse"
                        autocomplete="new-password"
                    />
                    <button type="submit" class="su-btn su-btn--ink auth-submit">Créer un compte</button>
                </AppForm>
            </div>
        </div>
    </BenchCase>

    <!-- ── filtres de montant (AppAmountRangeFields dans un menu .su-menu) ─────────────── -->
    <BenchCase id="amount-range-fields--vide" :width="320" :value="montants">
        <div class="su-menu pa-3">
            <AppAmountRangeFields
                v-model:min="montants.min"
                v-model:max="montants.max"
                @update:min="noter(montants, 'update:min', $event)"
                @update:max="noter(montants, 'update:max', $event)"
            />
        </div>
    </BenchCase>
    <!-- Vrai menu de filtre (récurrences) : contenu téléporté, capturé ouvert par les tests (snap de la page). -->
    <BenchCase id="amount-range-fields--menu" :width="320" :value="montantsMenu">
        <AppDropdownFilter
            label="Montant"
            :icon="CoinIcon"
            :min-width="320"
            :count="[montantsMenu.min, montantsMenu.max].filter(Boolean).length"
            :reset-disabled="!montantsMenu.min && !montantsMenu.max"
            @reset="reinitialiserMontants"
        >
            <div class="pa-3">
                <AppAmountRangeFields
                    v-model:min="montantsMenu.min"
                    v-model:max="montantsMenu.max"
                    @update:min="noter(montantsMenu, 'update:min', $event)"
                    @update:max="noter(montantsMenu, 'update:max', $event)"
                />
            </div>
        </AppDropdownFilter>
    </BenchCase>
</template>
