<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import { appAuthenticatedHome } from '@/utils/helpers/navigation-helpers';

/** Adresse inconnue sous `/app` (ou dans la démo) : le menu reste affiché. Hors application : `views/authentication/Error.vue`. */
const { t } = useI18n();
</script>

<template>
    <AppPageShell :title="t('auth.pages.errorTitle')">
        <div class="su-empty">
            <p>{{ t('auth.pages.errorNotFound') }}</p>
            <router-link class="su-btn su-btn--ink" :to="appAuthenticatedHome()">{{ t('auth.pages.backHome') }}</router-link>
        </div>
    </AppPageShell>
</template>
