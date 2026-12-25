<script setup lang="ts">
import { onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { FamilyOverview, FamilyStart, useFamilyStore } from '@/features/family';

const { t } = useI18n();
const store = useFamilyStore();

onMounted(() => {
    void store.load().catch(() => undefined);
});
</script>

<template>
    <AppPageShell :title="store.family?.name ?? t('familyPage.title')" :subtitle="t('familyPage.subtitle')">
        <AppAlert v-if="store.error" type="error" class="su-alert" closable @dismiss="store.error = null">
            {{ store.error }}
        </AppAlert>
        <AppLoading v-if="store.loading && !store.loaded" />
        <FamilyOverview v-else-if="store.family" />
        <FamilyStart v-else-if="store.loaded" />
    </AppPageShell>
</template>
