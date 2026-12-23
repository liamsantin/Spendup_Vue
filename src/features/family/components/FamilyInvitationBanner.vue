<script setup lang="ts">
/** Bandeau du tableau de bord : invitation(s) à rejoindre un foyer, renvoi vers `/app/foyer`. */
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { FAMILY_PATH } from '@/features/family/rules';
import { useFamilyStore } from '@/features/family/stores/family-store';

const { t } = useI18n();
const store = useFamilyStore();

const first = computed(() => store.received[0] ?? null);

onMounted(() => {
    void store.loadReceived();
});
</script>

<template>
    <div v-if="first" class="family-banner" role="status" data-test="family-invitation-banner">
        <p class="family-banner__text">
            {{
                store.received.length > 1
                    ? t('familyPage.banner.many', { count: store.received.length })
                    : t('familyPage.banner.one', { family: first.familyName })
            }}
        </p>
        <RouterLink :to="FAMILY_PATH" class="su-btn su-btn--sm su-btn--ink">{{ t('familyPage.banner.open') }}</RouterLink>
    </div>
</template>

<style scoped>
.family-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
    padding: 12px 16px;
    border-radius: 12px;
    background: rgba(var(--app-theme-primary), 0.08);
}

.family-banner__text {
    margin: 0;
    font-size: 14px;
}
</style>
