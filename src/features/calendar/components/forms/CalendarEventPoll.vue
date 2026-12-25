<script setup lang="ts">
/**
 * Sondage de dates d'un événement entre amis (phase 7). L'organisateur propose de 2 à 10 créneaux ; chaque invité
 * répond oui / peut-être / non ; l'organisateur retient un créneau, qui devient l'horaire de l'événement (`closed`).
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { TrashIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import { calendarApi } from '@/features/calendar/api';
import {
    POLL_MAX_OPTIONS,
    POLL_MIN_OPTIONS,
    bestPollOption,
    initialPollDrafts,
    nextPollDraft,
    pollOptionLabel,
    pollOptionsPayload,
    type PollDraft
} from '@/features/calendar/poll';
import { CALENDAR_POLL_ANSWERS, type CalendarPoll, type CalendarPollAnswer } from '@/features/calendar/types';
import { getErrorMessage } from '@/utils/errors/app-error';

const props = defineProps<{
    eventPublicId: string;
    isFullDay: boolean;
    /** Jour et heures du formulaire : point de départ des créneaux proposés. */
    startDate: string | null;
    startTime: string;
    endTime: string;
}>();

const emit = defineEmits<{ closed: [] }>();

const { t, locale } = useI18n();

const poll = ref<CalendarPoll | null>(null);
const loading = ref(true);
const acting = ref(false);
const error = ref<string | null>(null);
const editing = ref(false);
const drafts = ref<PollDraft[]>([]);

const open = computed(() => (poll.value?.options.length ?? 0) > 0);
const best = computed(() => bestPollOption(poll.value?.options ?? []));
const payload = computed(() => pollOptionsPayload(drafts.value, props.isFullDay));
const canSave = computed(() => !!payload.value && drafts.value.length >= POLL_MIN_OPTIONS && drafts.value.length <= POLL_MAX_OPTIONS);

async function load() {
    loading.value = true;
    error.value = null;
    try {
        poll.value = await calendarApi.poll(props.eventPublicId);
    } catch (e) {
        error.value = getErrorMessage(e);
    } finally {
        loading.value = false;
    }
}

async function run(action: () => Promise<void>) {
    if (acting.value) return;
    acting.value = true;
    error.value = null;
    try {
        await action();
    } catch (e) {
        error.value = getErrorMessage(e);
    } finally {
        acting.value = false;
    }
}

function startEditing() {
    const current = poll.value?.options ?? [];
    drafts.value = current.length
        ? current.map((o) => {
              if (props.isFullDay) return { date: o.startDate ?? '', startTime: props.startTime, endTime: props.endTime };
              const start = new Date(o.startUtc ?? '');
              const end = new Date(o.endUtc ?? o.startUtc ?? '');
              const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
              const ymd = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
              return { date: ymd, startTime: hhmm(start), endTime: hhmm(end) };
          })
        : initialPollDrafts(props.startDate, props.startTime, props.endTime);
    editing.value = true;
}

function addDraft() {
    if (drafts.value.length >= POLL_MAX_OPTIONS) return;
    drafts.value.push(nextPollDraft(drafts.value, { date: props.startDate ?? '', startTime: props.startTime, endTime: props.endTime }));
}

function save() {
    const options = payload.value;
    if (!options || !canSave.value) return;
    void run(async () => {
        poll.value = await calendarApi.savePoll(props.eventPublicId, options);
        editing.value = false;
    });
}

function vote(optionPublicId: string, answer: CalendarPollAnswer) {
    void run(async () => {
        poll.value = await calendarApi.votePoll(props.eventPublicId, [{ optionPublicId, answer }]);
    });
}

function choose(optionPublicId: string) {
    void run(async () => {
        poll.value = await calendarApi.closePoll(props.eventPublicId, optionPublicId);
        emit('closed');
    });
}

function abandon() {
    void run(async () => {
        await calendarApi.deletePoll(props.eventPublicId);
        poll.value = poll.value ? { ...poll.value, options: [] } : null;
    });
}

onMounted(() => void load());
watch(
    () => props.eventPublicId,
    () => void load()
);
</script>

<template>
    <section v-if="!loading && poll && (open || poll.isOrganizer)" class="cal-poll" :aria-label="t('calendarPage.poll.title')">
        <h3 class="cal-poll__title">{{ t('calendarPage.poll.title') }}</h3>
        <AppAlert v-if="error" type="error" class="mb-2" closable @dismiss="error = null">{{ error }}</AppAlert>

        <template v-if="editing">
            <p class="cal-poll__hint">{{ t('calendarPage.poll.editHint', { min: POLL_MIN_OPTIONS, max: POLL_MAX_OPTIONS }) }}</p>
            <div v-for="(draft, index) in drafts" :key="index" class="cal-poll__draft" data-test="cal-poll-draft">
                <input v-model="draft.date" type="date" class="su-input" :aria-label="t('calendarPage.poll.date')" />
                <template v-if="!isFullDay">
                    <input v-model="draft.startTime" type="time" class="su-input" :aria-label="t('calendarPage.poll.startTime')" />
                    <input v-model="draft.endTime" type="time" class="su-input" :aria-label="t('calendarPage.poll.end')" />
                </template>
                <button
                    type="button"
                    class="su-orb su-orb--danger"
                    :disabled="drafts.length <= POLL_MIN_OPTIONS"
                    :aria-label="t('calendarPage.poll.removeSlot')"
                    @click="drafts.splice(index, 1)"
                >
                    <TrashIcon :size="16" stroke-width="1.6" />
                </button>
            </div>
            <div class="cal-poll__actions">
                <button v-if="drafts.length < POLL_MAX_OPTIONS" type="button" class="su-link" data-test="cal-poll-add" @click="addDraft">
                    {{ t('calendarPage.poll.addSlot') }}
                </button>
                <button type="button" class="su-btn" :disabled="acting" @click="editing = false">
                    {{ t('calendarPage.poll.cancel') }}
                </button>
                <button type="button" class="su-btn su-btn--ink" data-test="cal-poll-save" :disabled="acting || !canSave" @click="save">
                    {{ t('calendarPage.poll.save') }}
                </button>
            </div>
        </template>

        <template v-else-if="open">
            <ul class="cal-poll__list">
                <li v-for="option in poll.options" :key="option.publicId" class="cal-poll__option" data-test="cal-poll-option">
                    <div class="cal-poll__row">
                        <span class="cal-poll__label" :class="{ 'is-best': best === option.publicId }">
                            {{ pollOptionLabel(option, poll.isFullDay, locale) }}
                        </span>
                        <span
                            class="cal-poll__counts"
                            :title="option.votes.map((v) => `${v.displayName} : ${t(`calendarPage.poll.answer.${v.answer}`)}`).join('\n')"
                        >
                            {{ t('calendarPage.poll.counts', { yes: option.yes, maybe: option.maybe, no: option.no }) }}
                        </span>
                        <button
                            v-if="poll.isOrganizer"
                            type="button"
                            class="su-link"
                            data-test="cal-poll-choose"
                            :disabled="acting"
                            @click="choose(option.publicId)"
                        >
                            {{ t('calendarPage.poll.choose') }}
                        </button>
                    </div>
                    <div v-if="poll.canVote" class="cal-poll__answers" role="group" :aria-label="t('calendarPage.poll.yourAnswer')">
                        <button
                            v-for="answer in CALENDAR_POLL_ANSWERS"
                            :key="answer"
                            type="button"
                            class="su-btn su-btn--sm"
                            :class="{ 'su-btn--ink': option.myAnswer === answer }"
                            :aria-pressed="option.myAnswer === answer"
                            :data-test="`cal-poll-vote-${answer}`"
                            :disabled="acting"
                            @click="vote(option.publicId, answer)"
                        >
                            {{ t(`calendarPage.poll.answer.${answer}`) }}
                        </button>
                    </div>
                </li>
            </ul>
            <div v-if="poll.isOrganizer" class="cal-poll__actions">
                <button type="button" class="su-link" :disabled="acting" @click="startEditing">{{ t('calendarPage.poll.edit') }}</button>
                <button type="button" class="su-link" data-test="cal-poll-abandon" :disabled="acting" @click="abandon">
                    {{ t('calendarPage.poll.abandon') }}
                </button>
            </div>
        </template>

        <template v-else>
            <p class="cal-poll__hint">{{ t('calendarPage.poll.hint') }}</p>
            <button type="button" class="su-link" data-test="cal-poll-start" @click="startEditing">
                {{ t('calendarPage.poll.start') }}
            </button>
        </template>
    </section>
</template>

<style scoped>
.cal-poll {
    margin-top: 16px;
}
.cal-poll__title {
    margin: 0 0 8px;
    font-size: 1rem;
}
.cal-poll__hint {
    margin: 0 0 8px;
    color: var(--gray);
    font-size: 0.875rem;
}
.cal-poll__draft {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-bottom: 6px;
}
.cal-poll__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    align-items: center;
    margin-top: 8px;
}
.cal-poll__list {
    list-style: none;
    margin: 0;
    padding: 0;
}
.cal-poll__option {
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
}
.cal-poll__row {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    align-items: center;
}
/* sur téléphone, les dates prennent la première ligne */
.cal-poll__label {
    flex: 1 1 12rem;
}
.cal-poll__label.is-best {
    font-weight: 600;
}
.cal-poll__counts {
    font-size: 0.875rem;
    color: var(--gray);
}
.cal-poll__answers {
    display: flex;
    gap: 6px;
    margin-top: 6px;
}
</style>
