<script setup lang="ts">
/**
 * Nature fiscale d'une transaction existante : suggestion de la catégorie à confirmer en un geste,
 * ou nature choisie / écartée. Chaque geste est enregistré tout de suite (route dédiée), à part du
 * formulaire : il ne touche ni le montant ni les mouvements.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { taxNaturesApi } from '@/features/categories/api';
import { taxNatureCodesForType } from '@/features/categories/tax-natures';
import { resolveTaxNature, type SetTransactionTaxNaturePayload, type TransactionTaxNatureStatus } from '@/features/transactions/tax-nature';
import type { TransactionType } from '@/features/transactions/types';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = defineProps<{
    taxNature: string | null | undefined;
    taxNatureStatus: TransactionTaxNatureStatus | null | undefined;
    /** Enfant gardé déjà enregistré (nature « garde »). */
    taxBeneficiary?: string | null;
    /** Nature par défaut de la catégorie choisie dans le formulaire. */
    categoryNature: string | null | undefined;
    /** Tiers de la transaction : sert à suggérer une nature quand ni geste ni catégorie n'en donnent. */
    tierPublicId?: string | null;
    /** Transaction enregistrée : une règle de catégorisation qui la reconnaît peut proposer sa nature. */
    transactionPublicId?: string | null;
    transactionType: TransactionType;
    disabled?: boolean;
}>();

const emit = defineEmits<{
    change: [payload: SetTransactionTaxNaturePayload];
}>();

const { t } = useI18n();
const choosing = ref(false);
const chosen = ref('');
const beneficiary = ref(props.taxBeneficiary ?? '');
watch(
    () => props.taxBeneficiary,
    (value) => {
        beneficiary.value = value ?? '';
    }
);

/** Suggestion hors catégorie : la règle qui reconnaît la transaction, sinon le tiers. */
const extraSuggestion = ref<{ code: string; hint: string } | null>(null);

const effective = computed(() =>
    resolveTaxNature({ taxNature: props.taxNature, taxNatureStatus: props.taxNatureStatus }, props.categoryNature)
);

async function ruleSuggestion(transactionPublicId: string | null | undefined) {
    if (!transactionPublicId) return null;
    const result = await taxNaturesApi.suggestFromRules(transactionPublicId);
    return result.taxNature
        ? { code: result.taxNature, hint: t('transactionsPage.taxNature.ruleSource', { name: result.ruleName ?? '' }) }
        : null;
}

async function tierSuggestion(tierPublicId: string | null | undefined, type: TransactionType) {
    if (!tierPublicId) return null;
    const result = await taxNaturesApi.suggestForTier(tierPublicId, type);
    return result.taxNature && result.source
        ? { code: result.taxNature, hint: t(`transactionsPage.taxNature.tierSource.${result.source}`) }
        : null;
}

/**
 * Suggestion de la règle, sinon du tiers : seulement sans nature ni suggestion de la catégorie ; une erreur réseau la
 * laisse simplement absente. Une réponse dépassée par un changement plus récent est ignorée.
 */
let suggestionRequest = 0;
watch(
    () => [props.transactionPublicId, props.tierPublicId, props.transactionType, effective.value.state] as const,
    async ([transactionPublicId, tierPublicId, type, state]) => {
        const request = ++suggestionRequest;
        extraSuggestion.value = null;
        if (state !== 'none' || type === 'transfert') return;
        let found: { code: string; hint: string } | null = null;
        try {
            found = (await ruleSuggestion(transactionPublicId)) ?? (await tierSuggestion(tierPublicId, type));
        } catch {
            found = null;
        }
        if (request === suggestionRequest) extraSuggestion.value = found;
    },
    { immediate: true }
);

function confirmExtraSuggestion() {
    if (extraSuggestion.value) emit('change', { taxNature: extraSuggestion.value.code });
}

const label = computed(() => (effective.value.code ? t(`taxNatures.${effective.value.code}`) : null));

const items = computed(() =>
    taxNatureCodesForType(props.transactionType === 'revenu' ? 'revenu' : 'depense').map((code) => ({
        title: t(`taxNatures.${code}`),
        value: code
    }))
);

function confirmSuggestion() {
    if (effective.value.code) emit('change', { taxNature: effective.value.code });
}

function startChoosing() {
    chosen.value = effective.value.code ?? '';
    choosing.value = true;
}

/** Le choix s'applique dès la sélection : pas de second bouton à trouver sous la liste. */
function pick(value: unknown) {
    if (typeof value !== 'string' || !value) return;
    chosen.value = value;
    emit('change', { taxNature: value });
    choosing.value = false;
}

const isChildcare = computed(() => effective.value.state === 'confirmed' && effective.value.code === 'childcare');

function saveBeneficiary() {
    emit('change', { taxNature: 'childcare', beneficiary: beneficiary.value.trim() || null });
}

function dismiss() {
    emit('change', { taxNature: null, dismissed: true });
    choosing.value = false;
}

function reset() {
    emit('change', { taxNature: null });
    choosing.value = false;
}
</script>

<template>
    <section class="tx-tax-nature" :aria-label="t('transactionsPage.taxNature.title')">
        <div class="tx-tax-nature__head">
            <span class="tx-tax-nature__title">{{ t('transactionsPage.taxNature.title') }}</span>
            <span class="tx-tax-nature__state" :class="`is-${effective.state}`">
                {{ t(`transactionsPage.taxNature.states.${effective.state}`) }}
            </span>
        </div>

        <p v-if="label" class="tx-tax-nature__value">{{ label }}</p>
        <div v-else-if="extraSuggestion" class="tx-tax-nature__choose" data-test="tx-tax-tier-suggestion">
            <p class="tx-tax-nature__value">{{ t(`taxNatures.${extraSuggestion.code}`) }}</p>
            <p class="tx-tax-nature__hint">{{ extraSuggestion.hint }}</p>
            <div class="tx-tax-nature__actions">
                <button type="button" class="su-btn su-btn--ink su-btn--sm" :disabled="disabled" @click="confirmExtraSuggestion">
                    {{ t('transactionsPage.taxNature.confirm') }}
                </button>
            </div>
        </div>
        <p v-else class="tx-tax-nature__hint">{{ t('transactionsPage.taxNature.noneHint') }}</p>

        <div v-if="isChildcare" class="tx-tax-nature__choose" data-test="tx-tax-beneficiary">
            <AppTextField
                v-model="beneficiary"
                color="primary"
                variant="outlined"
                density="compact"
                hide-details
                maxlength="100"
                :label="t('transactionsPage.taxNature.beneficiary')"
                :placeholder="t('transactionsPage.taxNature.beneficiaryHint')"
                :disabled="disabled"
                @keydown.enter.prevent="saveBeneficiary"
            />
            <div class="tx-tax-nature__actions">
                <button type="button" class="su-btn su-btn--ink su-btn--sm" :disabled="disabled" @click="saveBeneficiary">
                    {{ t('transactionsPage.taxNature.beneficiarySave') }}
                </button>
            </div>
        </div>

        <div v-if="choosing" class="tx-tax-nature__choose">
            <AppSelect
                :model-value="chosen"
                :items="items"
                :label="t('transactionsPage.taxNature.choose')"
                hide-details
                @update:model-value="pick"
            />
            <div class="tx-tax-nature__actions">
                <button type="button" class="su-btn su-btn--ghost su-btn--sm" :disabled="disabled" @click="choosing = false">
                    {{ t('common.cancel') }}
                </button>
            </div>
        </div>

        <div v-else class="tx-tax-nature__actions">
            <button
                v-if="effective.state === 'suggested'"
                type="button"
                class="su-btn su-btn--ink su-btn--sm"
                :disabled="disabled"
                @click="confirmSuggestion"
            >
                {{ t('transactionsPage.taxNature.confirm') }}
            </button>
            <button type="button" class="su-btn su-btn--ghost su-btn--sm" :disabled="disabled" @click="startChoosing">
                {{ effective.code ? t('transactionsPage.taxNature.change') : t('transactionsPage.taxNature.choose') }}
            </button>
            <button
                v-if="effective.state === 'suggested' || effective.state === 'confirmed'"
                type="button"
                class="su-btn su-btn--ghost su-btn--sm"
                :disabled="disabled"
                @click="dismiss"
            >
                {{ t('transactionsPage.taxNature.dismiss') }}
            </button>
            <button
                v-if="effective.state === 'confirmed' || effective.state === 'dismissed'"
                type="button"
                class="su-btn su-btn--ghost su-btn--sm"
                :disabled="disabled"
                @click="reset"
            >
                {{ t('transactionsPage.taxNature.reset') }}
            </button>
        </div>
    </section>
</template>

<style scoped>
.tx-tax-nature {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid var(--line);
}

.tx-tax-nature__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
}

.tx-tax-nature__title {
    font-size: 14px;
    color: var(--ink);
}

.tx-tax-nature__state {
    font-size: 12px;
    color: var(--gray);
}

.tx-tax-nature__state.is-confirmed {
    color: var(--ink);
}

.tx-tax-nature__value {
    margin: 0;
    font-size: 14px;
    color: var(--ink);
}

.tx-tax-nature__hint {
    margin: 0;
    font-size: 13px;
    color: var(--gray);
}

.tx-tax-nature__choose {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.tx-tax-nature__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}
</style>
