<script setup lang="ts">
import AppContainer from '@/components/shared/grid/AppContainer.vue';
defineProps({
    caption: String,
    title: String
});
</script>
<template>
    <div class="text-banner-card overflow-hidden bg-lightprimary pt-sm-12 pt-0 pb-sm-16 pb-8">
        <AppContainer class="max-width-1218 text-center py-12">
            <span class="text-banner-card__caption text-uppercase text-primary font-weight-bold pb-4 d-block">{{ caption }}</span>
            <h1 class="text-banner-card__title font-weight-bold textPrimary mb-0">{{ title }}</h1>
        </AppContainer>
    </div>
</template>

<style scoped lang="scss">
@use '@/scss/frontpages/shared/text-banner-card';
</style>
