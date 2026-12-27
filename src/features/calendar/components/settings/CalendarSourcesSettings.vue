<script setup lang="ts">
/**
 * Onglet Sources : profil de départ et réglage de chaque source (activation, mode d'affichage, montant minimum, rappel par
 * défaut, filtres comptes / catégories, partage avec la famille) et aperçu des 30 prochains jours.
 * Chaque changement est enregistré aussitôt (`PATCH /api/calendar/sources/{key}`).
 */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import { accountsApi } from '@/features/accounts/api';
import { isOwnActiveAccount } from '@/features/accounts/rights';
import { calendarApi } from '@/features/calendar/api';
import { categoriesApi } from '@/features/categories/api';
import { filterCategoryTreeByType } from '@/features/categories/format';
import type { Category, CategoryType } from '@/features/categories/types';
import {
    CALENDAR_DISPLAY_MODES,
    CALENDAR_PROFILES,
    type CalendarDisplayMode,
    type CalendarOccurrence,
    type CalendarProfile,
    type CalendarSourceSetting,
    type UpdateCalendarSourcePayload
} from '@/features/calendar/types';
import { getErrorMessage } from '@/utils/errors/app-error';
import AppSelectField from '@/components/shared/select-field/AppSelectField.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const { t } = useI18n();

const profile = ref<CalendarProfile>('equilibre');
const sources = ref<CalendarSourceSetting[]>([]);
const loading = ref(true);
const busy = ref(false);
const error = ref<string | null>(null);

const profileItems = computed(() => CALENDAR_PROFILES.map((value) => ({ title: t(`calendarPage.settings.profiles.${value}`), value })));
const modeItems = computed(() =>
    CALENDAR_DISPLAY_MODES.map((value) => ({ title: t(`calendarPage.settings.displayModes.${value}`), value }))
);

/** Délais de rappel proposés, en jours avant l'échéance ('' = aucun). */
const REMINDER_DAYS = [0, 1, 3, 7, 14];
const reminderItems = computed(() => [
    { title: t('calendarPage.settings.reminderSource.none'), value: '' },
    ...REMINDER_DAYS.map((days) => ({ title: t('calendarPage.settings.reminderSource.days', { n: days }, days), value: String(days) }))
]);

/** Les totaux de transactions n'ont pas d'échéance à rappeler. */
function hasReminder(source: CalendarSourceSetting): boolean {
    return source.key !== 'transactions';
}

/** Sources filtrables par compte et par catégorie, avec les types de catégories proposés. */
const FILTERABLE_TYPES: Record<string, CategoryType[]> = {
    recurringExpense: ['depense'],
    recurringIncome: ['revenu'],
    transactions: ['depense', 'revenu']
};

function hasFilters(source: CalendarSourceSetting): boolean {
    return source.key in FILTERABLE_TYPES;
}

const accountItems = ref<{ title: string; value: string }[]>([]);
const categoryItems = ref<Record<string, { title: string; value: string }[]>>({});

/** Catégories des types donnés, sous-catégories à plat. */
function flattenCategories(roots: readonly Category[], types: CategoryType[]) {
    return types.flatMap((type) =>
        filterCategoryTreeByType(roots, type)
            .flatMap((root) => [root, ...(root.children ?? [])])
            .map((c) => ({ title: c.name, value: c.publicId }))
    );
}

// Aperçu : éléments de la source sur les 30 prochains jours, réglages appliqués par le serveur.
const PREVIEW_DAYS = 30;
const PREVIEW_SHOWN = 3;
const previews = ref<Record<string, CalendarOccurrence[] | undefined>>({});
const previewing = ref<string | null>(null);

function ymd(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

async function preview(source: CalendarSourceSetting) {
    if (previewing.value) return;
    previewing.value = source.key;
    error.value = null;
    try {
        const from = new Date();
        const to = new Date(from.getTime() + PREVIEW_DAYS * 86_400_000);
        const result = await calendarApi.occurrences({ from: ymd(from), to: ymd(to), layers: source.key });
        previews.value = { ...previews.value, [source.key]: result.items.filter((o) => o.sourceKey === source.key) };
    } catch (e) {
        error.value = getErrorMessage(e);
    } finally {
        previewing.value = null;
    }
}

function previewDate(occurrence: CalendarOccurrence): string {
    return occurrence.startDate ?? occurrence.startUtc?.slice(0, 10) ?? '';
}

async function loadFilterChoices() {
    try {
        const [accountList, categoryList] = await Promise.all([accountsApi.list(), categoriesApi.list()]);
        accountItems.value = accountList.items.filter(isOwnActiveAccount).map((a) => ({ title: a.name, value: a.publicId }));
        categoryItems.value = Object.fromEntries(
            Object.entries(FILTERABLE_TYPES).map(([key, type]) => [key, flattenCategories(categoryList.items, type)])
        );
    } catch {
        /* les filtres restent masqués faute de choix */
    }
}

function onFilter(source: CalendarSourceSetting, field: 'accountIds' | 'categoryIds', value: string[]) {
    void patch(source, { [field]: value });
}

function reminderValue(source: CalendarSourceSetting): string {
    return source.reminderMinutes == null ? '' : String(Math.round(source.reminderMinutes / 1440));
}

function onReminder(source: CalendarSourceSetting, raw: string) {
    void patch(source, raw === '' ? { clearReminder: true } : { reminderMinutes: Number(raw) * 1440 });
}

function sourceLabel(source: CalendarSourceSetting): string {
    const key = `calendarPage.sources.${source.key}`;
    return t(key) === key ? source.label : t(key);
}

async function reload() {
    try {
        const list = await calendarApi.sources();
        profile.value = list.profile;
        sources.value = list.items;
    } catch (e) {
        error.value = getErrorMessage(e);
    }
}

async function run(action: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    error.value = null;
    try {
        await action();
    } catch (e) {
        error.value = getErrorMessage(e) || t('calendarPage.settings.sourceSaveError');
        await reload();
    } finally {
        busy.value = false;
    }
}

function patch(source: CalendarSourceSetting, payload: UpdateCalendarSourcePayload) {
    return run(async () => {
        const saved = await calendarApi.updateSource(source.key, payload);
        sources.value = sources.value.map((item) => (item.key === saved.key ? saved : item));
        // Un réglage changé rend l'aperçu obsolète.
        previews.value = { ...previews.value, [source.key]: undefined };
    });
}

function onProfile(value: CalendarProfile) {
    return run(async () => {
        const list = await calendarApi.setSourceProfile(value);
        profile.value = list.profile;
        sources.value = list.items;
    });
}

function onMinAmount(source: CalendarSourceSetting, raw: string) {
    const value = raw.trim() === '' ? null : Number(raw);
    if (value != null && (Number.isNaN(value) || value < 0)) return;
    if (value === source.minAmount) return;
    void patch(source, value == null ? { clearMinAmount: true } : { minAmount: value });
}

onMounted(async () => {
    await Promise.all([reload(), loadFilterChoices()]);
    loading.value = false;
});
</script>

<template>
    <section v-if="!loading && sources.length" class="su-settings cal-sources">
        <div class="su-settings__lead">
            <h2>{{ t('calendarPage.settings.sourcesTitle') }}</h2>
            <p>{{ t('calendarPage.settings.sourcesHint') }}</p>
        </div>
        <div class="su-settings__fields">
            <p v-if="error" class="cal-sources__error" role="alert">{{ error }}</p>

            <div class="su-field is-full">
                <label class="su-field__label" for="cal-sources-profile">{{ t('calendarPage.settings.profile') }}</label>
                <AppSelect
                    id="cal-sources-profile"
                    :model-value="profile"
                    :items="profileItems"
                    item-title="title"
                    item-value="value"
                    :label="t('calendarPage.settings.profile')"
                    :disabled="busy"
                    hide-details
                    @update:model-value="onProfile($event as CalendarProfile)"
                />
                <p class="cal-sources__hint">{{ t('calendarPage.settings.profileHint') }}</p>
            </div>

            <article v-for="source in sources" :key="source.key" class="cal-sources__card is-full" :data-source="source.key">
                <div class="su-switch-row">
                    <div class="su-switch-row__text">
                        <label class="su-switch-row__label" :for="`cal-source-${source.key}`">
                            <span class="cal-sources__dot" :style="{ background: source.color }" aria-hidden="true" />
                            {{ sourceLabel(source) }}
                            <span v-if="source.isCustom" class="su-chip">{{ t('calendarPage.settings.customized') }}</span>
                        </label>
                    </div>
                    <AppSwitch
                        :id="`cal-source-${source.key}`"
                        :model-value="source.isEnabled"
                        :disabled="busy"
                        @update:model-value="patch(source, { isEnabled: !!$event })"
                    />
                </div>
                <div v-if="source.isEnabled" class="cal-sources__row">
                    <div class="su-field">
                        <label class="su-field__label" :for="`cal-source-mode-${source.key}`">{{
                            t('calendarPage.settings.displayMode')
                        }}</label>
                        <AppSelect
                            :id="`cal-source-mode-${source.key}`"
                            :model-value="source.displayMode"
                            :items="modeItems"
                            item-title="title"
                            item-value="value"
                            :label="t('calendarPage.settings.displayMode')"
                            :disabled="busy"
                            hide-details
                            @update:model-value="patch(source, { displayMode: $event as CalendarDisplayMode })"
                        />
                    </div>
                    <div class="su-field">
                        <label class="su-field__label" :for="`cal-source-min-${source.key}`">{{
                            t('calendarPage.settings.minAmount')
                        }}</label>
                        <AppTextField
                            :id="`cal-source-min-${source.key}`"
                            :model-value="source.minAmount ?? ''"
                            type="number"
                            min="0"
                            step="1"
                            suffix="CHF"
                            color="primary"
                            variant="outlined"
                            hide-details
                            :disabled="busy"
                            @change="onMinAmount(source, ($event.target as HTMLInputElement).value)"
                        />
                    </div>
                    <div v-if="hasReminder(source)" class="su-field">
                        <label class="su-field__label" :for="`cal-source-reminder-${source.key}`">{{
                            t('calendarPage.settings.reminderSource.label')
                        }}</label>
                        <AppSelect
                            :id="`cal-source-reminder-${source.key}`"
                            :model-value="reminderValue(source)"
                            :items="reminderItems"
                            item-title="title"
                            item-value="value"
                            :label="t('calendarPage.settings.reminderSource.label')"
                            :disabled="busy"
                            hide-details
                            @update:model-value="onReminder(source, String($event ?? ''))"
                        />
                    </div>
                    <template v-if="hasFilters(source)">
                        <div v-if="accountItems.length" class="su-field">
                            <label class="su-field__label" :for="`cal-source-accounts-${source.key}`">{{
                                t('calendarPage.settings.sourceFilters.accounts')
                            }}</label>
                            <AppSelectField
                                :id="`cal-source-accounts-${source.key}`"
                                :model-value="source.accountIds ?? []"
                                :items="accountItems"
                                multiple
                                chips
                                closable-chips
                                :placeholder="t('calendarPage.settings.sourceFilters.allAccounts')"
                                color="primary"
                                variant="outlined"
                                hide-details
                                :disabled="busy"
                                @update:model-value="onFilter(source, 'accountIds', $event as string[])"
                            />
                        </div>
                        <div v-if="categoryItems[source.key]?.length" class="su-field">
                            <label class="su-field__label" :for="`cal-source-categories-${source.key}`">{{
                                t('calendarPage.settings.sourceFilters.categories')
                            }}</label>
                            <AppSelectField
                                :id="`cal-source-categories-${source.key}`"
                                :model-value="source.categoryIds ?? []"
                                :items="categoryItems[source.key]"
                                multiple
                                chips
                                closable-chips
                                :placeholder="t('calendarPage.settings.sourceFilters.allCategories')"
                                color="primary"
                                variant="outlined"
                                hide-details
                                :disabled="busy"
                                @update:model-value="onFilter(source, 'categoryIds', $event as string[])"
                            />
                        </div>
                    </template>
                    <div class="su-switch-row is-full">
                        <label class="su-switch-row__label" :for="`cal-source-family-${source.key}`">{{
                            t('calendarPage.settings.sourceFamily')
                        }}</label>
                        <AppSwitch
                            :id="`cal-source-family-${source.key}`"
                            :model-value="source.shareWithFamily"
                            :disabled="busy"
                            :data-test="`cal-source-family-${source.key}`"
                            @update:model-value="patch(source, { shareWithFamily: !!$event })"
                        />
                    </div>
                    <div class="is-full cal-sources__preview">
                        <button
                            type="button"
                            class="su-link"
                            :data-test="`cal-source-preview-${source.key}`"
                            :disabled="previewing === source.key"
                            @click="preview(source)"
                        >
                            {{ t('calendarPage.settings.sourcePreview.button', { n: PREVIEW_DAYS }) }}
                        </button>
                        <template v-if="previews[source.key]">
                            <p class="cal-sources__hint" :data-test="`cal-source-preview-count-${source.key}`">
                                {{
                                    t(
                                        'calendarPage.settings.sourcePreview.count',
                                        { n: previews[source.key]!.length },
                                        previews[source.key]!.length
                                    )
                                }}
                            </p>
                            <ul v-if="previews[source.key]!.length" class="cal-sources__preview-list">
                                <li v-for="item in previews[source.key]!.slice(0, PREVIEW_SHOWN)" :key="item.id">
                                    {{ previewDate(item) }} · {{ item.title }}
                                </li>
                            </ul>
                        </template>
                    </div>
                </div>
            </article>
        </div>
    </section>
</template>

<style scoped>
.cal-sources__card {
    padding: 12px 0;
    border-top: 1px solid var(--line);
}

.cal-sources__card:first-of-type {
    border-top: 0;
}

.cal-sources__row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 16px;
    margin-top: 8px;
}

.cal-sources__dot {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 8px;
    border-radius: 2px;
}

.cal-sources__hint {
    margin: 6px 0 0;
    font-size: 13px;
    color: var(--gray);
}

.cal-sources__preview-list {
    margin: 4px 0 0;
    padding-left: 18px;
    font-size: 13px;
}

.cal-sources__error {
    margin: 0;
    color: var(--danger, #9b2c2c);
    font-size: 14px;
}
</style>
