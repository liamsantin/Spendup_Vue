<script setup lang="ts">
/**
 * Inactivité facultative (D6) : désactivée par défaut, 6 ou 12 mois sans connexion. Avant l'échéance, trois rappels au
 * propriétaire ; ensuite, les proches sont prévenus qu'ils peuvent demander l'accès. Rien ne s'ouvre seul. L'activer
 * demande l'offre, la couper jamais.
 */
defineOptions({ name: 'LegacyInactivityCard' });

import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { DeviceFloppyIcon } from 'vue-tabler-icons';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import { LEGACY_INACTIVITY_MONTHS, type LegacyInactivityMonths } from '@/features/legacy/types';

/** Valeur du sélecteur pour « désactivée » (un `null` ne passe pas bien dans une liste de choix). */
const OFF = 0;

const { t } = useI18n();
const store = useLegacyStore();
const fieldId = useId();

const period = ref<number>(OFF);
const current = computed(() => store.dossier?.inactivityMonths ?? null);

watch(
    current,
    (months) => {
        period.value = months ?? OFF;
    },
    { immediate: true }
);

const periodItems = computed(() => [
    { title: t('legacyPage.inactivity.off'), value: OFF },
    ...LEGACY_INACTIVITY_MONTHS.map((months) => ({ title: t('legacyPage.inactivity.months', { count: months }), value: months }))
]);
const changed = computed(() => (period.value === OFF ? null : period.value) !== current.value);

async function save() {
    const months = period.value === OFF ? null : (period.value as LegacyInactivityMonths);
    try {
        await store.setInactivity(months);
    } catch {
        // erreur exposée par le store
    }
}
</script>

<template>
    <section v-if="store.dossier" class="su-section" data-test="legacy-inactivity">
        <header class="su-section__head">
            <div>
                <h2>{{ t('legacyPage.inactivity.title') }}</h2>
                <p>{{ t('legacyPage.inactivity.text') }}</p>
            </div>
        </header>
        <p class="legacy-inactivity__state" data-test="legacy-inactivity-state">
            {{ current ? t('legacyPage.inactivity.on', { count: current }) : t('legacyPage.inactivity.isOff') }}
        </p>
        <div class="legacy-inactivity__actions">
            <AppSelect
                :id="`${fieldId}-period`"
                v-model="period"
                class="legacy-inactivity__select"
                :items="periodItems"
                :label="t('legacyPage.inactivity.period')"
                hide-details
            />
            <button
                type="button"
                class="su-btn su-btn--ink"
                data-test="legacy-inactivity-save"
                :disabled="store.acting || !changed"
                @click="save"
            >
                <DeviceFloppyIcon size="16" aria-hidden="true" />
                {{ t('legacyPage.inactivity.save') }}
            </button>
        </div>
    </section>
</template>

<style scoped>
.legacy-inactivity__state {
    margin: 0 0 12px;
    font-weight: 600;
}

.legacy-inactivity__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
}

.legacy-inactivity__select {
    min-width: 240px;
    max-width: 320px;
}
</style>
