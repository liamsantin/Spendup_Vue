<script setup lang="ts">
/**
 * Création et modification d'un événement saisi. Sur un événement récurrent, l'enregistrement et la suppression
 * demandent la portée (cette occurrence, les suivantes, toute la série). Un événement d'un calendrier où l'on n'écrit pas
 * (on y est invité) s'affiche en lecture seule, avec la réponse à l'invitation.
 */
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { entityAttachmentSource } from '@/features/attachments/api';
import EntityAttachmentsPanel from '@/features/attachments/components/EntityAttachmentsPanel.vue';
import { calendarApi } from '@/features/calendar/api';
import CalendarEventBudget from '@/features/calendar/components/forms/CalendarEventBudget.vue';
import CalendarEventGuests from '@/features/calendar/components/forms/CalendarEventGuests.vue';
import CalendarEventPoll from '@/features/calendar/components/forms/CalendarEventPoll.vue';
import { eventDurationMinutes, slotFields } from '@/features/calendar/free-slots';
import { defaultEndTime, parseNaturalEntry } from '@/features/calendar/natural-entry';
import { zonedYmd } from '@/utils/helpers/zoned-time';
import CalendarEventForm, { type CalendarEventFormFieldErrors } from '@/features/calendar/components/forms/CalendarEventForm.vue';
import CalendarEventScopeDialog from '@/features/calendar/components/modals/CalendarEventScopeDialog.vue';
import {
    buildCreateEventPayload,
    buildUpdateEventPayload,
    emptyEventFormFields,
    eventToFormFields,
    isRepeatEdited,
    occurrenceStartOf,
    type CalendarEventFormFields,
    type CalendarEventPayloadFail
} from '@/features/calendar/payload';
import {
    CALENDAR_BUDGET_TYPES,
    type CalendarEvent,
    type CalendarEventScope,
    type CalendarInfo,
    type CalendarOccurrence
} from '@/features/calendar/types';
import { icsFileName, saveBlob } from '@/features/calendar/feeds';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';

const props = defineProps<{
    modelValue: boolean;
    /** Événement à modifier ; absent = création. */
    eventPublicId?: string | null;
    /** Occurrence ouverte : ses valeurs remplissent le formulaire et sa date sert de repère pour la portée. */
    occurrence?: CalendarOccurrence | null;
    /** Jour proposé à la création (`yyyy-MM-dd`). */
    date: string;
    /** Heure de début proposée à la création (`HH:mm`), par exemple le créneau cliqué. */
    time?: string | null;
    /** Heure de fin imposée (`HH:mm`), quand la plage a été tirée sur la grille. */
    endTime?: string | null;
    /** Titre déjà saisi (création rapide → « Plus d'options »). */
    title?: string;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    changed: [];
}>();

const { t } = useI18n();

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const form = reactive<CalendarEventFormFields>(emptyEventFormFields(props.date));

// Saisie en langage naturel (création) : remplit titre, jour, heures, répétition et lieu ; rien n'est enregistré avant « Créer ».
const naturalText = ref('');
const naturalMiss = ref(false);
function applyNatural() {
    const text = naturalText.value.trim();
    if (!text) return;
    const parsed = parseNaturalEntry(text, zonedYmd(Date.now()));
    naturalMiss.value = !parsed.date && !parsed.time && !parsed.repeat && !parsed.lieu;
    if (parsed.title) form.title = parsed.title;
    if (parsed.lieu) form.lieu = parsed.lieu;
    if (parsed.repeat) form.repeat = parsed.repeat;
    if (parsed.date) {
        form.startDate = parsed.date;
        form.endDate = parsed.date;
    }
    if (parsed.time) {
        form.isFullDay = false;
        form.startTime = parsed.time;
        form.endTime = parsed.endTime ?? defaultEndTime(parsed.time);
    }
    naturalText.value = '';
}
const initial = ref<CalendarEventFormFields | null>(null);
const event = ref<CalendarEvent | null>(null);
const calendars = ref<CalendarInfo[]>([]);
const loading = ref(false);
const acting = ref(false);
const error = ref<string | null>(null);
const fieldErrors = reactive<CalendarEventFormFieldErrors>({});
const scopeDialog = ref<'save' | 'delete' | null>(null);
/** Budget facultatif saisi à la création (le reste se règle ensuite dans l'événement). */
const budgetDraft = reactive({ open: false, eventType: 'other', planned: '' });
const budgetError = ref<string | null>(null);
const budgetTypeItems = computed(() => CALENDAR_BUDGET_TYPES.map((value) => ({ title: t(`calendarPage.budget.types.${value}`), value })));
const confirmDelete = ref(false);

const isEdit = computed(() => !!props.eventPublicId);
const isRecurring = computed(() => !!event.value?.recurrenceRule);
/** Date d'origine de l'occurrence ouverte ; null depuis un lien ou une invitation : seule la série se modifie. */
const occurrenceStart = computed(() => (props.occurrence ? occurrenceStartOf(props.occurrence) : null));
const calendarItems = computed(() =>
    calendars.value.filter((c) => c.permission === 'write' || c.permission === 'manage').map((c) => ({ title: c.name, value: c.publicId }))
);

/** Faux pour un invité : l'événement vient d'un calendrier qu'il ne peut pas modifier. */
const canEdit = computed(
    () => !isEdit.value || (!!event.value && calendarItems.value.some((c) => c.value === event.value!.calendarPublicId))
);

const canSave = computed(() => {
    if (loading.value || acting.value || !canEdit.value) return false;
    if (!isEdit.value) return true;
    if (!event.value || !initial.value) return false;
    const built = buildUpdateEventPayload(form, { event: event.value, initial: initial.value, scope: 'series' });
    return !built.ok || built.changed;
});

const scopeOpen = computed({
    get: () => scopeDialog.value !== null,
    set: (value: boolean) => {
        if (!value) scopeDialog.value = null;
    }
});

function clearErrors() {
    error.value = null;
    budgetError.value = null;
    for (const key of Object.keys(fieldErrors) as (keyof CalendarEventFormFields)[]) fieldErrors[key] = null;
}

function showFail(fail: CalendarEventPayloadFail) {
    fieldErrors[fail.field] = t(`calendarPage.form.errors.${fail.code}`);
}

function showError(e: unknown) {
    const status = AppError.fromUnknown(e).status;
    if (status === 409) error.value = t('calendarPage.form.errors.conflict');
    else if (status === 404) error.value = t('calendarPage.form.errors.notFound');
    else error.value = getErrorMessage(e);
}

async function load() {
    clearErrors();
    event.value = null;
    initial.value = null;
    loading.value = true;
    try {
        const [list, preferences, loaded] = await Promise.all([
            calendarApi.calendars(),
            isEdit.value ? null : calendarApi.preferences(),
            props.eventPublicId ? calendarApi.getEvent(props.eventPublicId) : null
        ]);
        calendars.value = list.items.filter((c) => !c.isHidden);
        if (loaded) {
            event.value = loaded;
            Object.assign(form, eventToFormFields(loaded, props.occurrence));
        } else {
            Object.assign(budgetDraft, { open: false, eventType: 'other', planned: '' });
            const writable = calendarItems.value.map((c) => c.value);
            const preferred = preferences?.defaultCalendarId;
            Object.assign(
                form,
                emptyEventFormFields(props.date, {
                    calendarPublicId: preferred && writable.includes(preferred) ? preferred : (writable[0] ?? ''),
                    durationMinutes: preferences?.defaultDurationMinutes,
                    reminderMinutes: preferences?.defaultReminderMinutes,
                    startTime: props.time,
                    endTime: props.endTime
                })
            );
            form.title = props.title ?? '';
        }
        initial.value = { ...form, reminders: form.reminders.map((r) => ({ ...r })) };
    } catch (e) {
        error.value =
            AppError.fromUnknown(e).status === 404 ? t('calendarPage.form.errors.notFound') : t('calendarPage.form.errors.loadFailed');
    } finally {
        loading.value = false;
    }
}

watch(
    () => props.modelValue,
    (value) => {
        if (value) void load();
    },
    // Ouverte dès le montage (lien `?event=` d'une notification) : charger aussi.
    { immediate: true }
);

/** Créneau retenu : l'événement a changé d'horaire, la fenêtre recharge et l'agenda se met à jour. */
function onPollClosed() {
    void load();
    emit('changed');
}

function done() {
    emit('changed');
    open.value = false;
}

async function onSave() {
    clearErrors();
    if (!isEdit.value) {
        const built = buildCreateEventPayload(form);
        if (!built.ok) return showFail(built);
        let budget: { eventType: string; plannedBudget: number } | undefined;
        if (budgetDraft.open && budgetDraft.planned.trim() !== '') {
            const planned = Number(budgetDraft.planned.replace(',', '.'));
            if (!Number.isFinite(planned) || planned < 0) {
                budgetError.value = t('calendarPage.form.errors.budgetInvalid');
                return;
            }
            budget = { eventType: budgetDraft.eventType, plannedBudget: planned };
        }
        acting.value = true;
        try {
            await calendarApi.createEvent(budget ? { ...built.payload, budget } : built.payload);
            done();
        } catch (e) {
            showError(e);
        } finally {
            acting.value = false;
        }
        return;
    }
    if (!event.value || !initial.value) return;
    const check = buildUpdateEventPayload(form, { event: event.value, initial: initial.value, scope: 'series' });
    if (!check.ok) return showFail(check);
    if (isRecurring.value) scopeDialog.value = 'save';
    else await save('series');
}

async function save(scope: CalendarEventScope) {
    if (!event.value || !initial.value) return;
    const built = buildUpdateEventPayload(form, {
        event: event.value,
        initial: initial.value,
        scope,
        occurrenceStart: occurrenceStart.value
    });
    scopeDialog.value = null;
    if (!built.ok) return showFail(built);
    if (!built.changed) return done();
    acting.value = true;
    try {
        await calendarApi.updateEvent(event.value.publicId, built.payload);
        done();
    } catch (e) {
        showError(e);
    } finally {
        acting.value = false;
    }
}

function onDelete() {
    clearErrors();
    if (isRecurring.value) scopeDialog.value = 'delete';
    else confirmDelete.value = true;
}

async function remove(scope: CalendarEventScope) {
    if (!event.value) return;
    acting.value = true;
    try {
        await calendarApi.deleteEvent(
            event.value.publicId,
            event.value.rowVersion,
            scope,
            scope === 'series' ? undefined : (occurrenceStart.value ?? undefined)
        );
        scopeDialog.value = null;
        confirmDelete.value = false;
        done();
    } catch (e) {
        scopeDialog.value = null;
        confirmDelete.value = false;
        showError(e);
    } finally {
        acting.value = false;
    }
}

/** Télécharge l'événement en `.ics` (organisateur ou invité). */
async function exportIcs() {
    if (!event.value) return;
    acting.value = true;
    try {
        saveBlob(await calendarApi.exportEventIcs(event.value.publicId), icsFileName(event.value.title, 'evenement'));
    } catch (e) {
        showError(e);
    } finally {
        acting.value = false;
    }
}

function onScope(scope: CalendarEventScope) {
    if (scopeDialog.value === 'delete') void remove(scope);
    else void save(scope);
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="t(isEdit ? 'calendarPage.form.editTitle' : 'calendarPage.form.createTitle')"
        :max-width="640"
        :height="760"
        scrollable
        mobile-layout="fullscreen"
    >
        <AppAlert v-if="error" type="error" class="mb-4" closable @dismiss="error = null">
            {{ error }}
        </AppAlert>

        <div v-if="!loading && !isEdit && canEdit" class="su-field cal-modal__natural">
            <label class="su-field__label" for="cal-natural-entry">{{ t('calendarPage.natural.label') }}</label>
            <input
                id="cal-natural-entry"
                v-model="naturalText"
                class="su-input"
                data-test="cal-natural-entry"
                maxlength="200"
                :placeholder="t('calendarPage.natural.placeholder')"
                @keydown.enter.prevent="applyNatural"
                @blur="applyNatural"
            />
            <p v-if="naturalMiss" class="cal-modal__natural-hint">{{ t('calendarPage.natural.miss') }}</p>
        </div>
        <AppLoading v-if="loading" class="cal-modal__loading" bare />
        <fieldset v-else-if="!isEdit || event" class="cal-modal__fields" :disabled="!canEdit">
            <CalendarEventForm :form="form" :is-edit="isEdit" :calendar-items="canEdit ? calendarItems : []" :field-errors="fieldErrors" />
        </fieldset>
        <CalendarEventGuests
            v-if="isEdit && event && !loading"
            :event-public-id="event.publicId"
            :is-organizer="canEdit"
            :duration-minutes="eventDurationMinutes(form)"
            :start-date="form.startDate"
            @responded="emit('changed')"
            @pick-slot="(slot) => Object.assign(form, slotFields(slot))"
        />
        <CalendarEventPoll
            v-if="isEdit && event && !loading && !event.recurrenceRule"
            :event-public-id="event.publicId"
            :is-full-day="event.isFullDay"
            :start-date="form.startDate"
            :start-time="form.startTime"
            :end-time="form.endTime"
            @closed="onPollClosed"
        />
        <section v-if="!isEdit && !loading && canEdit" class="cal-modal__budget" :aria-label="t('calendarPage.budget.title')">
            <button v-if="!budgetDraft.open" type="button" class="su-link" @click="budgetDraft.open = true">
                {{ t('calendarPage.budget.add') }}
            </button>
            <template v-else>
                <h3 class="cal-modal__budget-title">{{ t('calendarPage.budget.title') }}</h3>
                <p class="cal-modal__budget-hint">{{ t('calendarPage.budget.createHint') }}</p>
                <div class="cal-modal__budget-row">
                    <AppSelect
                        v-model="budgetDraft.eventType"
                        :items="budgetTypeItems"
                        item-title="title"
                        item-value="value"
                        :label="t('calendarPage.budget.type')"
                        hide-details
                    />
                    <div class="su-field">
                        <label class="su-field__label" for="cal-create-budget">{{ t('calendarPage.budget.planned') }}</label>
                        <input
                            id="cal-create-budget"
                            v-model="budgetDraft.planned"
                            class="su-input"
                            inputmode="decimal"
                            placeholder="CHF"
                            :aria-invalid="!!budgetError || undefined"
                            @keydown.enter.prevent="onSave"
                        />
                    </div>
                </div>
                <p v-if="budgetError" class="cal-modal__budget-error">{{ budgetError }}</p>
            </template>
        </section>
        <CalendarEventBudget v-if="isEdit && event && !loading && canEdit" :event-public-id="event.publicId" :title="event.title" />
        <section v-if="isEdit && event && !loading" class="cal-modal__files" data-test="cal-event-files">
            <EntityAttachmentsPanel
                :source="entityAttachmentSource('calendarEvent', event.publicId)"
                :title="t('calendarPage.form.files')"
            />
        </section>

        <template #footer="{ close }">
            <button v-if="isEdit && event && canEdit" type="button" class="su-btn su-btn--danger" :disabled="acting" @click="onDelete">
                {{ t('calendarPage.form.delete') }}
            </button>
            <button v-if="isEdit && event" type="button" class="su-btn su-btn--ghost" :disabled="acting" @click="exportIcs">
                {{ t('calendarPage.form.exportIcs') }}
            </button>
            <span class="cal-modal__spacer" />
            <button type="button" class="su-btn" :disabled="acting" @click="close">
                {{ t('common.cancel') }}
            </button>
            <button
                v-if="canEdit"
                type="button"
                class="su-btn su-btn--ink"
                :disabled="!canSave"
                :aria-busy="acting || undefined"
                @click="onSave"
            >
                {{ t('common.save') }}
            </button>
        </template>
    </AppModalBase>

    <CalendarEventScopeDialog
        v-model="scopeOpen"
        :mode="scopeDialog ?? 'save'"
        :allow-occurrence="scopeDialog === 'delete' || !initial || !isRepeatEdited(form, initial)"
        :series-only="!occurrenceStart"
        :loading="acting"
        @confirm="onScope"
    />

    <AppConfirmationModal
        v-model="confirmDelete"
        :title="t('calendarPage.deleteConfirm.title')"
        :message="t('calendarPage.deleteConfirm.message', { title: event?.title ?? '' })"
        :confirm-label="t('calendarPage.form.delete')"
        confirm-color="error"
        :loading="acting"
        @confirm="remove('series')"
    />
</template>

<style scoped>
.cal-modal__natural {
    margin-bottom: 16px;
}
.cal-modal__natural-hint {
    margin: 4px 0 0;
    font-size: 12px;
    opacity: 0.7;
}
.cal-modal__loading {
    display: flex;
    justify-content: center;
    padding: 48px 0;
}

.cal-modal__fields {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
}

.cal-modal__budget {
    margin-top: 16px;
}

.cal-modal__budget-title {
    margin: 0 0 4px;
    font-size: 0.95rem;
    font-weight: 600;
}

.cal-modal__budget-hint {
    margin: 0 0 8px;
    font-size: 13px;
    opacity: 0.75;
}

.cal-modal__budget-error {
    margin: 4px 0 0;
    font-size: 13px;
    color: var(--danger, #9b2c2c);
}

.cal-modal__budget-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    align-items: end;
}

@media (max-width: 600px) {
    .cal-modal__budget-row {
        grid-template-columns: 1fr;
    }
}

.cal-modal__spacer {
    flex: 1 1 auto;
}
</style>
