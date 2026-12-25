<script setup lang="ts">
/** Lien d'invitation `/app/foyer/rejoindre/{code}` : aperçu du foyer puis entrée directe (P3). */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { getFriendDisplayName } from '@/features/friends/display-name';
import { FAMILY_PATH, familyApi, formatFamilyCode, isValidFamilyCode, normalizeFamilyCode, useFamilyStore } from '@/features/family';
import type { FamilyJoinPreview } from '@/features/family';
import { getErrorMessage } from '@/utils/errors/app-error';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const store = useFamilyStore();

const code = computed(() => normalizeFamilyCode(String(route.params.code ?? '')));
const preview = ref<FamilyJoinPreview | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);

onMounted(async () => {
    if (!isValidFamilyCode(code.value)) {
        error.value = t('familyPage.join.invalid');
        loading.value = false;
        return;
    }
    try {
        await store.load().catch(() => undefined);
        preview.value = await familyApi.preview(code.value);
    } catch (e: unknown) {
        error.value = getErrorMessage(e, t('familyPage.join.invalid'));
    } finally {
        loading.value = false;
    }
});

async function join() {
    try {
        await store.join(code.value);
        await router.replace(FAMILY_PATH);
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
    }
}
</script>

<template>
    <AppPageShell :title="t('familyPage.join.pageTitle')" :subtitle="t('familyPage.join.pageSubtitle', { code: formatFamilyCode(code) })">
        <AppLoading v-if="loading" />
        <template v-else>
            <AppAlert v-if="error" type="error" class="su-alert">{{ error }}</AppAlert>
            <section v-if="preview" class="su-section family-join">
                <header class="su-section__head">
                    <div>
                        <h2 data-test="family-join-name">{{ preview.familyName }}</h2>
                        <p>
                            {{
                                t('familyPage.join.previewLine', {
                                    owner: getFriendDisplayName(preview.owner),
                                    count: preview.memberCount,
                                    max: preview.maxMembers
                                })
                            }}
                        </p>
                    </div>
                </header>
                <p v-if="store.family" class="family-join__hint">{{ t('familyPage.join.alreadyInFamily', { name: store.family.name }) }}</p>
                <p v-else-if="preview.isFull" class="family-join__hint">{{ t('familyPage.join.full') }}</p>
                <p v-else class="family-join__hint">{{ t('familyPage.join.confirmHint') }}</p>
                <div class="family-join__actions">
                    <RouterLink :to="FAMILY_PATH" class="su-btn su-btn--ghost">{{ t('common.cancel') }}</RouterLink>
                    <button
                        type="button"
                        class="su-btn su-btn--ink"
                        :disabled="store.acting || preview.isFull || !!store.family"
                        data-test="family-join-submit"
                        @click="join"
                    >
                        {{ t('familyPage.join.confirm') }}
                    </button>
                </div>
            </section>
            <RouterLink v-else :to="FAMILY_PATH" class="su-btn">{{ t('familyPage.join.back') }}</RouterLink>
        </template>
    </AppPageShell>
</template>

<style scoped>
.family-join {
    max-width: 560px;
}

.family-join__hint {
    margin: 12px 0;
    color: var(--gray);
    font-size: 14px;
}

.family-join__actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
}
</style>
