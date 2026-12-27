<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRoute } from 'vue-router';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import { OnboardingFlow, isOnboardingStep } from '@/features/onboarding';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';

const { t } = useI18n();
const route = useRoute();
const settings = useUserSettingsStore();

const requestedStep = computed(() => (isOnboardingStep(route.query.etape) ? route.query.etape : null));

onMounted(() => {
    // Ouvert une fois de lui-même ; ensuite, par le tableau de bord ou l'aide. En échec, il se rouvrira à la prochaine connexion.
    if (!settings.current.onboardingSeen) void settings.patchSettings({ onboardingSeen: true }).catch(() => undefined);
});
</script>

<template>
    <AppPageShell :title="t('onboarding.title')" :subtitle="t('onboarding.subtitle')">
        <template #actions>
            <RouterLink to="/app" class="su-btn">{{ t('onboarding.later') }}</RouterLink>
        </template>
        <OnboardingFlow :requested-step="requestedStep" />
    </AppPageShell>
</template>
