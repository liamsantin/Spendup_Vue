<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useAppHomeTarget } from '@/utils/helpers/navigation-helpers';
import AppButton from '@/components/shared/button/AppButton.vue';

const { t } = useI18n();
const homeTo = useAppHomeTarget();
</script>

<template>
    <div class="d-flex justify-center align-center text-center h-100vh">
        <div>
            <img src="@/assets/images/backgrounds/errorimg.svg" width="500" alt="" />
            <h1 class="text-h1 pt-3">{{ t('auth.pages.errorTitle') }}</h1>
            <p class="text-h4 my-8">{{ t('auth.pages.errorNotFound') }}</p>
            <AppButton flat color="primary" class="mb-4" :to="homeTo">{{ t('auth.pages.backHome') }}</AppButton>
        </div>
    </div>
</template>
