<script setup lang="ts">
/** Fenêtre de création d'une déclaration vide : année, canton, nom, couple et identité. */
defineOptions({ name: 'TaxCreateModal' });

import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import { familyApi } from '@/features/family/api';
import type { FamilyMember } from '@/features/family/types';
import { useCantonItems } from '@/features/tax/cantons';
import TaxIdentityFields from '@/features/tax/components/TaxIdentityFields.vue';
import { cleanIdentity, emptyIdentity } from '@/features/tax/identity';
import type { TaxIdentity } from '@/features/tax/types';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

export interface TaxCreatePayload {
    year: number;
    canton: string;
    name: string | null;
    couple: boolean;
    person1: TaxIdentity;
    person2: TaxIdentity | null;
    joint: boolean;
    partnerMemberPublicId: string | null;
}

function memberLabel(member: FamilyMember): string {
    const user = member.user;
    return user.username || [user.firstName, user.name].filter(Boolean).join(' ').trim() || user.publicId;
}

const open = defineModel<boolean>({ required: true });

const props = defineProps<{
    saving: boolean;
    error: string;
    /** Canton proposé à l'ouverture. */
    defaultCanton: string;
}>();

const emit = defineEmits<{ submit: [payload: TaxCreatePayload] }>();

const { t } = useI18n();
const cantonItems = useCantonItems();

const year = ref(new Date().getFullYear());
const canton = ref(props.defaultCanton);
const name = ref('');
const couple = ref(false);
const joint = ref(false);
const partnerMemberPublicId = ref<string | null>(null);
const canJoint = ref(false);
const partners = ref<{ title: string; value: string }[]>([]);
const person1 = ref<TaxIdentity>(emptyIdentity());
const person2 = ref<TaxIdentity>(emptyIdentity());
const partnerItems = computed(() => partners.value);

// Chaque ouverture repart d'un formulaire neuf.
watch(open, (isOpen) => {
    if (!isOpen) return;
    year.value = new Date().getFullYear();
    canton.value = props.defaultCanton;
    name.value = '';
    couple.value = false;
    joint.value = false;
    partnerMemberPublicId.value = null;
    person1.value = emptyIdentity();
    person2.value = emptyIdentity();
    void loadPartners();
});

async function loadPartners() {
    canJoint.value = false;
    partners.value = [];
    try {
        const family = await familyApi.get();
        if (!family?.permissions.canManageResources) return;
        const list = await familyApi.members();
        partners.value = (list.members ?? [])
            .filter((member) => !member.isMe)
            .map((member) => ({
                title: memberLabel(member),
                value: member.memberPublicId
            }));
        canJoint.value = partners.value.length > 0;
    } catch {
        canJoint.value = false;
    }
}

function submit() {
    if (joint.value && !partnerMemberPublicId.value) return;
    emit('submit', {
        year: year.value,
        canton: canton.value,
        name: name.value.trim() || null,
        couple: joint.value ? false : couple.value,
        person1: cleanIdentity(person1.value),
        person2: !joint.value && couple.value ? cleanIdentity(person2.value) : null,
        joint: joint.value,
        partnerMemberPublicId: joint.value ? partnerMemberPublicId.value : null
    });
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="t('taxPage.createModal.title')"
        :subtitle="t('taxPage.createModal.subtitle')"
        :max-width="560"
        :height="640"
        scrollable
        mobile-layout="fullscreen"
    >
        <form id="tax-create-form" class="tax-form tax-form--modal" @submit.prevent="submit">
            <p v-if="error" class="tax-error" role="alert">{{ error }}</p>
            <div class="tax-form__row">
                <label class="tax-form__label" for="tax-create-name">{{ t('taxPage.name') }}</label>
                <div class="tax-form__field">
                    <AppTextField
                        id="tax-create-name"
                        v-model="name"
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                        maxlength="80"
                        :placeholder="t('taxPage.namePlaceholder')"
                    />
                </div>
            </div>
            <div class="tax-form__row">
                <label class="tax-form__label" for="tax-create-year">{{ t('taxPage.year') }}</label>
                <div class="tax-form__field">
                    <AppTextField
                        id="tax-create-year"
                        v-model.number="year"
                        type="number"
                        min="2000"
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                    />
                </div>
            </div>
            <div class="tax-form__row">
                <label class="tax-form__label" for="tax-create-canton">{{ t('taxPage.canton') }}</label>
                <div class="tax-form__field">
                    <AppSelect
                        id="tax-create-canton"
                        v-model="canton"
                        :items="cantonItems"
                        :label="t('taxPage.canton')"
                        hide-details="auto"
                    />
                </div>
            </div>
            <div v-if="canJoint" class="tax-form__row">
                <label class="tax-form__label" for="tax-create-joint">{{ t('taxPage.joint.label') }}</label>
                <div class="tax-form__field">
                    <AppSwitch id="tax-create-joint" v-model="joint" />
                    <p class="tax-muted">{{ t('taxPage.joint.hint') }}</p>
                </div>
            </div>
            <div v-if="joint" class="tax-form__row">
                <label class="tax-form__label" for="tax-create-partner">{{ t('taxPage.joint.partner') }}</label>
                <div class="tax-form__field">
                    <AppSelect
                        id="tax-create-partner"
                        v-model="partnerMemberPublicId"
                        :items="partnerItems"
                        :label="t('taxPage.joint.partner')"
                        hide-details="auto"
                    />
                </div>
            </div>
            <div v-if="!joint" class="tax-form__row">
                <label class="tax-form__label" for="tax-create-couple">{{ t('taxPage.couple') }}</label>
                <div class="tax-form__field">
                    <AppSwitch id="tax-create-couple" v-model="couple" />
                </div>
            </div>

            <h3 class="tax-form__legend">{{ t('taxPage.createModal.person1') }}</h3>
            <TaxIdentityFields v-model="person1" id-prefix="tax-create-p1" :fields="['officialName', 'firstName', 'municipality', 'job']" />

            <template v-if="couple && !joint">
                <h3 class="tax-form__legend">{{ t('taxPage.createModal.person2') }}</h3>
                <TaxIdentityFields v-model="person2" id-prefix="tax-create-p2" :fields="['officialName', 'firstName']" />
            </template>
        </form>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="saving" @click="close">
                {{ t('taxPage.cancel') }}
            </button>
            <button type="submit" form="tax-create-form" class="su-btn su-btn--ink" :disabled="saving || (joint && !partnerMemberPublicId)">
                {{ t('taxPage.create') }}
            </button>
        </template>
    </AppModalBase>
</template>
