<script setup lang="ts">
/**
 * Page publique « Protection des données » (`/protection-des-donnees`).
 * Les affirmations sur le chiffrement suivent la grille « Communication » du document de suivi
 * de la confidentialité (kDrive, feature-data-confidentiality.md §9) : ne rien promettre de plus.
 */
import { LockIcon, MapPinIcon, ScaleIcon, ShieldLockIcon } from 'vue-tabler-icons';
import AnnounceBar from '@/components/frontpages/layout/AnnounceBar.vue';
import Header from '@/components/frontpages/layout/Header.vue';
import Footer from '@/components/frontpages/layout/Footer.vue';
import LegalToc from '@/components/frontpages/legal/LegalToc.vue';
import LegalLanguageNotice from '@/components/frontpages/legal/LegalLanguageNotice.vue';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import { LEGAL_LAST_UPDATE, LEGAL_OPERATOR } from '@/components/frontpages/legal/legal-operator';
import { isPricingPageEnabled } from '@/utils/helpers/pricing-helpers';
import { isLegalNoticePageEnabled } from '@/utils/helpers/legal-notice-helpers';
import AppButton from '@/components/shared/button/AppButton.vue';
import AppContainer from '@/components/shared/grid/AppContainer.vue';
import AppDivider from '@/components/shared/divider/AppDivider.vue';

const showPricing = isPricingPageEnabled();
const showLegalNotice = isLegalNoticePageEnabled();
const operator = LEGAL_OPERATOR;
</script>

<template>
    <div class="front-wraper legal-page">
        <AnnounceBar />
        <Header />

        <section class="legal-hero">
            <AppContainer class="max-width-1218">
                <div class="legal-hero__icon"><LockIcon size="30" stroke-width="1.5" /></div>
                <span class="legal-kicker">Vos données, vos droits</span>
                <LegalLanguageNotice />
                <h1 class="textPrimary">Protection des données</h1>
                <p class="text-medium-emphasis">
                    Ce que Spend.Up conserve, où vos données sont hébergées, comment elles sont chiffrées et ce que vous pouvez en faire.
                </p>
                <div class="legal-hero__meta">
                    <span><MapPinIcon size="16" /> Hébergé en Suisse</span>
                    <span><ShieldLockIcon size="16" /> Chiffré dans votre navigateur</span>
                    <span><ScaleIcon size="16" /> Loi suisse (nLPD)</span>
                </div>
            </AppContainer>
        </section>

        <div class="legal-main">
            <AppContainer class="max-width-1218 data-protection-body">
                <LegalToc />
                <div class="legal-intro">
                    <strong>En bref</strong>
                    <p>
                        Spend.Up ne se connecte jamais à votre banque et ne vend jamais vos données. Elles sont hébergées en Suisse, chez
                        Infomaniak, et chiffrées sur nos serveurs. Vos informations les plus sensibles sont en plus chiffrées dans votre
                        navigateur : personne d’autre que vous ne peut les lire, pas même nous.
                    </p>
                </div>

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">1. Responsable du traitement</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Le responsable du traitement est l’éditeur de Spend.Up : {{ operator.name }} ({{ operator.country }}). Pour toute
                        question sur vos données, écrivez à <a :href="`mailto:${operator.email}`">{{ operator.email }}</a> ou depuis la page
                        <RouterLink to="/contact">Contact</RouterLink>.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0">
                        Cette page explique comment vos données personnelles sont collectées, utilisées, protégées et conservées. Nous les
                        traitons conformément à la loi fédérale sur la protection des données (nLPD) et, lorsqu’il s’applique, au Règlement
                        général sur la protection des données (RGPD).<template v-if="showLegalNotice">
                            Voir aussi les <RouterLink to="/mentions-legales">Mentions légales</RouterLink>.</template
                        >
                    </p>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">2. Données traitées</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-6">
                        Spend.Up n’a aucun accès à vos comptes bancaires. Tout ce qui se trouve dans votre espace, vous l’avez saisi ou
                        importé vous-même.
                    </p>

                    <h3 class="text-subtitle-1 font-weight-bold textPrimary mb-3">Votre compte</h3>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-6">
                        <li class="mb-2">Nom, prénom, nom d’utilisateur et adresse e-mail</li>
                        <li class="mb-2">Photo de profil, si vous en ajoutez une</li>
                        <li class="mb-2">Préférences d’affichage, de langue et de notifications</li>
                    </ul>

                    <h3 class="text-subtitle-1 font-weight-bold textPrimary mb-3">Votre authentification</h3>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-6">
                        <li class="mb-2">Mot de passe, conservé uniquement sous forme hachée</li>
                        <li class="mb-2">Réglages de la vérification en deux étapes</li>
                        <li class="mb-2">Sessions actives et appareils connectés</li>
                    </ul>

                    <h3 class="text-subtitle-1 font-weight-bold textPrimary mb-3">Vos finances</h3>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-6">
                        <li class="mb-2">Comptes, transactions, catégories, étiquettes et budgets</li>
                        <li class="mb-2">Paiements récurrents, abonnements et objectifs d’épargne</li>
                        <li class="mb-2">
                            Contrats : fournisseur, numéro de contrat ou de police, dates, préavis, résiliation et documents. La lettre de
                            résiliation est préparée sur votre appareil ; ni elle ni les adresses que vous y saisissez ne sont enregistrées
                        </li>
                        <li class="mb-2">
                            Projections : les scénarios de solde que vous construisez (solde de départ saisi ou relevé sur les comptes que
                            vous choisissez, lignes saisies ou reprises de vos paiements récurrents) ; elles ne sont partagées avec personne
                        </li>
                        <li class="mb-2">Patrimoine : biens immobiliers, véhicules, placements, cryptomonnaies et objets de valeur</li>
                        <li class="mb-2">Dettes, prêts entre particuliers et dépenses partagées</li>
                        <li class="mb-2">Tiers que vous enregistrez, avec leurs coordonnées</li>
                        <li class="mb-2">Documents PDF, photos de justificatifs et relevés que vous importez</li>
                        <li class="mb-2">
                            D’un relevé bancaire importé : la référence que votre banque donne à chaque opération, pour ne pas la compter
                            deux fois, et l’IBAN de la personne ou de l’entreprise payée, dans la fiche du tiers créé à cette occasion
                            (jamais si vous utilisez le Coffre)
                        </li>
                    </ul>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-6">
                        Une photo de justificatif est réduite sur votre appareil avant l’envoi, ce qui retire ses métadonnées, position GPS
                        comprise. La lecture d’un document se fait aussi sur votre appareil : photo de ticket (montant et date), facture,
                        police d’assurance, décompte de prestations, certificat de salaire ou de prévoyance, document fiscal, relevé de
                        compte, de carte ou de portefeuille, contrat de prêt ou hypothécaire, avis d’exécution, bail ou avis de hausse de
                        loyer. Ni la photo ni le document ne sont envoyés à personne pour cela. D’un relevé en PDF, seules les opérations
                        lues, que vous revoyez avant de valider, sont envoyées : le PDF lui-même ne l’est pas. De même, le fichier Excel ou
                        CSV dont vous reprenez vos données (comptes, catégories, budgets…) est lu sur votre appareil : seules les lignes que
                        vous validez sont envoyées. Pour reconnaître un document déposé et le retrouver par un mot qu’il contient, son texte
                        est lu et gardé sur votre appareil seulement : jamais envoyé, chiffré s’il vient de votre Coffre, effacé avec le
                        document et à la déconnexion. Une page photographiée avec la caméra pour être lue est redressée sur votre appareil
                        et n’est gardée que si vous l’ajoutez vous-même à vos documents. Dans l’app de bureau, la lecture peut passer par la
                        reconnaissance de texte du système d’exploitation, qui travaille elle aussi sur l’appareil.
                    </p>

                    <h3 class="text-subtitle-1 font-weight-bold textPrimary mb-3">Les personnes que vous mentionnez</h3>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-6">
                        Vos tiers, les membres de votre foyer ou les personnes avec qui vous partagez une dépense peuvent figurer dans vos
                        données. Vous les saisissez sous votre responsabilité, pour votre propre usage. Spend.Up ne contacte jamais ces
                        personnes, sauf celles que vous invitez vous-même à rejoindre l’application ou à un événement de votre calendrier.
                        Une personne sans compte invitée à un événement reçoit un e-mail d’invitation (le fichier de l’événement et un lien
                        pour répondre, aussi au sondage de dates s’il y en a un), puis un e-mail seulement si l’événement change ou est
                        annulé ; son adresse et ses réponses ne servent qu’à cette invitation et disparaissent quand vous la retirez,
                        annulez l’événement ou effacez votre compte.
                    </p>

                    <h3 class="text-subtitle-1 font-weight-bold textPrimary mb-3">Vos relations dans Spend.Up</h3>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-6">
                        <li class="mb-2">Liste d’amis, demandes envoyées et reçues, utilisateurs bloqués</li>
                        <li class="mb-2">Ressources que vous choisissez de partager, et avec qui</li>
                        <li class="mb-2">
                            Échanges avec un ami ou un membre de votre foyer : ce que vous vous envoyez (un fichier, une fiche tiers, un
                            modèle de catégories, de budget ou d’import, des règles de catégorisation, des tags, une charge récurrente, un
                            objectif d’épargne, un modèle de contrat, une dépense à partager, le résultat d’un outil), une note courte
                            facultative, les rappels et remboursements déclarés d’une dette, et les accusés de lecture
                        </li>
                        <li class="mb-2">
                            Proches de confiance de votre dossier pour vos proches : l’adresse e-mail que vous saisissez pour les inviter
                            (effacée dès qu’ils acceptent), leur lien avec vous et les réglages que vous choisissez pour eux. Votre Coffre
                            crée aussi une clé personnelle : sa partie publique est conservée en clair pour que vos proches puissent vous
                            confier un accès, sa partie privée est chiffrée par la clé du Coffre.
                        </li>
                    </ul>

                    <h3 class="text-subtitle-1 font-weight-bold textPrimary mb-3">Données techniques</h3>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-0">
                        <li class="mb-2">Adresse IP, type d’appareil et de navigateur</li>
                        <li class="mb-2">Dates et heures de connexion</li>
                        <li class="mb-2">
                            Date de votre dernière activité (connexion ou session renouvelée, notée au plus une fois par jour), utilisée
                            seulement par l’option d’inactivité de votre dossier pour vos proches
                        </li>
                        <li class="mb-2">Événements de sécurité liés à votre compte</li>
                    </ul>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">3. Hébergement en Suisse</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Vos données sont hébergées en Suisse par Infomaniak, un hébergeur indépendant fondé à Genève. Cela concerne :
                    </p>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-4">
                        <li class="mb-2">Le serveur de l’application et sa base de données</li>
                        <li class="mb-2">Vos documents PDF, vos photos de justificatifs et vos imports</li>
                        <li class="mb-2">Les sauvegardes</li>
                        <li class="mb-2">Les e-mails que nous vous envoyons</li>
                        <li class="mb-2">Le site et les fichiers de l’interface, polices comprises</li>
                    </ul>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0">
                        La seule exception est la connexion avec Google, si vous la choisissez (voir la section 7).
                    </p>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">4. Chiffrement</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-6">
                        Vos données sont protégées par plusieurs couches de chiffrement, de votre appareil jusqu’aux sauvegardes.
                    </p>

                    <h3 class="text-subtitle-1 font-weight-bold textPrimary mb-3">Pendant le transfert</h3>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-6">
                        Tous les échanges entre votre appareil et nos serveurs passent par une connexion HTTPS chiffrée.
                    </p>

                    <h3 class="text-subtitle-1 font-weight-bold textPrimary mb-3">Sur nos serveurs</h3>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-4">
                        <li class="mb-2">La base de données est entièrement chiffrée au repos, sur le disque.</li>
                        <li class="mb-2">Vos documents sont stockés dans un espace privé, chiffré au repos par notre hébergeur suisse.</li>
                        <li class="mb-2">
                            Les sauvegardes sont chiffrées chaque nuit, avant de quitter le serveur. Leur clé de déchiffrement est conservée
                            hors du serveur.
                        </li>
                    </ul>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-6">
                        Ce chiffrement protège vos données si un disque ou une sauvegarde venait à être copié ou dérobé. Comme ses clés sont
                        sur nos serveurs, il ne suffit pas, à lui seul, à rendre vos données illisibles pour nous. C’est le rôle du Coffre.
                    </p>

                    <h3 class="text-subtitle-1 font-weight-bold textPrimary mb-3">Dans votre navigateur : le Coffre</h3>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Le Coffre chiffre vos informations les plus sensibles directement dans votre navigateur, avant tout envoi. Il est
                        créé automatiquement à l’inscription, sans réglage à faire.
                    </p>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-4">
                        <li class="mb-2">Une clé AES-256 est générée sur votre appareil.</li>
                        <li class="mb-2">
                            Cette clé est elle-même protégée par une clé dérivée de votre mot de passe (PBKDF2-SHA-256, 600 000 itérations).
                        </li>
                        <li class="mb-2">
                            Nos serveurs ne conservent qu’une version protégée de la clé, qu’ils ne peuvent pas ouvrir. Ni votre mot de
                            passe ni la clé ne leur parviennent en clair.
                        </li>
                    </ul>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-2">Le Coffre chiffre, pour tous les comptes :</p>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-4">
                        <li class="mb-2">Les IBAN et numéros de compte</li>
                        <li class="mb-2">Les plaques d’immatriculation et numéros de châssis</li>
                        <li class="mb-2">Les adresses de portefeuilles crypto et les numéros de série</li>
                    </ul>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-2">
                        {{ showPricing ? 'Et en plus, selon votre offre :' : 'Il peut aussi chiffrer, selon votre compte :' }}
                    </p>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-4">
                        <li class="mb-2">Vos notes et descriptions</li>
                        <li class="mb-2">Les adresses de vos biens immobiliers et le lieu de rangement de vos objets de valeur</li>
                        <li class="mb-2">Les noms et coordonnées de vos tiers, numéros de TVA et IDE compris</li>
                        <li class="mb-2">Vos documents PDF et vos photos de justificatifs, contenu et nom du fichier</li>
                        <li class="mb-2">
                            Le contenu de votre dossier pour vos proches : il est chiffré sur votre appareil avec sa propre clé, elle-même
                            protégée par la clé du Coffre, et nous ne pouvons pas le lire. Cela vaut aussi pour la copie datée des données
                            de votre compte que vous choisissez d’y reprendre.
                        </li>
                    </ul>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Les montants, dates, libellés et catégories ne sont pas chiffrés par le Coffre : ils servent aux calculs, aux
                        budgets et aux alertes. Ils restent protégés par le chiffrement de nos serveurs.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Votre foyer est l’exception. Un compte, un tiers ou un bien que vous mettez en commun, un fichier du dossier du
                        foyer et une déclaration d’impôts commune se lisent à plusieurs : leurs champs ne sont pas chiffrés par le Coffre.
                        Il en va de même, nom et contenu, des fichiers joints à un élément du foyer : bien, tiers, récurrence, crédit ou
                        opération d’un compte commun, et des pièces d’une déclaration d’impôts commune, par exemple un certificat de
                        salaire. Les membres du foyer les lisent (pour la déclaration commune, seulement les deux adultes concernés), et ils
                        restent protégés par le chiffrement de nos serveurs, dont nous détenons les clés.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Un compte que vous mettez en commun, ou un fichier de votre Coffre que vous joignez à un élément du foyer ou à une
                        déclaration commune, est déchiffré sur votre appareil au moment où vous le demandez. Les fichiers joints aux
                        opérations de ce compte le sont aussitôt après, ou à la prochaine ouverture du Coffre de la personne qui les a
                        ajoutés. Un fichier ainsi déchiffré le reste, même si vous le détachez ensuite. Vos éléments personnels, eux,
                        restent chiffrés par le Coffre.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-6">
                        Si vous vous connectez uniquement avec Google, le Coffre s’active dès que vous définissez une phrase de Coffre ou un
                        mot de passe, dans Paramètres, Sécurité. Les champs du Coffre ne sont jamais partagés avec vos amis.
                    </p>

                    <h3 class="text-subtitle-1 font-weight-bold textPrimary mb-3">Code de récupération</h3>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Dans Paramètres, Sécurité, vous pouvez générer un code de récupération. Il est affiché une seule fois : conservez-le
                        en lieu sûr. En cas d’oubli du mot de passe, il permet de rouvrir votre Coffre.
                    </p>
                    <AppAlert type="warning" class="text-body-2 mb-0">
                        Sans code de récupération, un mot de passe oublié rend les champs du Coffre définitivement illisibles. Nous ne
                        pouvons pas les récupérer à votre place. Votre compte, vos montants et vos libellés, eux, sont conservés.
                    </AppAlert>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">5. Qui peut accéder à vos données</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Personne ne consulte vos données au quotidien. Notre console d’administration affiche des statistiques globales et
                        la liste des comptes : nom d’utilisateur, adresse e-mail, état, dernière activité, nombre d’éléments enregistrés et
                        espace occupé. Elle ne montre jamais leur contenu : ni montant, ni libellé, ni document. Chaque affichage de cette
                        liste est journalisé.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Si un compte est compromis ou utilisé de façon abusive, nous pouvons déconnecter ses appareils ou le verrouiller.
                        Vous en êtes prévenu par e-mail, avec la raison.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Un accès technique à votre espace reste exceptionnel, par exemple pour répondre à une demande d’assistance. Il suit
                        une procédure stricte :
                    </p>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-4">
                        <li class="mb-2">Il est limité dans le temps et se fait en lecture seule.</li>
                        <li class="mb-2">Sa raison est enregistrée et chaque action est journalisée.</li>
                        <li class="mb-2">Vous êtes prévenu par e-mail avant que la moindre donnée ne s’affiche.</li>
                        <li class="mb-2">Les champs chiffrés par le Coffre restent illisibles, même pendant cet accès.</li>
                    </ul>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0">
                        Vous retrouvez chaque accès dans Paramètres, Sécurité, Accès techniques. Le registre de transparence, au même
                        endroit, publie aussi les visites de la console d’administration.
                    </p>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">6. Finalités et bases légales</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">Vos données servent uniquement à :</p>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-4">
                        <li class="mb-2">Fournir les fonctionnalités de Spend.Up et gérer votre compte</li>
                        <li class="mb-2">Calculer vos soldes, budgets, statistiques et alertes</li>
                        <li class="mb-2">
                            Vous rappeler les aides auxquelles vous pourriez avoir droit : subsides d’assurance maladie, calculés à partir
                            de vos revenus et de vos primes LAMal, et allocations familiales
                        </li>
                        <li class="mb-2">Sécuriser votre compte et prévenir les accès frauduleux</li>
                        <li class="mb-2">Répondre à vos demandes d’assistance</li>
                        <li class="mb-2">Respecter nos obligations légales</li>
                    </ul>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Ces rappels sont calculés automatiquement, sur nos serveurs, avec vos seules données. Ce sont des indications, pas
                        une décision : seul votre canton détermine vos droits. Vous pouvez les couper dans Paramètres, Notifications, en
                        désactivant les alertes financières.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0">
                        Ces traitements reposent sur l’exécution de notre contrat avec vous, sur nos obligations légales, sur notre intérêt
                        légitime à sécuriser le service et, lorsqu’il est requis, sur votre consentement. Vos données ne sont jamais
                        utilisées à des fins publicitaires.
                    </p>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">7. Partage des données</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Vos données ne sont ni vendues ni cédées à des fins commerciales. Elles ne sont communiquées qu’aux prestataires
                        strictement nécessaires au service :
                    </p>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-4">
                        <li class="mb-2">
                            <strong>Infomaniak Network SA, en Suisse</strong> : hébergement du site et de l’application, base de données,
                            stockage des fichiers, sauvegardes et envoi des e-mails, dans ses centres de données en Suisse. Si vous cliquez
                            sur « Se connecter avec Infomaniak », la page de connexion d’Infomaniak s’ouvre dans une fenêtre ; si vous vous
                            connectez, Infomaniak nous transmet votre identifiant Infomaniak, votre nom et votre adresse e-mail, avec
                            l’indication qu’elle a été vérifiée. Nous ne recevons pas votre mot de passe Infomaniak.
                        </li>
                        <li class="mb-2">
                            <strong>Google LLC, aux États-Unis</strong>, uniquement si vous cliquez sur « Continuer avec Google ». Le module
                            de connexion de Google n’est chargé qu’à ce moment : Google reçoit alors votre adresse IP et les informations de
                            votre navigateur. Si vous vous connectez, Google nous transmet votre nom, votre adresse e-mail et votre photo de
                            profil. Google LLC est certifiée selon le Swiss-U.S. Data Privacy Framework, que la Suisse reconnaît comme
                            garantissant un niveau de protection adéquat.
                        </li>
                    </ul>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Lorsque vous partagez une ressource avec un ami, il voit ce que vous avez choisi de lui montrer. Les champs chiffrés
                        par le Coffre restent masqués pour lui.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Lorsque vous mettez un élément en commun avec votre foyer, tous ses membres le lisent en entier, y compris les
                        champs que le Coffre chiffre d’habitude : IBAN, coordonnées, plaque, adresse ou notes. Ils ouvrent aussi les
                        fichiers qui y sont joints. Une déclaration d’impôts commune et ses pièces ne se lisent qu’à deux : par vous et par
                        l’adulte que vous désignez, dès sa création, et encore s’il la refuse ou si l’un de vous quitte le foyer.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Dans les échanges, vous pouvez envoyer à un ami ou à un membre de votre foyer une copie d’un fichier, d’une fiche
                        tiers, d’un plan de catégories ou de budgets, d’un modèle d’import, de règles de catégorisation, de tags, d’une
                        charge récurrente ou d’un objectif d’épargne, un modèle de contrat, le résultat d’un outil pour information, ou lui
                        proposer de partager une dépense. Il ne reçoit que ce qui est montré à l’envoi : jamais vos soldes, vos comptes ni
                        les champs chiffrés par votre Coffre ; d’un contrat, ni le numéro, ni les dates, ni la note, ni les documents ; de
                        vos transactions, seulement le libellé, la date et le montant de la dépense que vous choisissez de partager ; la
                        note d’une fiche tiers seulement si vous la cochez. Rien n’entre chez lui sans son accord. Une fois acceptée, la
                        copie lui appartient, comme un document remis en main propre : elle reste chez lui si vous supprimez l’original ou
                        votre compte. Vous pouvez refuser tout envoi et tout rappel de dette dans Paramètres, Confidentialité, ou bloquer la
                        personne, ce qui vide le fil des deux côtés. L’e-mail qui annonce un envoi, si vous l’activez, ne contient ni la
                        note ni le nom du fichier.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0">
                        Si vous désignez des proches de confiance pour votre dossier, chacun reçoit un e-mail d’invitation à l’adresse que
                        vous saisissez, avec votre nom et sans rien du contenu du dossier. Après avoir accepté, un proche voit seulement que
                        le dossier existe et les réglages qui le concernent, jamais son contenu. Vous êtes prévenu quand il accepte, refuse
                        ou se retire ; il est prévenu si vous le retirez. S’il demande l’ouverture, vous êtes averti et le délai que vous
                        avez choisi ne commence qu’à cet avis. Passé ce délai, il reçoit la clé scellée et les seules parties que vous lui
                        avez ouvertes : il peut les lire et les imprimer, et chaque lecture est inscrite au journal. Vous pouvez refuser la
                        demande, ou retirer l’accès à tout moment. Un compte signalé ne reçoit plus ces avis ; le signalement n’ouvre rien
                        par lui-même.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0 mt-4">
                        L’option d’inactivité est désactivée par défaut. Si vous l’activez (6 ou 12 mois), nous vous écrivons 30 jours, 7
                        jours et la veille de l’échéance ; sans connexion de votre part, vos proches de confiance reçoivent un e-mail avec
                        votre nom et la durée, qui leur dit qu’ils peuvent demander l’accès. L’inactivité n’ouvre rien : leur demande suit
                        le délai que vous avez choisi et vous pouvez la refuser.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0 mt-4">
                        Quand votre dossier est ouvert pour un décès, les proches qui y ont accès partagent une liste des démarches des
                        premiers jours : nous conservons seulement quelle démarche est cochée, par qui et quand, sans aucun texte. L’export
                        pour le notaire est préparé sur leur appareil et ne nous est pas envoyé.
                    </p>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">8. Conservation</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Vos données financières sont conservées tant que votre compte existe, puis supprimées. Les données techniques sont
                        effacées automatiquement, chaque jour, une fois leur durée écoulée :
                    </p>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-4">
                        <li class="mb-2">Tentatives de connexion (adresse e-mail, IP, navigateur) : 90 jours</li>
                        <li class="mb-2">Sessions de connexion : 90 jours après leur fin ; une session ouverte n’est jamais effacée</li>
                        <li class="mb-2">Appareils connectés : après 13 mois sans connexion</li>
                        <li class="mb-2">Journal d’accès et de sécurité de votre compte : 12 mois</li>
                        <li class="mb-2">Historique technique des modifications : 12 mois</li>
                        <li class="mb-2">Liens de vérification et de réinitialisation : 7 jours après leur expiration</li>
                        <li class="mb-2">Compteurs anti-abus des envois d’e-mails : 24 heures</li>
                        <li class="mb-2">Accès techniques à votre espace et journal de l’administration : 24 mois</li>
                        <li class="mb-2">Notifications lues : 30 jours</li>
                        <li class="mb-2">
                            Échanges avec un ami ou un membre de votre foyer : 30 jours après l’envoi, accepté ou non ; un fichier en
                            attente de réponse est effacé dès l’acceptation, le refus, le retrait ou l’expiration. Ce que vous avez accepté
                            est à vous et reste avec vos données
                        </li>
                        <li class="mb-2">Invitation d’un proche de confiance qui n’a pas été acceptée : 30 jours</li>
                        <li class="mb-2">
                            Demande d’accès au dossier : tant que le dossier existe ; après un refus, une nouvelle demande est bloquée 30
                            jours
                        </li>
                        <li class="mb-2">
                            Dossier pour vos proches ouvert pour un décès, avec ses proches, ses demandes et la liste des démarches : effacé
                            12 mois après la première ouverture, les proches qui y ont accès étant prévenus 30 jours avant ; sans une telle
                            ouverture, il est conservé tant que votre compte existe
                        </li>
                        <li class="mb-2">
                            Messages envoyés à notre adresse de contact ou par la page Contact, et suivi de vos demandes : 2 ans après notre
                            dernière réponse
                        </li>
                        <li class="mb-2">
                            Fichier et données brutes d’un import : supprimés dès que l’import est validé, annulé ou supprimé ; un import
                            jamais validé expire après 30 jours
                        </li>
                        <li class="mb-2">
                            De quoi annuler une reprise de données (ce qu’elle a créé, et l’état d’avant de ce qu’elle a modifié) : 90 jours
                        </li>
                        <li class="mb-2">Journaux du serveur : 90 jours</li>
                        <li class="mb-2">Sauvegardes : les quotidiennes sont gardées 30 jours et les mensuelles 12 mois, puis effacées</li>
                    </ul>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        L’historique des corrections d’une déclaration d’impôts est gardé aussi longtemps que la déclaration elle-même.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0">
                        Spend.Up est en version bêta : pendant cette phase, les données peuvent être réinitialisées.
                    </p>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">9. Cookies et stockage local</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Spend.Up n’utilise aucun cookie publicitaire ni aucun outil de mesure d’audience. Votre navigateur conserve
                        seulement ce qui est nécessaire au fonctionnement, sans consentement à donner :
                    </p>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-4">
                        <li class="mb-2">
                            Les cookies de session : un jeton d’accès valable 15 minutes, un jeton de renouvellement valable jusqu’à 30
                            jours et un jeton anti-falsification. Ils sont effacés à la déconnexion.
                        </li>
                        <li class="mb-2">
                            Un identifiant d’appareil, gardé dans le navigateur, pour reconnaître vos appareils et vous alerter d’une
                            connexion inhabituelle
                        </li>
                        <li class="mb-2">Vos préférences d’affichage</li>
                        <li class="mb-2">La clé de votre Coffre, non exportable, effacée à la déconnexion</li>
                        <li class="mb-2">Le texte de vos documents lu pour la recherche, effacé à la déconnexion</li>
                    </ul>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0">
                        Les polices et l’interface sont servies par Spend.Up : aucune page n’appelle un service tiers tant que vous ne
                        cliquez pas sur « Continuer avec Google » ou « Se connecter avec Infomaniak ».
                    </p>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">10. Sécurité du compte</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">En plus du chiffrement, votre compte est protégé par :</p>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-4">
                        <li class="mb-2">La vérification de votre adresse e-mail</li>
                        <li class="mb-2">La vérification en deux étapes, si vous l’activez</li>
                        <li class="mb-2">La détection des tentatives de connexion suspectes</li>
                        <li class="mb-2">La déconnexion automatique après une période d’inactivité</li>
                        <li class="mb-2">La liste de vos sessions actives, que vous pouvez révoquer à tout moment</li>
                    </ul>
                    <AppAlert type="info" class="text-body-2 mb-0">
                        Malgré toutes ces précautions, aucun système informatique ne peut garantir une sécurité absolue.
                    </AppAlert>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">11. Vos droits</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">Selon la nLPD et, le cas échéant, le RGPD, vous pouvez :</p>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-4">
                        <li class="mb-2">Obtenir une copie des données qui vous concernent</li>
                        <li class="mb-2">Corriger des informations inexactes, directement dans l’application</li>
                        <li class="mb-2">
                            Recevoir vos données dans un format réutilisable : téléchargement direct dans Paramètres, Confidentialité («
                            Exporter mes données », un export par heure), ou sur demande
                        </li>
                        <li class="mb-2">Vous opposer à un traitement ou demander sa limitation</li>
                        <li class="mb-2">Supprimer votre compte et vos données</li>
                    </ul>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0">
                        Pour exercer ces droits, écrivez à <a :href="`mailto:${operator.email}`">{{ operator.email }}</a> depuis l’adresse
                        de votre compte, ou depuis la page <RouterLink to="/contact">Contact</RouterLink>. La réponse est gratuite et vous
                        parvient dans les 30 jours. Vous pouvez aussi vous adresser au Préposé fédéral à la protection des données et à la
                        transparence (PFPDT).
                    </p>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">12. Suppression du compte</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Vous pouvez supprimer votre compte vous-même, dans Paramètres, Compte. La suppression est définitive : votre compte
                        et vos données sont effacés.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-3">
                        Ce qui fait partie des données d’une autre personne lui reste, notamment :
                    </p>
                    <ul class="text-body-1 text-medium-emphasis lh-lg ps-5 mb-4">
                        <li class="mb-2">
                            Au foyer : ses comptes, ses charges et les fichiers de son dossier commun, même si c’est vous qui les avez
                            apportés. Si vous en êtes le seul membre, ils sont effacés avec votre compte.
                        </li>
                        <li class="mb-2">
                            D’un virement entre votre compte et le sien : sa part, avec la date et le montant, sans le texte qu’elle ne
                            pouvait pas lire.
                        </li>
                        <li class="mb-2">Les opérations que vous avez saisies sur son compte, sans votre nom.</li>
                        <li class="mb-2">
                            D’une déclaration d’impôts commune : la liste des pièces, sans les fichiers que vous aviez déposés.
                        </li>
                    </ul>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0">
                        Vos échanges sont effacés avec votre compte. Ce qu’un ami ou un membre de votre foyer a accepté de vous avant la
                        suppression reste chez lui. Une copie peut subsister dans les sauvegardes chiffrées jusqu’à leur expiration, au plus
                        tard 12 mois après.
                    </p>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-4">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">13. Modifications et contact</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Cette page évolue avec le service et la réglementation. La date de sa dernière mise à jour figure ci-dessous.
                    </p>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Pour toute question sur vos données, écrivez à <a :href="`mailto:${operator.email}`">{{ operator.email }}</a> ou
                        depuis la page <RouterLink to="/contact">Contact</RouterLink>.
                    </p>
                    <p class="text-body-1 font-weight-bold textPrimary mb-0">Dernière mise à jour : {{ LEGAL_LAST_UPDATE }}</p>
                </section>

                <div class="d-flex flex-wrap ga-3 mt-12">
                    <AppButton color="primary" flat class="text-none" to="/conditions-utilisation">Conditions d’utilisation</AppButton>
                    <AppButton variant="outlined" color="primary" class="text-none" to="/">Retour à l’accueil</AppButton>
                </div>
            </AppContainer>
        </div>

        <Footer />
    </div>
</template>

<style scoped lang="scss">
@use '@/scss/frontpages/pages/legal';
@use '@/scss/frontpages/pages/data-protection';
</style>
