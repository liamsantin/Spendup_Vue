<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/features/auth';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { getErrorMessage } from '@/utils/errors/app-error';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';
import SecurityTwoFactorCard from '@/features/user-settings/components/security/SecurityTwoFactorCard.vue';
import SecuritySessionCard from '@/features/user-settings/components/security/SecuritySessionCard.vue';
import SecurityDevicesCard from '@/features/user-settings/components/security/SecurityDevicesCard.vue';
import SecuritySupportCodeCard from '@/features/user-settings/components/security/SecuritySupportCodeCard.vue';
import SecurityVaultCard from '@/features/user-settings/components/security/SecurityVaultCard.vue';
import SecurityTransparencyLinksCard from '@/features/user-settings/components/security/SecurityTransparencyLinksCard.vue';
import TwoFactorSetupDialog from '@/features/user-settings/components/security/TwoFactorSetupDialog.vue';
import TwoFactorDisableDialog from '@/features/user-settings/components/security/TwoFactorDisableDialog.vue';

const auth = useAuthStore();
const store = useUserSettingsStore();
const { draft, isDirty, draftReady, saving } = storeToRefs(store);
const { t } = useI18n();

const setupOpen = ref(false);
const disableOpen = ref(false);
const successMessage = ref<string | null>(null);
const localError = ref<string | null>(null);

const emit = defineEmits<{
    dirty: [value: boolean];
}>();

const twoFactorEnabled = computed(() => !!auth.user?.twoFactorEnabled);
const loading = computed(() => !draftReady.value);

watch(isDirty, (value) => emit('dirty', value), { immediate: true });

async function bootstrap() {
    if (!auth.user) {
        await auth.fetchMe();
    }
    try {
        await store.ensureLoaded();
        localError.value = null;
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
}

onMounted(() => {
    void bootstrap();
});

function openSetup() {
    successMessage.value = null;
    setupOpen.value = true;
}

function openDisable() {
    successMessage.value = null;
    disableOpen.value = true;
}

function onEnabled() {
    successMessage.value = t('security.twoFactor.success.enabled');
}

function onDisabled() {
    successMessage.value = t('security.twoFactor.success.disabled');
}

function onDevicesSuccess(message: string) {
    successMessage.value = message;
}

async function saveSettings() {
    if (saving.value || !isDirty.value) return;
    localError.value = null;
    try {
        await store.saveDraft();
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
}

function resetSettings() {
    if (saving.value || !isDirty.value) return;
    store.resetDraft();
    localError.value = null;
}

defineExpose({
    saveSettings,
    resetSettings,
    get loading() {
        return saving.value || loading.value;
    },
    get isDirty() {
        return isDirty.value;
    }
});
</script>

<template>
    <div class="security-tab">
        <div class="security-tab__sections">
            <AppAlert v-if="localError" type="error" class="su-alert" closable @dismiss="localError = null">
                {{ localError }}
            </AppAlert>

            <SecurityTwoFactorCard
                :enabled="twoFactorEnabled"
                :success-message="successMessage"
                @enable="openSetup"
                @disable="openDisable"
                @dismiss-success="successMessage = null"
            />

            <SecurityDevicesCard @success="onDevicesSuccess" />

            <SecurityVaultCard />

            <SecuritySupportCodeCard />

            <SecurityTransparencyLinksCard />

            <AppLoading v-if="loading" class="d-flex justify-center py-6" bare />
            <SecuritySessionCard v-else v-model="draft" :two-factor-enabled="twoFactorEnabled" />
        </div>

        <TwoFactorSetupDialog v-model="setupOpen" @enabled="onEnabled" />
        <TwoFactorDisableDialog v-model="disableOpen" @disabled="onDisabled" />
    </div>
</template>

<style scoped>
.security-tab {
    max-width: 100%;
    overflow-x: hidden;
}

/* Les sections s’enchaînent sur leurs filets 2 px ; pas de grille. */
.security-tab__sections {
    display: flex;
    flex-direction: column;
}
</style>
