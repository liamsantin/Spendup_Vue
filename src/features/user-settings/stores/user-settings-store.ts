import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { withStepUpRetry } from '@/features/auth/step-up';
import { userSettingsApi } from '@/features/user-settings/api';
import { setDisplayPreferences } from '@/features/user-settings/display-preferences';
import {
    applyUserSettingsToRuntime,
    cloneSettings,
    diffSettings,
    isEmptySettingsPatch,
    normalizeSecuritySettings,
    settingsEqual
} from '@/features/user-settings/mappers';
import { normalizePlanningSettings, withSettingsDefaults } from '@/features/user-settings/planning';
import { PLANNING_SETTING_KEYS, USER_SETTINGS_DEFAULTS, type UserSettings, type UserSettingsPatch } from '@/features/user-settings/types';

export const useUserSettingsStore = defineStore('user-settings', () => {
    const settings = ref<UserSettings | null>(null);
    /** Brouillon unique partagé (Préférences). */
    const draft = ref<UserSettings>(cloneSettings(USER_SETTINGS_DEFAULTS));
    const baseline = ref<UserSettings | null>(null);
    const loading = ref(false);
    const saving = ref(false);
    const loaded = ref(false);
    const error = ref<string | null>(null);

    let loadPromise: Promise<void> | null = null;

    const current = computed(() => settings.value ?? USER_SETTINGS_DEFAULTS);

    // Devise, locale, fuseau, masquage, premier jour de semaine et seuils de planification lus hors composant
    // (formats, sélecteur de dates, alertes) : copie tenue à jour ici.
    watch(
        () => {
            const { locale, defaultCurrency, hideSensitiveAmounts, showCents, firstDayOfWeek, timezone } = current.value;
            const planning = Object.fromEntries(PLANNING_SETTING_KEYS.map((key) => [key, current.value[key]]));
            return { locale, defaultCurrency, hideSensitiveAmounts, showCents, firstDayOfWeek, timezone, ...planning };
        },
        (value) => setDisplayPreferences(value),
        { immediate: true, flush: 'sync' }
    );

    const isDirty = computed(() => {
        if (!baseline.value) return false;
        return !settingsEqual(draft.value, baseline.value);
    });

    const draftReady = computed(() => baseline.value != null);

    function hydrateDraft(source?: UserSettings) {
        const next = cloneSettings(source ?? settings.value ?? USER_SETTINGS_DEFAULTS);
        draft.value = next;
        baseline.value = cloneSettings(next);
    }

    function resetDraft() {
        if (!baseline.value || saving.value) return;
        draft.value = cloneSettings(baseline.value);
    }

    function reset() {
        settings.value = null;
        draft.value = cloneSettings(USER_SETTINGS_DEFAULTS);
        baseline.value = null;
        loaded.value = false;
        loading.value = false;
        saving.value = false;
        error.value = null;
        loadPromise = null;
    }

    async function ensureLoaded(force = false) {
        if (loaded.value && !force) {
            if (!baseline.value) hydrateDraft();
            return;
        }
        if (loadPromise && !force) return loadPromise;

        loadPromise = (async () => {
            loading.value = true;
            error.value = null;
            try {
                const result = await userSettingsApi.get();
                settings.value = withSettingsDefaults(result);
                loaded.value = true;
                applyUserSettingsToRuntime(settings.value);
                if (force || !baseline.value || !isDirty.value) {
                    hydrateDraft(settings.value);
                }
            } catch (e: unknown) {
                error.value = e instanceof Error ? e.message : String(e);
                if (!baseline.value) hydrateDraft();
                throw e;
            } finally {
                loading.value = false;
                loadPromise = null;
            }
        })();

        return loadPromise;
    }

    async function applySavedResult(result: UserSettings) {
        settings.value = withSettingsDefaults(result);
        loaded.value = true;
        applyUserSettingsToRuntime(settings.value);
        hydrateDraft(settings.value);
        void import('@/features/notifications/stores/notifications-store').then(({ useNotificationsStore }) => {
            void useNotificationsStore().syncRealtimePreference();
        });
        return settings.value;
    }

    /** Remplacement total (tests / outils). Préférer `saveDraft` en UI. */
    async function save(next: UserSettings) {
        saving.value = true;
        error.value = null;
        try {
            const payload = normalizeSecuritySettings(normalizePlanningSettings(next));
            const result = await withStepUpRetry((stepUp) => userSettingsApi.put(payload, stepUp));
            return await applySavedResult(result);
        } catch (e: unknown) {
            error.value = e instanceof Error ? e.message : String(e);
            throw e;
        } finally {
            saving.value = false;
        }
    }

    /** Envoie un PATCH des champs dirty uniquement. */
    async function saveDraft() {
        if (saving.value || !isDirty.value || !baseline.value) return settings.value;

        const payload = normalizeSecuritySettings(normalizePlanningSettings(cloneSettings(draft.value)));
        const patch = diffSettings(payload, baseline.value);

        if (isEmptySettingsPatch(patch)) {
            draft.value = cloneSettings(baseline.value);
            return settings.value;
        }

        saving.value = true;
        error.value = null;
        try {
            const result = await withStepUpRetry((stepUp) => userSettingsApi.patch(patch, stepUp));
            return await applySavedResult(result);
        } catch (e: unknown) {
            error.value = e instanceof Error ? e.message : String(e);
            throw e;
        } finally {
            saving.value = false;
        }
    }

    /**
     * PATCH direct de quelques champs, hors du brouillon des Préférences (ex. ordre du menu réglé depuis la barre latérale).
     * Un brouillon en cours garde ses autres modifications : seuls les champs envoyés y sont remplacés.
     */
    async function patchSettings(patch: UserSettingsPatch) {
        if (isEmptySettingsPatch(patch)) return settings.value;
        const result = await withStepUpRetry((stepUp) => userSettingsApi.patch(patch, stepUp));
        const wasDirty = isDirty.value;
        settings.value = withSettingsDefaults(result);
        loaded.value = true;
        if (!baseline.value || !wasDirty) {
            hydrateDraft(settings.value);
        } else {
            const saved = settings.value;
            const picked = Object.fromEntries(
                Object.keys(patch).map((key) => [key, saved[key as keyof UserSettings]])
            ) as UserSettingsPatch;
            draft.value = cloneSettings({ ...draft.value, ...picked });
            baseline.value = cloneSettings({ ...baseline.value, ...picked });
        }
        return settings.value;
    }

    function isSameAs(other: UserSettings) {
        if (!settings.value) return false;
        return settingsEqual(settings.value, other);
    }

    return {
        settings,
        draft,
        baseline,
        current,
        isDirty,
        draftReady,
        loading,
        saving,
        loaded,
        error,
        reset,
        resetDraft,
        hydrateDraft,
        ensureLoaded,
        save,
        saveDraft,
        patchSettings,
        isSameAs
    };
});
