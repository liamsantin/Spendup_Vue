<script setup lang="ts">
/**
 * Banc visuel — boutons et petits éléments : v-btn, v-chip et AppChip, v-badge, v-avatar, v-img, v-icon, v-divider,
 * v-spacer, v-progress-linear, v-progress-circular, v-alert et AppAlert, v-breadcrumbs et AppBreadcrumb.
 *
 * Mêmes props et classes que dans l'application (relevées dans `src`), dans leurs contextes réels, reproduits par une
 * enveloppe de classes globales (les règles qui retouchent ces composants en dépendent) :
 * - aucun contexte : rendu Vuetify seul + SCSS globaux (`_VButtons.scss` : majuscule initiale, arrondi 7 px ;
 *   `_a11y.scss` : `.v-btn.bg-primary` sur `--blue-btn`) — pages d'erreur, de maintenance, connexion ;
 * - `.front-wraper` : site public (`_swiss.scss` : boutons rectangulaires, puces en étiquette à carré rouge) ;
 *   `.front-wraper.auth-shell` : authentification. Pages toujours en BLUE_THEME (BlankLayout) : leurs captures sombres
 *   ne sont pas des états réels. `min-height: 0` neutralise la hauteur d'écran de `.front-wraper` ; une marge
 *   intérieure garde le contour de focus (décalé de 3 px) dans la capture (`overflow: clip` le couperait) ;
 * - `.su-page` : pages de l'application (puces et alertes à angles droits, `.su-alert`) ;
 * - `v-defaults-provider` : contrôles du sélecteur de dates (AppDatePicker : boutons `text`, densité `comfortable`).
 *
 * Les cas interactifs affichent leur journal sous la scène (`value`) : état et événements émis, lus par
 * `visual/behavior/boutons.spec.ts`. Voir docs/runbooks/visual-bench.md.
 */
defineOptions({ name: 'BoutonsBench' });

import { reactive } from 'vue';
import { useI18n } from 'vue-i18n';
import { ArrowRightIcon, BellRingingIcon, Menu2Icon, XIcon } from 'vue-tabler-icons';
import { useVuetifyText } from '@/components/shared/locale-provider/useVuetifyText';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppBreadcrumb from '@/components/shared/breadcrumb/AppBreadcrumb.vue';
import AppChip from '@/components/shared/chip/AppChip.vue';
import { catalogAvatarSrc, DEFAULT_AVATAR_SRC } from '@/features/auth/profilePicture';
import UserPhotoAvatar from '@/features/friends/components/UserPhotoAvatar.vue';
import BenchCase from '../BenchCase.vue';
import AppAvatar from '@/components/shared/avatar/AppAvatar.vue';
import AppBadge from '@/components/shared/badge/AppBadge.vue';
import AppButton from '@/components/shared/button/AppButton.vue';
import AppDefaultsProvider from '@/components/shared/defaults-provider/AppDefaultsProvider.vue';
import AppDivider from '@/components/shared/divider/AppDivider.vue';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import AppImage from '@/components/shared/image/AppImage.vue';
import AppProgressCircular from '@/components/shared/progress/AppProgressCircular.vue';
import AppProgressLinear from '@/components/shared/progress/AppProgressLinear.vue';
import AppSpacer from '@/components/shared/spacer/AppSpacer.vue';

const { t } = useI18n();
const vuetifyT = useVuetifyText();

/* ── journaux : événements émis par chaque cas interactif, dans l'ordre ── */

const journal = reactive<Record<string, string[]>>({
    'btn--primaire': [],
    'btn--texte-petit': [],
    'btn--texte-petit-desactive': [],
    'btn--contour-grand': [],
    'btn--envoi-xl': [],
    'btn--envoi-xl-chargement': [],
    'btn--date-controles': [],
    'btn--public-envoi': [],
    'btn--auth-annuler': [],
    'app-chip--ami': [],
    'app-chip--fermable': [],
    'app-chip--fermable-controle': [],
    'app-alert--fermable': [],
    'app-alert--page-fermable': [],
    'app-alert--fermeture-auto': [],
    'app-alert--declenchee': []
});

function noter(id: string, evenement: string): void {
    journal[id].push(evenement);
}

/** Menu du site public (Header) : bouton « burger », état ouvert. */
const burger = reactive({ ouvert: false });
const burgerPublic = reactive({ ouvert: false });

/** AppChip contrôlé (`v-model:visible`). */
const chipControle = reactive({ visible: true });

/** Alerte affichée sur demande, refermée seule après `dismiss-ms` (comme `v-if="error"` + `@dismiss`). */
const alerteDeclenchee = reactive({ affichee: false });

/** Fil d'Ariane d'AppBreadcrumb (forme attendue par son gabarit : `text`, `disabled`, `href`). */
const BREADCRUMBS = [
    { text: 'Accueil', disabled: false, href: '#' },
    { text: 'Finances', disabled: false, href: '#' },
    { text: 'Comptes', disabled: true, href: '#' }
];

/** Dossier pour les proches (LegacyDossierView) : 5 parties remplies sur 11. */
const LEGACY_FILLED = 5;
const LEGACY_TOTAL = 11;
const LEGACY_PROGRESS = Math.round((LEGACY_FILLED / LEGACY_TOTAL) * 100);

/**
 * Lien externe des forfaits (Packages, `card.url`). Lié depuis le script : écrite en dur dans le gabarit, cette adresse
 * fait échouer `vue-tsc` (5.9.3) sur 24 lignes sans rapport plus bas dans le fichier (2026-12-20).
 */
const INFOMANIAK_URL = 'https://www.infomaniak.com/fr';
</script>

<template>
    <!--
        ── v-avatar et v-img ── en tête de section : une v-img sans `eager` ne charge son image qu'une fois à l'écran
        (IntersectionObserver) ; dans le premier écran, elle est chargée avant toute capture (settle attend les images).
    -->
    <!-- FriendListItem : avatar 46 px, image couvrante -->
    <BenchCase id="avatar--ami" :width="120">
        <AppAvatar size="46" class="mr-3" color="lightprimary">
            <AppImage :src="catalogAvatarSrc('/avatar/user-5')" width="46" height="46" cover eager alt="Marc Dubois" />
        </AppAvatar>
    </BenchCase>
    <!-- UserPhotoAvatar : partages d'un compte (36 px), auteur d'un relevé de solde (18 px). Deux photos distinctes : une même
         photo JPEG dessinée à 36 et 18 px faisait varier le rendu de la petite (décodage réduit partagé, ordre non déterministe). -->
    <BenchCase id="avatar--photo" :width="160">
        <div class="d-flex align-center ga-3">
            <UserPhotoAvatar
                photo-url="/avatar/user-3"
                user-public-id="usr-sofia-bernasconi"
                fallback-label="Sofia Bernasconi"
                :size="36"
            />
            <UserPhotoAvatar
                photo-url="/avatar/user-4"
                user-public-id="usr-sofia-bernasconi"
                fallback-label="Sofia Bernasconi"
                :size="18"
            />
        </div>
    </BenchCase>
    <!-- AvatarCatalogModal : choix d'un avatar (64 px) -->
    <BenchCase id="avatar--catalogue" :width="120">
        <AppAvatar size="64" color="lightprimary">
            <AppImage :src="catalogAvatarSrc('/avatar/user-8')" alt="/avatar/user-8" cover />
        </AppAvatar>
    </BenchCase>
    <!-- AvatarCatalogModal : photo agrandie (contenue, hauteur max 70vh) -->
    <BenchCase id="img--photo-agrandie">
        <div class="d-flex justify-center">
            <AppImage
                :src="DEFAULT_AVATAR_SRC"
                :alt="t('accounts.picture.alt')"
                max-width="100%"
                max-height="70vh"
                contain
                class="account-picture-lightbox-img"
            />
        </div>
    </BenchCase>

    <!-- ── v-btn, rendu Vuetify seul (pages d'erreur et de maintenance, connexion, cartes de forfaits) ── -->
    <BenchCase id="btn--primaire" :value="{ evenements: journal['btn--primaire'] }">
        <AppButton color="primary" @click="noter('btn--primaire', 'click')">Enregistrer</AppButton>
    </BenchCase>
    <BenchCase id="btn--plat">
        <AppButton flat>Annuler</AppButton>
    </BenchCase>
    <!-- Error.vue : retour à l'accueil par le routeur -->
    <BenchCase id="btn--plat-primaire-to">
        <AppButton flat color="primary" class="mb-4" to="/demo">{{ t('auth.pages.backHome') }}</AppButton>
    </BenchCase>
    <!-- Maintenance.vue : « Réessayer » (primaire) et « Retour à l'accueil » (sans couleur) -->
    <BenchCase id="btn--maintenance-paire" :width="420">
        <AppButton flat color="primary" class="mb-4 mr-2" to="/demo/finances/comptes">{{ t('common.retry') }}</AppButton>
        <AppButton flat class="mb-4" to="/demo">{{ t('auth.pages.backHome') }}</AppButton>
    </BenchCase>
    <!-- GoogleSignInButton / InfomaniakSignInButton : annuler la connexion -->
    <BenchCase id="btn--texte-petit" :value="{ evenements: journal['btn--texte-petit'] }">
        <AppButton class="ms-auto text-none" variant="text" size="small" color="primary" @click="noter('btn--texte-petit', 'click')">
            {{ t('common.cancel') }}
        </AppButton>
    </BenchCase>
    <BenchCase id="btn--texte-petit-desactive" :value="{ evenements: journal['btn--texte-petit-desactive'] }">
        <AppButton
            class="ms-auto text-none"
            variant="text"
            size="small"
            color="primary"
            disabled
            @click="noter('btn--texte-petit-desactive', 'click')"
        >
            {{ t('auth.google.desktopCancel') }}
        </AppButton>
    </BenchCase>
    <!-- formulaire de contact : message envoyé, en envoyer un autre -->
    <BenchCase id="btn--contour-grand" :value="{ evenements: journal['btn--contour-grand'] }">
        <AppButton color="primary" variant="outlined" size="large" class="text-none" @click="noter('btn--contour-grand', 'click')">
            Envoyer un autre message
        </AppButton>
    </BenchCase>
    <!-- formulaire de contact : envoi (type submit), puis envoi en cours -->
    <BenchCase id="btn--envoi-xl" :value="{ evenements: journal['btn--envoi-xl'] }">
        <AppButton type="submit" color="primary" size="x-large" flat class="text-none px-8" @click="noter('btn--envoi-xl', 'click')">
            Envoyer le message
        </AppButton>
    </BenchCase>
    <BenchCase id="btn--envoi-xl-chargement" :value="{ evenements: journal['btn--envoi-xl-chargement'] }">
        <AppButton
            type="submit"
            color="primary"
            size="x-large"
            flat
            class="text-none px-8"
            loading
            disabled
            @click="noter('btn--envoi-xl-chargement', 'click')"
        >
            Envoyer le message
        </AppButton>
    </BenchCase>
    <!-- site public, sans son enveloppe : liens d'appel (href), lien interne (to), téléchargement -->
    <BenchCase id="btn--plat-xl-href">
        <AppButton color="primary" size="x-large" flat class="text-none" href="/auth?tab=register">Créer mon compte</AppButton>
    </BenchCase>
    <BenchCase id="btn--contour-xl-to">
        <AppButton size="x-large" variant="outlined" class="text-none" to="/tarifs">Voir les tarifs</AppButton>
    </BenchCase>
    <BenchCase id="btn--contour-plat-xl-href">
        <AppButton variant="outlined" size="x-large" flat class="text-none" href="/demo">Essayer la démo</AppButton>
    </BenchCase>
    <BenchCase id="btn--blanc-xl-href">
        <div class="bg-primary pa-4">
            <AppButton color="white" size="x-large" flat class="text-none" href="/auth?tab=register">Créer mon compte</AppButton>
        </div>
    </BenchCase>
    <BenchCase id="btn--blanc-grand-href">
        <div class="bg-primary pa-4">
            <AppButton color="white" size="large" flat class="text-none" href="/demo/planning/impots">Voir le module Impôts</AppButton>
        </div>
    </BenchCase>
    <BenchCase id="btn--plat-arrondi-to" :width="400">
        <AppButton color="primary" variant="flat" rounded="md" size="large" class="mt-6" to="/fonctionnalites">
            Découvrir les fonctionnalités
        </AppButton>
    </BenchCase>
    <BenchCase id="btn--telechargement">
        <AppButton color="primary" size="large" class="px-6 text-none" flat href="/downloads/Spendup-Setup.exe" download>
            Télécharger pour Windows
        </AppButton>
    </BenchCase>
    <!-- barre d'annonce : petit bouton `.white-btn` sur fond primaire -->
    <BenchCase id="btn--annonce-petit">
        <div class="bg-primary py-2 px-4 d-flex ga-2 align-center">
            <AppButton class="white-btn" size="small" href="/auth?tab=register">Nouveau</AppButton>
            <p class="text-13 font-weight-medium mb-0">Spend.Up pour Windows est disponible.</p>
        </div>
    </BenchCase>
    <!-- en-tête du site public (≥ 960 px) : bouton d'inscription avec flèche -->
    <BenchCase id="btn--entete-inscription" :width="272">
        <AppButton class="header-cta d-md-flex d-none text-none h-43 px-5 flex-shrink-0" color="primary" flat href="/auth?tab=register">
            Créer un compte
            <ArrowRightIcon size="17" class="ms-2" />
        </AppButton>
    </BenchCase>
    <!-- en-tête : bouton du menu, icône seule (classes d'affichage du site public : voir btn--public-burger) -->
    <BenchCase id="btn--burger" :value="{ ouvert: burger.ouvert }">
        <AppButton
            variant="text"
            class="flex-shrink-0"
            icon
            :aria-label="burger.ouvert ? 'Fermer le menu' : 'Ouvrir le menu'"
            :aria-expanded="burger.ouvert"
            aria-controls="banc-menu-mobile"
            @click="burger.ouvert = !burger.ouvert"
        >
            <XIcon v-if="burger.ouvert" size="24" stroke-width="1.6" />
            <Menu2Icon v-else size="24" stroke-width="1.6" />
        </AppButton>
    </BenchCase>
    <!-- menu déroulant du site public : actions pleine largeur -->
    <BenchCase id="btn--bloc-menu">
        <div class="d-flex flex-column ga-3">
            <AppButton class="text-none" size="x-large" variant="outlined" block href="/demo">Démo</AppButton>
            <AppButton class="text-none" size="x-large" flat block href="/auth?tab=register">Créer un compte</AppButton>
            <AppButton class="text-none" size="x-large" variant="outlined" block href="/auth?tab=login">Se connecter</AppButton>
        </div>
    </BenchCase>
    <!-- navigation mobile du site public : connexion -->
    <BenchCase id="btn--bloc-primaire-ligne">
        <AppButton
            class="custom-hover-primary bg-primary d-flex w-100 text-white h-43 px-5 transform-none mt-2"
            flat
            href="/auth?tab=login"
        >
            <span class="text-white">Se connecter</span>
        </AppButton>
    </BenchCase>
    <!-- page Tarifs : offre mise en avant (pleine) et autre offre (contour sans couleur) -->
    <BenchCase id="btn--bloc-tarifs">
        <div class="d-flex flex-column ga-3">
            <AppButton color="primary" variant="flat" block class="plan-card__cta text-none" href="/auth?tab=register">Commencer</AppButton>
            <AppButton variant="outlined" block class="plan-card__cta text-none" href="/auth?tab=register">Commencer</AppButton>
        </div>
    </BenchCase>
    <!-- cartes de forfaits (Packages) : lien interne en contour, lien externe plein (nouvel onglet) -->
    <BenchCase id="btn--bloc-forfaits">
        <AppButton
            color="primary"
            size="large"
            class="mt-6 font-weight-medium text-none"
            variant="outlined"
            :flat="false"
            to="/contact"
            block
        >
            Nous contacter
        </AppButton>
        <AppButton
            color="primary"
            size="large"
            class="mt-6 font-weight-medium text-none"
            variant="flat"
            flat
            :href="INFOMANIAK_URL"
            target="_blank"
            rel="noopener noreferrer"
            block
        >
            Héberger chez Infomaniak
        </AppButton>
    </BenchCase>
    <!-- pages juridiques : liens de fin de page -->
    <BenchCase id="btn--legal-paire" :width="460">
        <div class="d-flex flex-wrap ga-3">
            <AppButton color="primary" flat class="text-none" to="/conditions-utilisation">Conditions d’utilisation</AppButton>
            <AppButton variant="outlined" color="primary" class="text-none" to="/">Retour au site</AppButton>
        </div>
    </BenchCase>
    <!-- AppDatePicker : contrôles mois et année (boutons texte, icônes seules, mois et année en texte + icône) ; v-spacer -->
    <BenchCase id="btn--date-controles" :value="{ evenements: journal['btn--date-controles'] }">
        <AppDefaultsProvider :defaults="{ VBtn: { density: 'comfortable', variant: 'text' } }">
            <div class="d-flex align-center">
                <div class="d-flex align-center">
                    <AppButton
                        icon="$prev"
                        :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.previousMonth')"
                        @click="noter('btn--date-controles', 'mois-precedent')"
                    />
                    <AppButton
                        density="default"
                        rounded
                        append-icon="$subgroup"
                        text="déc."
                        :aria-label="`${vuetifyT('$vuetify.datePicker.ariaLabel.selectMonth')}, déc.`"
                        @click="noter('btn--date-controles', 'mois')"
                    />
                    <AppButton
                        icon="$next"
                        :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.nextMonth')"
                        @click="noter('btn--date-controles', 'mois-suivant')"
                    />
                </div>
                <AppSpacer />
                <div class="d-flex align-center">
                    <AppButton
                        icon="$prev"
                        :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.previousYear')"
                        @click="noter('btn--date-controles', 'annee-precedente')"
                    />
                    <AppButton
                        density="default"
                        rounded
                        append-icon="$subgroup"
                        text="2026"
                        :aria-label="`${vuetifyT('$vuetify.datePicker.ariaLabel.selectYear')}, 2026`"
                        @click="noter('btn--date-controles', 'annee')"
                    />
                    <AppButton
                        icon="$next"
                        disabled
                        :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.nextYear')"
                        @click="noter('btn--date-controles', 'annee-suivante')"
                    />
                </div>
            </div>
        </AppDefaultsProvider>
    </BenchCase>

    <!-- ── v-btn sur le site public (.front-wraper, règles « Swiss ») ── -->
    <BenchCase id="btn--public-entete" :width="520">
        <div class="front-wraper" style="min-height: 0; padding: 6px">
            <div class="front-lp-header">
                <div class="header-actions ms-auto d-flex align-center ga-2">
                    <AppButton
                        class="header-login d-md-flex d-none text-none h-43 px-4 flex-shrink-0"
                        variant="text"
                        color="textPrimary"
                        href="/demo"
                    >
                        Démo
                    </AppButton>
                    <AppButton
                        class="header-login d-md-flex d-none text-none h-43 px-4 flex-shrink-0"
                        variant="text"
                        color="textPrimary"
                        href="/auth?tab=login"
                    >
                        Se connecter
                    </AppButton>
                    <AppButton
                        class="header-cta d-md-flex d-none text-none h-43 px-5 flex-shrink-0"
                        color="primary"
                        flat
                        href="/auth?tab=register"
                    >
                        Créer un compte
                        <ArrowRightIcon size="17" class="ms-2" />
                    </AppButton>
                </div>
            </div>
        </div>
    </BenchCase>
    <!-- en-tête du site public sous 1280 px : bouton du menu (masqué en grand écran, d-lg-none) -->
    <BenchCase id="btn--public-burger" :width="272" :value="{ ouvert: burgerPublic.ouvert }">
        <!-- Nom du site à gauche (en-tête public) : l'arbre ARIA reste non vide quand le bouton est masqué (dès lg). -->
        <div class="front-wraper d-flex align-center justify-space-between" style="min-height: 0; padding: 6px">
            <span class="font-weight-bold">Spend.Up</span>
            <AppButton
                variant="text"
                class="front-nav-burger d-lg-none flex-shrink-0"
                icon
                :aria-label="burgerPublic.ouvert ? 'Fermer le menu' : 'Ouvrir le menu'"
                :aria-expanded="burgerPublic.ouvert"
                aria-controls="banc-menu-public"
                @click="burgerPublic.ouvert = !burgerPublic.ouvert"
            >
                <XIcon v-if="burgerPublic.ouvert" size="24" stroke-width="1.6" />
                <Menu2Icon v-else size="24" stroke-width="1.6" />
            </AppButton>
        </div>
    </BenchCase>
    <BenchCase id="btn--public-appel" :width="420">
        <div class="front-wraper" style="min-height: 0; padding: 6px">
            <div class="d-flex flex-wrap ga-3">
                <AppButton color="primary" size="x-large" flat class="text-none" href="/auth?tab=register">Créer mon compte</AppButton>
                <AppButton variant="outlined" size="x-large" flat class="text-none" href="/demo">Essayer la démo</AppButton>
            </div>
        </div>
    </BenchCase>
    <BenchCase id="btn--public-contour-to">
        <div class="front-wraper" style="min-height: 0; padding: 6px">
            <AppButton size="x-large" variant="outlined" class="text-none" to="/tarifs">Voir les tarifs</AppButton>
        </div>
    </BenchCase>
    <BenchCase id="btn--public-blanc">
        <div class="front-wraper" style="min-height: 0; padding: 6px">
            <div class="bg-primary pa-4">
                <AppButton color="white" size="x-large" flat class="text-none" href="/auth?tab=register">Créer mon compte</AppButton>
            </div>
        </div>
    </BenchCase>
    <BenchCase id="btn--public-arrondi-to" :width="400">
        <div class="front-wraper" style="min-height: 0; padding: 6px">
            <AppButton color="primary" variant="flat" rounded="md" size="large" class="mt-6" to="/fonctionnalites">
                Découvrir les fonctionnalités
            </AppButton>
        </div>
    </BenchCase>
    <BenchCase id="btn--public-envoi" :value="{ evenements: journal['btn--public-envoi'] }">
        <div class="front-wraper" style="min-height: 0; padding: 6px">
            <AppButton
                type="submit"
                color="primary"
                size="x-large"
                flat
                class="text-none px-8"
                @click="noter('btn--public-envoi', 'click')"
            >
                Envoyer le message
            </AppButton>
        </div>
    </BenchCase>
    <BenchCase id="btn--public-envoi-chargement">
        <div class="front-wraper" style="min-height: 0; padding: 6px">
            <AppButton type="submit" color="primary" size="x-large" flat class="text-none px-8" loading disabled
                >Envoyer le message</AppButton
            >
        </div>
    </BenchCase>
    <BenchCase id="btn--public-contour-grand">
        <div class="front-wraper" style="min-height: 0; padding: 6px">
            <AppButton color="primary" variant="outlined" size="large" class="text-none">Envoyer un autre message</AppButton>
        </div>
    </BenchCase>
    <BenchCase id="btn--public-legal" :width="460">
        <div class="front-wraper" style="min-height: 0; padding: 6px">
            <div class="d-flex flex-wrap ga-3">
                <AppButton color="primary" flat class="text-none" to="/conditions-utilisation">Conditions d’utilisation</AppButton>
                <AppButton variant="outlined" color="primary" class="text-none" to="/">Retour au site</AppButton>
            </div>
        </div>
    </BenchCase>
    <BenchCase id="btn--public-bloc-menu">
        <div class="front-wraper" style="min-height: 0; padding: 6px">
            <div class="d-flex flex-column ga-3">
                <AppButton class="text-none" size="x-large" variant="outlined" block href="/demo">Démo</AppButton>
                <AppButton class="text-none" size="x-large" flat block href="/auth?tab=register">Créer un compte</AppButton>
            </div>
        </div>
    </BenchCase>
    <!-- authentification (AuthShell) : annuler la connexion Google / Infomaniak -->
    <BenchCase id="btn--auth-annuler" :value="{ evenements: journal['btn--auth-annuler'] }">
        <div class="front-wraper auth-shell" style="min-height: 0; padding: 6px">
            <div class="d-flex align-center ga-3 pa-3 rounded" role="status" aria-live="polite">
                <AppProgressCircular indeterminate size="22" width="2" color="primary" />
                <span class="text-body-2">Terminez la connexion dans votre navigateur…</span>
                <AppButton
                    class="ms-auto text-none"
                    variant="text"
                    size="small"
                    color="primary"
                    @click="noter('btn--auth-annuler', 'click')"
                >
                    {{ t('auth.google.desktopCancel') }}
                </AppButton>
            </div>
        </div>
    </BenchCase>

    <!-- ── v-chip ── -->
    <!-- page À propos / fonctionnalités : étiquette de section -->
    <BenchCase id="chip--tonal-arrondi">
        <AppChip color="primary" variant="tonal" rounded="md" class="mb-4 font-weight-semibold text-14">Nature du projet</AppChip>
    </BenchCase>
    <BenchCase id="chip--public-tonal">
        <div class="front-wraper" style="min-height: 0; padding: 6px">
            <AppChip color="primary" variant="tonal" rounded="md" class="mb-4 font-weight-semibold text-14">Nature du projet</AppChip>
        </div>
    </BenchCase>
    <!-- navigation du site public : pastille « New » d'une entrée -->
    <BenchCase id="chip--petit-label">
        <AppChip rounded="md" class="font-weight-semibold h-23" color="primary" size="small" label> New </AppChip>
    </BenchCase>
    <!-- cartes de forfaits : titre + pastille (remontée de 16 px dès 600 px) -->
    <BenchCase id="chip--petit-forfait" :width="272">
        <div class="d-flex ga-2 align-center flex-wrap pt-4">
            <h4 class="text-20 textPrimary mb-4">Standard</h4>
            <AppChip size="small" class="mt-sm-n4 font-weight-bold" rounded="md" color="primary">Populaire</AppChip>
        </div>
    </BenchCase>
    <!-- AppBaseTabs : compteur d'un onglet (tonal neutre, plein primaire) -->
    <BenchCase id="chip--onglet-compteurs">
        <div class="d-flex ga-2 align-center">
            <AppChip class="app-base-tabs__chip" size="x-small" variant="tonal">3</AppChip>
            <AppChip class="app-base-tabs__chip" color="primary" size="x-small" variant="flat">12</AppChip>
        </div>
    </BenchCase>
    <!-- TaxHelpTip : texte d'aide d'une case (contenu de l'infobulle) -->
    <BenchCase id="chip--aide-impots">
        <AppChip class="tax-help__chip" color="primary" variant="flat" label>Montant net du certificat de salaire, chiffre 11.</AppChip>
    </BenchCase>
    <!-- FriendLiveChips : notification d'un ami (cliquable, fermable, photo), dans une page -->
    <BenchCase id="app-chip--ami" :width="420" :value="{ evenements: journal['app-chip--ami'] }">
        <div class="su-page">
            <AppChip
                class="text-body-2 friend-live-chips__chip"
                color="primary"
                variant="outlined"
                closable
                @click="noter('app-chip--ami', 'click')"
                @click:close="noter('app-chip--ami', 'click:close')"
                @update:visible="(visible: boolean) => noter('app-chip--ami', `update:visible ${visible}`)"
                @dismiss="noter('app-chip--ami', 'dismiss')"
            >
                <UserPhotoAvatar start photo-url="/avatar/user-2" fallback-label="Léa Rochat" :size="24" />
                Léa Rochat a accepté votre invitation
            </AppChip>
        </div>
    </BenchCase>
    <!-- vitrine des composants : puce de statut, puce fermable (non contrôlée, puis contrôlée par v-model:visible) -->
    <BenchCase id="app-chip--tonal-succes">
        <AppChip color="success" variant="tonal">Synchronisé</AppChip>
    </BenchCase>
    <BenchCase id="app-chip--fermable" :value="{ evenements: journal['app-chip--fermable'] }">
        <AppChip
            closable
            @click:close="noter('app-chip--fermable', 'click:close')"
            @update:visible="(visible: boolean) => noter('app-chip--fermable', `update:visible ${visible}`)"
            @dismiss="noter('app-chip--fermable', 'dismiss')"
        >
            Loisirs
        </AppChip>
    </BenchCase>
    <BenchCase
        id="app-chip--fermable-controle"
        :value="{ visible: chipControle.visible, evenements: journal['app-chip--fermable-controle'] }"
    >
        <div class="d-flex align-center ga-2">
            <AppChip
                v-model:visible="chipControle.visible"
                closable
                @click:close="noter('app-chip--fermable-controle', 'click:close')"
                @update:visible="(visible: boolean) => noter('app-chip--fermable-controle', `update:visible ${visible}`)"
                @dismiss="noter('app-chip--fermable-controle', 'dismiss')"
            >
                Compte joint
            </AppChip>
            <AppButton
                v-if="!chipControle.visible"
                variant="text"
                size="small"
                color="primary"
                class="text-none"
                @click="chipControle.visible = true"
            >
                Réafficher le filtre
            </AppButton>
        </div>
    </BenchCase>

    <!-- ── v-badge : cloche des notifications (NotificationDD) ── -->
    <BenchCase id="badge--notifications" :width="120">
        <button type="button" class="su-orb" :aria-label="`${t('header.notifications.title')}, 3 non lues`">
            <AppBadge class="header-notif-badge" :content="3" :model-value="true">
                <BellRingingIcon stroke-width="1.5" :size="20" />
            </AppBadge>
        </button>
    </BenchCase>
    <BenchCase id="badge--notifications-nombreuses" :width="120">
        <button type="button" class="su-orb" :aria-label="`${t('header.notifications.title')}, 128 non lues`">
            <AppBadge class="header-notif-badge" :content="128" :model-value="true">
                <BellRingingIcon stroke-width="1.5" :size="20" />
            </AppBadge>
        </button>
    </BenchCase>
    <BenchCase id="badge--aucune" :width="120">
        <button type="button" class="su-orb" :aria-label="t('header.notifications.title')">
            <AppBadge class="header-notif-badge" :content="undefined" :model-value="false">
                <BellRingingIcon stroke-width="1.5" :size="20" />
            </AppBadge>
        </button>
    </BenchCase>

    <!-- ── v-icon : icônes des alertes (AppAlert, classe text-24) ── -->
    <BenchCase id="icon--alertes" :width="200">
        <!-- Icônes masquées (aria-hidden) : chacune suivie de son libellé, l'arbre ARIA de la scène n'est pas vide. -->
        <div class="d-flex flex-column ga-2">
            <span class="d-flex align-center ga-2"><AppIcon class="text-24" icon="$error" />Erreur</span>
            <span class="d-flex align-center ga-2"><AppIcon class="text-24" icon="$warning" />Avertissement</span>
            <span class="d-flex align-center ga-2"><AppIcon class="text-24" icon="$info" />Information</span>
            <span class="d-flex align-center ga-2"><AppIcon class="text-24" icon="$success" />Succès</span>
        </div>
    </BenchCase>

    <!-- ── v-divider et v-spacer ── -->
    <!-- pages juridiques, cartes de forfaits : séparateur entre deux blocs -->
    <BenchCase id="divider--sections">
        <p class="mb-0">Article 4 — Données conservées</p>
        <AppDivider class="my-8" />
        <p class="mb-0">Article 5 — Droit d’accès</p>
    </BenchCase>
    <!-- page À propos : séparateur atténué dans une carte -->
    <BenchCase id="divider--attenue">
        <p class="mb-0 px-3">Un projet indépendant</p>
        <AppDivider class="mx-3 border-opacity-25" />
        <p class="mb-0 px-3">Hébergé en Suisse</p>
    </BenchCase>
    <!-- AppModalBase, AppConfirmationModal : séparateur dans une colonne flexible -->
    <BenchCase id="divider--colonne-flexible">
        <div class="d-flex flex-column" style="height: 120px">
            <p class="mb-2">Modifier le compte</p>
            <AppDivider class="flex-grow-0" />
            <p class="flex-grow-1 mt-2 mb-0">Contenu de la fenêtre</p>
            <AppDivider class="flex-grow-0" />
            <p class="mt-2 mb-0">Pied de la fenêtre</p>
        </div>
    </BenchCase>
    <BenchCase id="spacer--ligne">
        <div class="d-flex align-center">
            <span>Décembre 2026</span>
            <AppSpacer />
            <span>12 opérations</span>
        </div>
    </BenchCase>

    <!-- ── v-progress-linear et v-progress-circular ── -->
    <!-- AccountDetail : rechargement du détail (barre fine indéterminée) -->
    <BenchCase id="progress-linear--indeterminee">
        <AppProgressLinear indeterminate color="primary" class="mb-3 flex-shrink-0" height="2" />
    </BenchCase>
    <!-- LegacyDossierView : avancement du dossier -->
    <BenchCase id="progress-linear--valeur">
        <AppProgressLinear
            :model-value="LEGACY_PROGRESS"
            color="primary"
            height="6"
            rounded
            :aria-label="t('legacyPage.summary.completeness', { filled: LEGACY_FILLED, total: LEGACY_TOTAL })"
        />
    </BenchCase>
    <BenchCase id="progress-linear--vide">
        <AppProgressLinear
            :model-value="0"
            color="primary"
            height="6"
            rounded
            :aria-label="t('legacyPage.summary.completeness', { filled: 0, total: LEGACY_TOTAL })"
        />
    </BenchCase>
    <BenchCase id="progress-linear--complete">
        <AppProgressLinear
            :model-value="100"
            color="primary"
            height="6"
            rounded
            :aria-label="t('legacyPage.summary.completeness', { filled: LEGACY_TOTAL, total: LEGACY_TOTAL })"
        />
    </BenchCase>
    <!-- GoogleSignInButton : attente du navigateur -->
    <BenchCase id="progress-circular--indeterminee" :width="120">
        <AppProgressCircular indeterminate size="22" width="2" color="primary" />
    </BenchCase>

    <!-- ── AppAlert (v-alert tonal) ── -->
    <BenchCase id="app-alert--erreur">
        <AppAlert type="error" class="mt-3">Identifiants incorrects. Vérifiez votre adresse e-mail et votre mot de passe.</AppAlert>
    </BenchCase>
    <BenchCase id="app-alert--avertissement">
        <AppAlert type="warning" class="mb-2">12 lignes n’ont pas de catégorie : elles seront importées sans catégorie.</AppAlert>
    </BenchCase>
    <BenchCase id="app-alert--info">
        <AppAlert type="info" class="mb-4">Un e-mail de confirmation vous a été envoyé.</AppAlert>
    </BenchCase>
    <BenchCase id="app-alert--succes">
        <AppAlert type="success" class="mt-3">Votre mot de passe a été modifié.</AppAlert>
    </BenchCase>
    <!-- LegacyDisclaimer : rôle note, titre en gras + texte long -->
    <BenchCase id="app-alert--note-titre" :width="480">
        <AppAlert type="info" class="legacy-disclaimer" data-test="legacy-disclaimer" role="note">
            <strong class="legacy-disclaimer__title">{{ t('legacyPage.disclaimer.title') }}</strong>
            <span class="legacy-disclaimer__text">{{ t('legacyPage.disclaimer.text') }}</span>
        </AppAlert>
    </BenchCase>
    <!-- modales : erreur fermable (147 usages : closable + @dismiss) -->
    <BenchCase id="app-alert--fermable" :value="{ evenements: journal['app-alert--fermable'] }">
        <AppAlert
            type="error"
            class="mb-4"
            closable
            @update:model-value="(visible: boolean) => noter('app-alert--fermable', `update:modelValue ${visible}`)"
            @dismiss="noter('app-alert--fermable', 'dismiss')"
        >
            Le compte n’a pas pu être enregistré.
        </AppAlert>
    </BenchCase>
    <!-- pages : erreur fermable `.su-alert` + lien « Réessayer » (AssetDetail, BudgetDetail…) -->
    <BenchCase id="app-alert--page-fermable" :width="420" :value="{ evenements: journal['app-alert--page-fermable'] }">
        <div class="su-page">
            <AppAlert
                type="error"
                class="su-alert"
                closable
                @update:model-value="(visible: boolean) => noter('app-alert--page-fermable', `update:modelValue ${visible}`)"
                @dismiss="noter('app-alert--page-fermable', 'dismiss')"
            >
                Impossible de charger le bien.
                <button type="button" class="su-link" @click="noter('app-alert--page-fermable', 'reessayer')">
                    {{ t('common.retry') }}
                </button>
            </AppAlert>
        </div>
    </BenchCase>
    <!--
        fermeture automatique (`dismiss-ms`, 11 usages) : barre de progression en bas, puis fermeture. Visibilité contrôlée
        et gardée par le parent : l'alerte reste affichée, barre remplie (état final stable, capturable).
    -->
    <BenchCase id="app-alert--fermeture-auto" :value="{ evenements: journal['app-alert--fermeture-auto'] }">
        <AppAlert
            type="error"
            class="su-alert"
            closable
            :dismiss-ms="3000"
            :model-value="true"
            @update:model-value="(visible: boolean) => noter('app-alert--fermeture-auto', `update:modelValue ${visible}`)"
            @dismiss="noter('app-alert--fermeture-auto', 'dismiss')"
        >
            L’invitation n’a pas pu être envoyée.
        </AppAlert>
    </BenchCase>
    <!-- comme dans l'application (`v-if="error"` + `@dismiss="error = null"`) : affichée sur demande, retirée après 3 s -->
    <BenchCase id="app-alert--declenchee" :value="{ affichee: alerteDeclenchee.affichee, evenements: journal['app-alert--declenchee'] }">
        <AppButton variant="text" size="small" color="primary" class="text-none mb-2" @click="alerteDeclenchee.affichee = true">
            Envoyer l’invitation
        </AppButton>
        <AppAlert
            v-if="alerteDeclenchee.affichee"
            type="error"
            class="mb-3"
            closable
            :dismiss-ms="3000"
            @update:model-value="(visible: boolean) => noter('app-alert--declenchee', `update:modelValue ${visible}`)"
            @dismiss="
                noter('app-alert--declenchee', 'dismiss');
                alerteDeclenchee.affichee = false;
            "
        >
            L’invitation n’a pas pu être envoyée.
        </AppAlert>
    </BenchCase>

    <!-- ── v-breadcrumbs (AppBreadcrumb, gabarit d'origine : aucun usage dans l'application aujourd'hui) ── -->
    <BenchCase id="base-breadcrumb--page" :width="960">
        <AppBreadcrumb title="Comptes" :breadcrumbs="BREADCRUMBS" />
    </BenchCase>
    <BenchCase id="base-breadcrumb--etroit" :width="272">
        <AppBreadcrumb title="Comptes" :breadcrumbs="BREADCRUMBS" />
    </BenchCase>
</template>
