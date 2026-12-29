<script setup lang="ts">
/** Étape « Langue et canton » : la langue s'applique tout de suite, le pays et le canton vont dans le profil. */
defineOptions({ name: 'OnboardingRegionStep' });

import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppAutocomplete from '@/components/shared/autocomplete/AppAutocomplete.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { useAuthStore } from '@/features/auth';
import { useCountriesStore } from '@/features/countries';
import { useCantonItems } from '@/features/tax/cantons';
import { profilePayloadWith } from '@/features/user-settings/account-profile';
import { applyUserSettingsToRuntime } from '@/features/user-settings/mappers';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';
import { LOCALE_OPTIONS } from '@/features/user-settings/types';
import { getErrorMessage } from '@/utils/errors/app-error';

const props = defineProps<{ done: boolean }>();
const emit = defineEmits<{ next: [] }>();

const { t } = useI18n();
const auth = useAuthStore();
const countries = useCountriesStore();
const settings = useUserSettingsStore();
const cantonItems = useCantonItems();

const countryId = ref<number | null>(auth.user?.countryId ?? null);
const canton = ref<string | null>(auth.user?.canton ?? null);
const saving = ref(false);
const error = ref<string | null>(null);

const localeItems = computed(() => LOCALE_OPTIONS.map((item) => ({ title: t(item.labelKey), value: item.value })));
const isSwitzerland = computed(() => countries.byId(countryId.value)?.code === 'CH');

watch(isSwitzerland, (swiss) => {
    if (!swiss && countries.loaded) canton.value = null;
});

async function setLocale(locale: string) {
    if (locale === settings.current.locale) return;
    error.value = null;
    try {
        await settings.patchSettings({ locale });
        applyUserSettingsToRuntime(settings.current);
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
    }
}

async function save() {
    const user = auth.user;
    if (saving.value || !user) return;
    saving.value = true;
    error.value = null;
    try {
        if (countryId.value !== user.countryId || canton.value !== (user.canton ?? null)) {
            await auth.updateProfile(profilePayloadWith(user, { countryId: countryId.value, canton: canton.value }));
        }
        emit('next');
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
    } finally {
        saving.value = false;
    }
}

onMounted(async () => {
    try {
        await countries.ensureLoaded();
    } catch {
        return; // l'erreur est dans `countries.error`
    }
    // Pays jamais renseigné : la Suisse est proposée, et enregistrée seulement avec le bouton.
    if (!props.done && countryId.value === null) countryId.value = countries.items.find((item) => item.code === 'CH')?.id ?? null;
});
</script>

<template>
    <div class="onboarding-region">
        <AppAlert v-if="error || countries.error" type="error" class="su-alert">{{ error || countries.error }}</AppAlert>
        <div class="onboarding-region__fields">
            <div class="su-field">
                <label class="su-field__label" for="onboarding-locale">{{ t('userSettings.regional.locale') }}</label>
                <AppSelect
                    id="onboarding-locale"
                    :model-value="settings.current.locale"
                    :items="localeItems"
                    :label="t('userSettings.regional.locale')"
                    hide-details
                    @update:model-value="(value) => setLocale(String(value))"
                />
            </div>
            <div class="su-field">
                <label class="su-field__label" for="onboarding-country">{{ t('accounts.personal.fields.country') }}</label>
                <AppAutocomplete
                    id="onboarding-country"
                    v-model="countryId"
                    :items="countries.items"
                    item-title="name"
                    item-value="id"
                    color="primary"
                    variant="outlined"
                    hide-details
                    auto-select-first
                    :loading="countries.loading"
                    :disabled="saving || !countries.items.length"
                    :no-data-text="t('accounts.personal.noCountries')"
                />
            </div>
            <div v-if="isSwitzerland" class="su-field">
                <label class="su-field__label" for="onboarding-canton">{{ t('accounts.personal.fields.canton') }}</label>
                <AppSelect
                    id="onboarding-canton"
                    v-model="canton"
                    :items="cantonItems"
                    :label="t('accounts.personal.fields.canton')"
                    hide-details
                    :disabled="saving"
                />
            </div>
        </div>
        <div class="onboarding__actions">
            <button type="button" class="su-btn su-btn--ink" :disabled="saving || countryId === null" @click="save">
                <span v-if="saving" class="su-spin" />
                {{ t('onboarding.steps.region.save') }}
            </button>
            <button v-if="!done" type="button" class="su-btn su-btn--ghost" :disabled="saving" @click="emit('next')">
                {{ t('onboarding.skip') }}
            </button>
        </div>
    </div>
</template>

<style scoped>
.onboarding-region {
    display: grid;
    gap: 16px;
}

.onboarding-region__fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    align-items: start;
    gap: 16px;
}
</style>
