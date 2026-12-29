<script setup lang="ts">
/**
 * Liste des règles de catégorisation, dans l'ordre où elles sont essayées : texte reconnu, conditions et ce que la
 * règle pose. Création, modification, suppression, et application aux transactions existantes.
 */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { PencilIcon, PlayerPlayIcon, SendIcon, TrashIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import { useTiersStore } from '@/features/tiers/stores/tiers-store';
import { undoable } from '@/features/undo/undo';
import { categorizationRulesApi } from '@/features/categorization-rules/api';
import { matchesRuleSearch } from '@/features/categorization-rules/payload';
import type { CategorizationRule } from '@/features/categorization-rules/types';
import RuleApplyModal from '@/features/categorization-rules/components/RuleApplyModal.vue';
import RuleFormModal from '@/features/categorization-rules/components/RuleFormModal.vue';
import ExchangeSendModal from '@/features/exchanges/components/ExchangeSendModal.vue';
import { useFamilyManagement } from '@/features/family/sharing';

const props = defineProps<{
    search?: string | null;
}>();

/** « Envoyer à… » (roadmap Échanges, phase 8) : copie remise à un ami ou un membre du foyer. */
const sendTarget = ref<CategorizationRule | null>(null);
const sendOpen = computed({
    get: () => !!sendTarget.value,
    set: (value: boolean) => {
        if (!value) sendTarget.value = null;
    }
});

const emit = defineEmits<{
    loaded: [count: number];
}>();

const { t, n } = useI18n();
const categoriesStore = useCategoriesStore();
const tiersStore = useTiersStore();
const { canManage } = useFamilyManagement();

const rules = ref<CategorizationRule[]>([]);
const loading = ref(false);
const initialized = ref(false);
const acting = ref(false);
const error = ref<string | null>(null);
const createOpen = ref(false);
const editTarget = ref<CategorizationRule | null>(null);
const deleteTarget = ref<CategorizationRule | null>(null);
const applyOpen = ref(false);
const applyTarget = ref<CategorizationRule | null>(null);

const editOpen = computed({
    get: () => !!editTarget.value,
    set: (value: boolean) => {
        if (!value) editTarget.value = null;
    }
});
const deleteOpen = computed({
    get: () => !!deleteTarget.value,
    set: (value: boolean) => {
        if (!value) deleteTarget.value = null;
    }
});

const visible = computed(() => {
    const needle = props.search?.trim() ?? '';
    return needle ? rules.value.filter((rule) => matchesRuleSearch(rule, needle)) : rules.value;
});

const hasActive = computed(() => rules.value.some((rule) => rule.isActive));

async function load() {
    loading.value = true;
    error.value = null;
    try {
        rules.value = (await categorizationRulesApi.list()).items;
        initialized.value = true;
        emit('loaded', rules.value.length);
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
    } finally {
        loading.value = false;
    }
}

onMounted(() => {
    void load();
    void categoriesStore.loadList().catch(() => undefined);
    void tiersStore.loadList().catch(() => undefined);
});

function money(value: number): string {
    return n(value, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function conditions(rule: CategorizationRule): string {
    const parts = [t(`rulesPage.sens.${rule.sens}`)];
    if (rule.minAmount !== null && rule.maxAmount !== null) {
        parts.push(t('rulesPage.list.between', { min: money(rule.minAmount), max: money(rule.maxAmount) }));
    } else if (rule.minAmount !== null) {
        parts.push(t('rulesPage.list.from', { min: money(rule.minAmount) }));
    } else if (rule.maxAmount !== null) {
        parts.push(t('rulesPage.list.upTo', { max: money(rule.maxAmount) }));
    }
    return parts.join(' · ');
}

function effects(rule: CategorizationRule): string {
    const parts: string[] = [];
    if (rule.categoryPublicId) parts.push(categoriesStore.findByPublicId(rule.categoryPublicId)?.name ?? t('rulesPage.list.category'));
    if (rule.tierPublicId) parts.push(tiersStore.findByPublicId(rule.tierPublicId)?.name ?? t('rulesPage.list.tier'));
    if (rule.taxNature) parts.push(t(`taxNatures.${rule.taxNature}`));
    return parts.length ? parts.join(' · ') : t('rulesPage.list.nothing');
}

function openApply(rule: CategorizationRule | null) {
    applyTarget.value = rule;
    applyOpen.value = true;
}

async function confirmDelete() {
    const target = deleteTarget.value;
    if (!target) return;
    acting.value = true;
    error.value = null;
    try {
        await undoable('ruleDeleted', (undoId) => categorizationRulesApi.remove(target.publicId, undoId), load);
        deleteTarget.value = null;
        await load();
    } catch (e: unknown) {
        deleteTarget.value = null;
        error.value = AppError.fromUnknown(e).status === 404 ? t('rulesPage.errors.notFound') : getErrorMessage(e);
        if (AppError.fromUnknown(e).status === 404) void load();
    } finally {
        acting.value = false;
    }
}

defineExpose({
    openCreate: () => {
        createOpen.value = true;
    },
    openApplyAll: () => openApply(null),
    hasActive
});
</script>

<template>
    <div>
        <AppAlert v-if="error" type="error" class="su-alert" closable @dismiss="error = null">{{ error }}</AppAlert>

        <AppLoading v-if="loading && !initialized" />
        <div v-else-if="!visible.length" class="su-empty">
            <p>{{ props.search?.trim() ? t('rulesPage.empty.filtered') : t('rulesPage.empty.list') }}</p>
        </div>
        <div v-else class="rules-list">
            <div
                v-for="rule in visible"
                :key="rule.publicId"
                class="rule-row"
                :class="{ 'rule-row--off': !rule.isActive }"
                :data-rule-id="rule.publicId"
            >
                <div class="rule-row__main">
                    <p class="rule-row__name">
                        <button v-if="canManage(rule)" type="button" class="su-card-open" :disabled="acting" @click="editTarget = rule">
                            {{ rule.name }}
                        </button>
                        <template v-else>{{ rule.name }}</template>
                        <span v-if="!rule.isActive" class="rule-row__off">{{ t('rulesPage.list.inactive') }}</span>
                    </p>
                    <p class="rule-row__detail">
                        {{ t('rulesPage.list.contains', { text: rule.labelContains }) }} · {{ conditions(rule) }}
                    </p>
                    <p class="rule-row__effect">→ {{ effects(rule) }}</p>
                </div>
                <span v-if="rule.priority" class="rule-row__priority">{{ t('rulesPage.list.priority', { priority: rule.priority }) }}</span>
                <div class="rule-row__actions">
                    <button
                        type="button"
                        class="su-orb"
                        :disabled="acting"
                        :aria-label="t('rulesPage.actions.apply')"
                        @click="openApply(rule)"
                    >
                        <PlayerPlayIcon :size="16" stroke-width="1.6" />
                    </button>
                    <button
                        v-if="rule.categoryPublicId"
                        type="button"
                        class="su-orb"
                        :disabled="acting"
                        :aria-label="t('exchanges.send.sendTo')"
                        data-test="rule-send"
                        @click="sendTarget = rule"
                    >
                        <SendIcon :size="16" stroke-width="1.6" />
                    </button>
                    <button
                        v-if="canManage(rule)"
                        type="button"
                        class="su-orb"
                        :disabled="acting"
                        :aria-label="t('rulesPage.actions.edit')"
                        @click="editTarget = rule"
                    >
                        <PencilIcon :size="16" stroke-width="1.6" />
                    </button>
                    <button
                        v-if="canManage(rule)"
                        type="button"
                        class="su-orb su-orb--danger"
                        :disabled="acting"
                        :aria-label="t('rulesPage.actions.delete')"
                        @click="deleteTarget = rule"
                    >
                        <TrashIcon :size="16" stroke-width="1.6" />
                    </button>
                </div>
            </div>
        </div>

        <RuleFormModal v-model="createOpen" @saved="load" />
        <RuleFormModal v-model="editOpen" :rule="editTarget" @saved="load" />
        <RuleApplyModal v-model="applyOpen" :rule="applyTarget" />
        <ExchangeSendModal v-if="sendTarget" v-model="sendOpen" :rules="[sendTarget.publicId]" />

        <AppConfirmationModal
            v-model="deleteOpen"
            :title="t('rulesPage.deleteModal.title')"
            :message="t('rulesPage.deleteModal.body')"
            :confirm-label="t('rulesPage.actions.delete')"
            confirm-color="error"
            :loading="acting"
            @confirm="confirmDelete"
        />
    </div>
</template>

<style scoped>
.rules-list {
    display: flex;
    flex-direction: column;
    width: 100%;
    border-bottom: 1px solid var(--line);
}

.rule-row {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 64px;
    padding: 10px 8px;
    border-top: 1px solid var(--line);
    transition: background 0.15s var(--ease);
}

.rule-row:hover {
    background: var(--soft);
}

.rule-row--off .rule-row__main {
    opacity: 0.6;
}

.rule-row__main {
    flex: 1 1 auto;
    min-width: 0;
}

.rule-row__name,
.rule-row__detail,
.rule-row__effect {
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.rule-row__name {
    font-size: 14px;
    font-weight: 700;
}

.rule-row__off {
    margin-left: 8px;
    font-size: 12px;
    font-weight: 500;
    color: var(--gray);
}

.rule-row__detail,
.rule-row__effect {
    font-size: 13px;
    color: var(--gray);
}

.rule-row__priority {
    flex: none;
    font-size: 12px;
    color: var(--gray);
    font-variant-numeric: tabular-nums;
}

.rule-row__actions {
    display: flex;
    flex: none;
    gap: 2px;
    opacity: 0;
    transition: opacity 0.15s var(--ease);
}

.rule-row:hover .rule-row__actions,
.rule-row:focus-within .rule-row__actions {
    opacity: 1;
}

@media (hover: none) {
    .rule-row__actions {
        opacity: 1;
    }
}

@media (max-width: 600px) {
    .rule-row {
        flex-wrap: wrap;
        gap: 4px 14px;
    }

    .rule-row__main {
        flex-basis: 200px;
    }

    .rule-row__name,
    .rule-row__detail,
    .rule-row__effect {
        white-space: normal;
        overflow-wrap: anywhere;
    }

    .rule-row__actions {
        margin-left: auto;
    }
}
</style>
