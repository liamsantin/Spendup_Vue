<script setup lang="ts">
/**
 * Page publique « Mentions légales » (`/mentions-legales`) : identité de l'éditeur (art. 3 al. 1 let. s ch. 1 LCD)
 * et de l'hébergeur. L'éditeur est une personne physique (roadmap Conformité, P1) : pas de numéro IDE.
 */
import { BuildingIcon, MailIcon, MapPinIcon, ScaleIcon } from 'vue-tabler-icons';
import AnnounceBar from '@/components/frontpages/layout/AnnounceBar.vue';
import Header from '@/components/frontpages/layout/Header.vue';
import Footer from '@/components/frontpages/layout/Footer.vue';
import LegalToc from '@/components/frontpages/legal/LegalToc.vue';
import LegalLanguageNotice from '@/components/frontpages/legal/LegalLanguageNotice.vue';
import { LEGAL_HOST, LEGAL_LAST_UPDATE, LEGAL_OPERATOR } from '@/components/frontpages/legal/legal-operator';
import AppButton from '@/components/shared/button/AppButton.vue';
import AppContainer from '@/components/shared/grid/AppContainer.vue';
import AppDivider from '@/components/shared/divider/AppDivider.vue';

const operator = LEGAL_OPERATOR;
const host = LEGAL_HOST;
</script>

<template>
    <div class="front-wraper legal-page">
        <AnnounceBar />
        <Header />

        <section class="legal-hero">
            <AppContainer class="max-width-1218">
                <div class="legal-hero__icon"><BuildingIcon size="30" stroke-width="1.5" /></div>
                <span class="legal-kicker">Qui édite Spend.Up</span>
                <LegalLanguageNotice />
                <h1 class="textPrimary">Mentions légales</h1>
                <p class="text-medium-emphasis">L’éditeur du site et de l’application, son adresse et l’hébergeur du service.</p>
                <div class="legal-hero__meta">
                    <span><MapPinIcon size="16" /> Édité en Suisse</span>
                    <span><ScaleIcon size="16" /> Droit suisse</span>
                </div>
            </AppContainer>
        </section>

        <div class="legal-main">
            <AppContainer class="max-width-1218 legal-notice-body">
                <LegalToc />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">1. Éditeur</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Spend.Up (site spendup.ch et application) est édité par une personne physique :
                    </p>
                    <address class="legal-address mb-4">
                        <strong class="textPrimary">{{ operator.name }}</strong
                        ><br />
                        {{ operator.street }}<br />
                        {{ operator.postalCode }} {{ operator.city }}<br />
                        {{ operator.country }}
                    </address>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0">
                        <MailIcon size="16" class="me-1" />
                        <a :href="`mailto:${operator.email}`">{{ operator.email }}</a
                        >, ou la page <RouterLink to="/contact">Contact</RouterLink>.
                    </p>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">2. Hébergement</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Le site, l’application, la base de données, les fichiers et les sauvegardes sont hébergés en Suisse par :
                    </p>
                    <address class="legal-address mb-0">
                        <strong class="textPrimary">{{ host.name }}</strong
                        ><br />
                        {{ host.street }}<br />
                        {{ host.postalCode }} {{ host.city }}<br />
                        {{ host.country }}<br />
                        <a :href="host.website" target="_blank" rel="noopener noreferrer">infomaniak.com</a>
                    </address>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">3. Protection des données</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0">
                        L’éditeur est le responsable du traitement de vos données personnelles. Ce qui est collecté, où, pour combien de
                        temps et avec qui c’est partagé figure sur la page
                        <RouterLink to="/protection-des-donnees">Protection des données</RouterLink>.
                    </p>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">4. Propriété intellectuelle</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0">
                        Le nom Spend.Up, le logo, les textes et le code du site et de l’application appartiennent à l’éditeur. Les données
                        que vous saisissez restent les vôtres (voir les
                        <RouterLink to="/conditions-utilisation">Conditions d’utilisation</RouterLink>).
                    </p>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-10">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">5. Liens externes</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-0">
                        Le site renvoie vers des sites tiers (administrations cantonales, réseaux sociaux). Ce sont de simples liens : aucun
                        contenu de ces sites n’est chargé tant que vous ne cliquez pas, et l’éditeur ne répond pas de leur contenu.
                    </p>
                </section>

                <AppDivider class="my-10" />

                <section class="mb-4">
                    <h2 class="text-h5 font-weight-bold textPrimary mb-4">6. Droit applicable</h2>
                    <p class="text-body-1 text-medium-emphasis lh-lg mb-4">
                        Le site et ces mentions sont soumis au droit suisse. Les règles de for figurent dans les
                        <RouterLink to="/conditions-utilisation">Conditions d’utilisation</RouterLink>.
                    </p>
                    <p class="text-body-1 font-weight-bold textPrimary mb-0">Dernière mise à jour : {{ LEGAL_LAST_UPDATE }}</p>
                </section>

                <div class="d-flex flex-wrap ga-3 mt-12">
                    <AppButton color="primary" flat class="text-none" to="/protection-des-donnees">Protection des données</AppButton>
                    <AppButton variant="outlined" color="primary" class="text-none" to="/">Retour à l’accueil</AppButton>
                </div>
            </AppContainer>
        </div>

        <Footer />
    </div>
</template>

<style scoped lang="scss">
@use '@/scss/frontpages/pages/legal';
@use '@/scss/frontpages/pages/legal-notice';
</style>
