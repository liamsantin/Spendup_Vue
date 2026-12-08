<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { BuildingBankIcon, FileDescriptionIcon, ListSearchIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppModalPanelScroll from '@/components/shared/modal/AppModalPanelScroll.vue';
import AppModalTabs from '@/components/shared/modal/AppModalTabs.vue';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import AliasManager from '@/features/aliases/components/AliasManager.vue';
import { aliasesApi } from '@/features/aliases/api';
import type { UpdateAliasPayload } from '@/features/aliases/types';
import { useTiersStore } from '@/features/tiers/stores/tiers-store';
import {
    buildCreateTierPayload,
    buildUpdateTierPayload,
    emptyTierFormFields,
    isTierFormDirty,
    tierToFormFields,
    type TierFormFields,
    type TierPayloadErrorCode
} from '@/features/tiers/payload';
import { TIER_NATURES, type Tier, type TierNature, type TierRole } from '@/features/tiers/types';
import TierForm, { type TierFormFieldErrors } from '@/features/tiers/components/forms/TierForm.vue';
import TierBankForm, { type TierBankFormFieldErrors } from '@/features/tiers/components/forms/TierBankForm.vue';
import TierNatureChoice from '@/features/tiers/components/forms/TierNatureChoice.vue';

const props = defineProps<{
    modelValue: boolean;
    tier?: Tier | null;
    /** Pré-remplit le nom (création rapide depuis un sélecteur). */
    defaultName?: string | null;
    defaultNature?: TierNature | null;
    /** Rôles pré-cochés à la création (ex. `banque` depuis la page Banques). */
    defaultRoles?: TierRole[];
    /**
     * Page Banques : le tier est forcément une banque. Volet activé et sans interrupteur,
     * création ouverte sur l’onglet « Banque » (choix de l’établissement, qui pré-remplit le nom).
     */
    lockBank?: boolean;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    saved: [tier: Tier];
}>();

const { t } = useI18n();
const store = useTiersStore();

const isEdit = ref(false);
const editTier = ref<Tier | null>(null);
const createStep = ref<'nature' | 'form'>('nature');
const activeTab = ref<'details' | 'bank' | 'aliases'>('details');
const aliasCount = ref<number | null>(null);
/** Création : alias saisis avant l’existence du tiers, créés juste après l’enregistrement. */
const aliasDrafts = ref<UpdateAliasPayload[]>([]);

/**
 * Onglet « Banque » : en modification, ou à la création depuis la page Banques (volet imposé).
 * À la création d’un tiers quelconque, le volet banque s’active plus tard depuis la fiche.
 */
const showBankTab = computed(() => isEdit.value || !!props.lockBank);

const editTabs = computed(() => [
    { value: 'details' as const, label: t('tiersPage.form.tabs.details'), icon: FileDescriptionIcon },
    ...(showBankTab.value ? [{ value: 'bank' as const, label: t('tiersPage.form.tabs.bank'), icon: BuildingBankIcon }] : []),
    { value: 'aliases' as const, label: t('tiersPage.form.tabs.aliases'), icon: ListSearchIcon, chip: aliasCount.value || undefined }
]);

const natureItems = computed(() => TIER_NATURES.map((value) => ({ title: t(`tiersPage.natures.${value}`), value })));

const localError = reactive({ message: null as string | null });
const fieldErrors = reactive<TierFormFieldErrors & TierBankFormFieldErrors>({});

const form = reactive<TierFormFields>(emptyTierFormFields());

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const natureHint = computed(() =>
    isEdit.value && editTier.value && form.nature !== editTier.value.nature ? t('tiersPage.form.natureChangeHint') : null
);

const pickingNature = computed(() => !isEdit.value && createStep.value === 'nature');

const modalTitle = computed(() => {
    if (isEdit.value) return props.lockBank ? t('banksPage.form.editTitle') : t('tiersPage.form.editTitle');
    if (props.lockBank) return t('banksPage.form.createTitle');
    if (pickingNature.value) return t('tiersPage.form.pickNatureTitle');
    return t(`tiersPage.form.createTitles.${form.nature}`);
});

const modalSubtitle = computed(() => {
    if (props.lockBank) return t('banksPage.form.subtitle');
    if (isEdit.value) return t('tiersPage.form.subtitle');
    if (pickingNature.value) return t('tiersPage.form.pickNatureSubtitle');
    return t('tiersPage.form.createSubtitle');
});

const canSave = computed(() => {
    if (pickingNature.value) return false;
    if (!isEdit.value || !editTier.value) return true;
    return isTierFormDirty(editTier.value, form);
});

function clearFieldErrors() {
    for (const key of Object.keys(fieldErrors) as (keyof (TierFormFieldErrors & TierBankFormFieldErrors))[]) {
        fieldErrors[key] = null;
    }
}

function applyPayloadErrors(code: TierPayloadErrorCode, field?: string) {
    const message = t(`tiersPage.form.errors.${code}`);
    if (field) {
        activeTab.value = field.startsWith('bank') ? 'bank' : 'details';
        (fieldErrors as Record<string, string | null>)[field] = message;
        return;
    }
    localError.message = message;
}

function assignForm(next: TierFormFields) {
    form.name = next.name;
    form.nature = next.nature;
    form.email = next.email;
    form.phone = next.phone;
    form.website = next.website;
    form.notes = next.notes;
    form.roles = [...next.roles];
    form.person = { ...next.person };
    form.company = { ...next.company };
    form.organization = { ...next.organization };
    form.bank = { ...next.bank };
}

function applyCreateDefaults(nature: TierNature, name: string) {
    const next = emptyTierFormFields(nature);
    next.name = name;
    next.roles = props.lockBank ? ['banque'] : [...(props.defaultRoles ?? [])];
    next.bank.enabled = !!props.lockBank;
    assignForm(next);
}

function pickNature(nature: TierNature) {
    const kept = {
        name: form.name.trim() || props.defaultName?.trim() || '',
        email: form.email,
        phone: form.phone,
        website: form.website,
        iban: form.iban,
        notes: form.notes,
        bank: { ...form.bank }
    };
    applyCreateDefaults(nature, kept.name);
    form.bank = kept.bank;
    form.email = kept.email;
    form.phone = kept.phone;
    form.website = kept.website;
    form.iban = kept.iban;
    form.notes = kept.notes;
    createStep.value = 'form';
}

function resetForm() {
    localError.message = null;
    clearFieldErrors();
    const tier = editTier.value;
    if (tier) {
        createStep.value = 'form';
        assignForm(tierToFormFields(tier));
        if (props.lockBank) {
            // Page Banques : le tier est une banque, avec le seul rôle « Banque ».
            form.bank.enabled = true;
            form.roles = ['banque'];
        }
        return;
    }
    const defaultName = props.defaultName?.trim() || '';
    if (props.defaultNature) {
        createStep.value = 'form';
        applyCreateDefaults(props.defaultNature, defaultName);
        return;
    }
    createStep.value = 'nature';
    applyCreateDefaults('company', defaultName);
}

watch(
    () => props.modelValue,
    (value) => {
        if (!value) return;
        isEdit.value = !!props.tier;
        editTier.value = props.tier ?? null;
        activeTab.value = props.lockBank && !props.tier ? 'bank' : 'details';
        aliasCount.value = null;
        aliasDrafts.value = [];
        resetForm();
    }
);

async function createDraftAliases(tierPublicId: string) {
    const results = await Promise.allSettled(aliasDrafts.value.map((d) => aliasesApi.create('tier', tierPublicId, d)));
    return results.filter((r) => r.status === 'rejected').length;
}

async function onSave() {
    if (pickingNature.value || (isEdit.value && !canSave.value)) return;
    localError.message = null;
    clearFieldErrors();
    const context = { knownTiers: store.allKnownItems(), excludePublicId: editTier.value?.publicId ?? null };
    const built = isEdit.value ? buildUpdateTierPayload(form, context) : buildCreateTierPayload(form, context);
    if (!built.ok) {
        applyPayloadErrors(built.code, built.field);
        return;
    }
    try {
        const saved = isEdit.value && editTier.value ? await store.updateTier(editTier.value.publicId, form) : await store.createTier(form);
        const failed = isEdit.value ? 0 : await createDraftAliases(saved.publicId);
        emit('saved', saved);
        if (failed) {
            // Le tiers existe : on bascule en édition pour laisser corriger les alias restants.
            isEdit.value = true;
            editTier.value = saved;
            activeTab.value = 'aliases';
            aliasCount.value = null;
            localError.message = t('tiersPage.errors.aliasesPartial');
            return;
        }
        open.value = false;
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        if (err.status === 404) {
            localError.message = t('tiersPage.errors.notFound');
            return;
        }
        if (err.status === 400 && err.code && err.code in (fieldErrors as object)) {
            applyPayloadErrors(err.code as TierPayloadErrorCode);
        }
        localError.message = getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalTabs
        v-if="!pickingNature"
        v-model="open"
        v-model:tab="activeTab"
        :title="modalTitle"
        :subtitle="modalSubtitle"
        :tabs="editTabs"
        :max-width="640"
        :height="760"
    >
        <AppAlert v-if="localError.message" type="error" class="mb-4" closable @dismiss="localError.message = null">
            {{ localError.message }}
        </AppAlert>

        <template #panel-details>
            <AppModalPanelScroll>
                <TierForm
                    :form="form"
                    :is-edit="isEdit"
                    :nature-items="natureItems"
                    :field-errors="fieldErrors"
                    :nature-hint="natureHint"
                    :lock-nature="!isEdit || lockBank"
                    :show-roles="isEdit || lockBank"
                    :lock-identity="lockBank"
                    @change-nature="createStep = 'nature'"
                />
            </AppModalPanelScroll>
        </template>

        <template #panel-bank>
            <AppModalPanelScroll>
                <TierBankForm :form="form" :field-errors="fieldErrors" :locked="lockBank" />
            </AppModalPanelScroll>
        </template>

        <template #panel-aliases>
            <AppModalPanelScroll>
                <AliasManager v-if="editTier" target="tier" :owner-public-id="editTier.publicId" @count="aliasCount = $event" />
                <AliasManager
                    v-else
                    target="tier"
                    draft
                    :drafts="aliasDrafts"
                    @update:drafts="aliasDrafts = $event"
                    @count="aliasCount = $event"
                />
            </AppModalPanelScroll>
        </template>

        <template #footer="{ close }">
            <template v-if="activeTab !== 'aliases' || !isEdit">
                <button type="button" class="su-btn su-btn--ghost" :disabled="store.acting" @click="close">
                    {{ t('common.cancel') }}
                </button>
                <button type="button" class="su-btn su-btn--ink" :disabled="store.acting || !canSave" @click="onSave">
                    {{ t('common.save') }}
                </button>
            </template>
            <button v-else type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.close') }}</button>
        </template>
    </AppModalTabs>
    <AppModalBase
        v-else
        v-model="open"
        :title="modalTitle"
        :subtitle="modalSubtitle"
        :max-width="520"
        :height="560"
        :show-footer="false"
        scrollable
        mobile-layout="fullscreen"
    >
        <AppAlert v-if="localError.message" type="error" class="mb-4" closable @dismiss="localError.message = null">
            {{ localError.message }}
        </AppAlert>

        <TierNatureChoice @select="pickNature" />
    </AppModalBase>
</template>
