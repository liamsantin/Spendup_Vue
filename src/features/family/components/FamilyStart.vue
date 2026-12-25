<script setup lang="ts">
/**
 * Sans foyer : invitations reçues en tête, puis « Créer mon foyer » et « Rejoindre un foyer » (code ou lien).
 */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import FriendListItem from '@/features/friends/components/FriendListItem.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import PlanUpsell from '@/features/subscription/components/PlanUpsell.vue';
import {
    FAMILY_CURRENCIES,
    FAMILY_DESCRIPTION_MAX_LENGTH,
    FAMILY_NAME_MAX_LENGTH,
    familyJoinPath,
    isValidFamilyCode,
    normalizeFamilyCode
} from '@/features/family/rules';
import { useFamilyStore } from '@/features/family/stores/family-store';
import { getFriendDisplayName } from '@/features/friends/display-name';
import { resolveFormatLocale, userCurrency } from '@/features/user-settings/display-preferences';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const { t, locale } = useI18n();
const router = useRouter();
const store = useFamilyStore();

const name = ref('');
const description = ref('');
const currency = ref<string>(userCurrency());
const code = ref('');

const currencyItems = FAMILY_CURRENCIES.map((value) => ({ title: value, value }));
const canCreate = computed(() => name.value.trim().length > 0 && !store.acting);
const codeValid = computed(() => isValidFamilyCode(code.value));

function formatDate(value: string) {
    return new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { dateStyle: 'medium' }).format(new Date(value));
}

async function create() {
    if (!canCreate.value) return;
    try {
        await store.create({ name: name.value.trim(), description: description.value.trim() || null, currency: currency.value });
    } catch {
        // erreur via store.error
    }
}

function openCode() {
    if (!codeValid.value) return;
    void router.push(familyJoinPath(normalizeFamilyCode(code.value)));
}

async function accept(invitationPublicId: string) {
    try {
        await store.accept(invitationPublicId);
    } catch {
        // erreur via store.error
    }
}

async function decline(invitationPublicId: string) {
    try {
        await store.decline(invitationPublicId);
    } catch {
        // erreur via store.error
    }
}
</script>

<template>
    <div class="family-start">
        <section v-if="store.received.length" class="su-section">
            <header class="su-section__head">
                <div>
                    <h2>{{ t('familyPage.received.title') }}</h2>
                    <p>{{ t('familyPage.received.subtitle') }}</p>
                </div>
            </header>
            <FriendListItem
                v-for="(invitation, i) in store.received"
                :key="invitation.invitationPublicId"
                variant="glass"
                :index="i"
                :user="invitation.invitedBy ?? invitation.owner"
                :subtitle="
                    t('familyPage.received.line', {
                        family: invitation.familyName,
                        owner: getFriendDisplayName(invitation.owner),
                        count: invitation.memberCount,
                        date: formatDate(invitation.invitedAt)
                    })
                "
            >
                <template #actions>
                    <button
                        class="su-btn su-btn--sm su-btn--ink"
                        type="button"
                        :disabled="store.acting"
                        @click="accept(invitation.invitationPublicId)"
                    >
                        {{ t('familyPage.actions.accept') }}
                    </button>
                    <button
                        class="su-btn su-btn--sm"
                        type="button"
                        :disabled="store.acting"
                        @click="decline(invitation.invitationPublicId)"
                    >
                        {{ t('familyPage.actions.decline') }}
                    </button>
                </template>
            </FriendListItem>
        </section>

        <div class="su-split">
            <section class="su-section">
                <header class="su-section__head">
                    <div>
                        <h2>{{ t('familyPage.create.title') }}</h2>
                        <p>{{ t('familyPage.create.subtitle') }}</p>
                    </div>
                </header>
                <form class="family-form" @submit.prevent="create">
                    <label class="family-form__label" for="family-create-name">{{ t('familyPage.fields.name') }}</label>
                    <AppTextField
                        id="family-create-name"
                        v-model="name"
                        variant="outlined"
                        hide-details="auto"
                        :maxlength="FAMILY_NAME_MAX_LENGTH"
                        :placeholder="t('familyPage.fields.namePlaceholder')"
                    />
                    <label class="family-form__label" for="family-create-description">{{ t('familyPage.fields.description') }}</label>
                    <AppTextarea
                        id="family-create-description"
                        v-model="description"
                        variant="outlined"
                        rows="2"
                        auto-grow
                        hide-details="auto"
                        :maxlength="FAMILY_DESCRIPTION_MAX_LENGTH"
                    />
                    <AppSelect
                        v-model="currency"
                        :items="currencyItems"
                        item-title="title"
                        item-value="value"
                        :label="t('familyPage.fields.currency')"
                        hide-details
                    />
                    <p class="family-form__hint">{{ t('familyPage.create.hint') }}</p>
                    <PlanUpsell
                        v-if="store.planRequired"
                        compact
                        data-test="family-plan-upsell"
                        :feature-code="store.planRequired.featureCode"
                        :required-plan-code="store.planRequired.requiredPlanCode"
                        :feature-name="t('familyPage.plan.createFeature')"
                    />
                    <div class="family-form__actions">
                        <button type="submit" class="su-btn su-btn--ink" :disabled="!canCreate">
                            {{ t('familyPage.create.submit') }}
                        </button>
                    </div>
                </form>
            </section>

            <section class="su-section">
                <header class="su-section__head">
                    <div>
                        <h2>{{ t('familyPage.join.title') }}</h2>
                        <p>{{ t('familyPage.join.subtitle') }}</p>
                    </div>
                </header>
                <form class="family-form" @submit.prevent="openCode">
                    <label class="family-form__label" for="family-join-code">{{ t('familyPage.join.codeLabel') }}</label>
                    <AppTextField
                        id="family-join-code"
                        v-model="code"
                        variant="outlined"
                        hide-details="auto"
                        autocomplete="off"
                        :placeholder="t('familyPage.join.codePlaceholder')"
                        :maxlength="12"
                    />
                    <p class="family-form__hint">{{ t('familyPage.join.hint') }}</p>
                    <div class="family-form__actions">
                        <button type="submit" class="su-btn su-btn--ink" :disabled="!codeValid">
                            {{ t('familyPage.join.submit') }}
                        </button>
                    </div>
                </form>
            </section>
        </div>
    </div>
</template>

<style scoped>
.family-start {
    display: grid;
    /* minmax(0, …) : la phrase d’une invitation se coupe au lieu de pousser « Refuser » hors de l’écran */
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
}

.family-form {
    display: grid;
    gap: 10px;
}

.family-form__label {
    color: var(--ink);
    font-size: 13px;
}

.family-form__hint {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
    line-height: 1.45;
}

.family-form__actions {
    display: flex;
    justify-content: flex-end;
}
</style>
