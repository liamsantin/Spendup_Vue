<script setup lang="ts">
import shape from '@/assets/images/front-pages/background/transparent-elilpse.png';
import { XIcon } from 'vue-tabler-icons';
import { ref } from 'vue';
import { useLandingI18n } from '@/components/frontpages/i18n/landing-i18n';
import AppButton from '@/components/shared/button/AppButton.vue';

const { t } = useLandingI18n();

/** Passe à `true` pour afficher la barre d’annonce sur toutes les pages qui l’incluent. */
const showAnnounceBar = false;

const isVisible = ref(true);

const hideOfferBar = () => {
    isVisible.value = false;
};
</script>

<template>
    <div
        v-if="showAnnounceBar && isVisible"
        class="bg-primary py-2 offerbar d-sm-flex justify-center gap-4 align-center position-relative px-4 overflow-hidden"
    >
        <div class="d-flex ga-sm-4 ga-2 align-center">
            <AppButton class="white-btn" size="small" :href="$crossHref('app', '/auth?tab=register')">{{
                t('landing.announce.badge')
            }}</AppButton>
            <p class="text-13 font-weight-medium position-relative z-1 pr-md-0 pr-5">
                {{ t('landing.announce.text') }}
            </p>
        </div>

        <img :src="shape" alt="" class="position-absolute right-0 d-lg-block d-none top-0 h-43" />
        <XIcon
            size="25"
            class="position-absolute end-0 me-3 rounded-circle bg-secondary pa-1 z-1 cursor-pointer announce-close"
            @click="hideOfferBar"
        />
    </div>
</template>
