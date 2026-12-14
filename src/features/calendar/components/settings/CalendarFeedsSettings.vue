<script setup lang="ts">
/**
 * Flux d'abonnement `.ics` (phase 6) : créer un flux, copier son adresse (montrée une seule fois), le révoquer, et choisir
 * les sources financières incluses (`includeInFeed`). Les événements des calendriers de l'utilisateur sont toujours inclus.
 */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import { calendarApi } from '@/features/calendar/api';
import { FEED_FUTURE_DAYS, FEED_PAST_DAYS, MAX_ACTIVE_FEEDS, feedUrl, webcalUrl } from '@/features/calendar/feeds';
import type { CalendarFeed, CalendarSourceSetting } from '@/features/calendar/types';
import { getErrorMessage } from '@/utils/errors/app-error';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';

const { t, locale } = useI18n();

const feeds = ref<CalendarFeed[]>([]);
const sources = ref<CalendarSourceSetting[]>([]);
const loading = ref(true);
const busy = ref(false);
const error = ref<string | null>(null);

const name = ref('');
const showAmounts = ref(false);
/** Adresse du flux qui vient d'être créé : elle n'est plus jamais relisible ensuite. */
const created = ref<{ publicId: string; url: string } | null>(null);
const copied = ref(false);
const toRevoke = ref<CalendarFeed | null>(null);

const active = computed(() => feeds.value.filter((f) => !f.revokedAt));
const revoked = computed(() => feeds.value.filter((f) => !!f.revokedAt));
const atLimit = computed(() => active.value.length >= MAX_ACTIVE_FEEDS);
const revokeOpen = computed({
    get: () => toRevoke.value != null,
    set: (value: boolean) => {
        if (!value) toRevoke.value = null;
    }
});

function formatDate(iso: string): string {
    return new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { day: 'numeric', month: 'long', year: 'numeric' }).format(
        new Date(iso)
    );
}

function feedMeta(feed: CalendarFeed): string {
    const parts = [t('calendarPage.settings.feeds.createdAt', { date: formatDate(feed.createdAt) })];
    parts.push(
        feed.lastUsedAt
            ? t('calendarPage.settings.feeds.lastUsed', { date: formatDate(feed.lastUsedAt) })
            : t('calendarPage.settings.feeds.neverUsed')
    );
    if (feed.showAmounts) parts.push(t('calendarPage.settings.feeds.withAmounts'));
    return parts.join(' · ');
}

function sourceLabel(source: CalendarSourceSetting): string {
    const key = `calendarPage.sources.${source.key}`;
    return t(key) === key ? source.label : t(key);
}

async function reload() {
    try {
        const [feedList, sourceList] = await Promise.all([calendarApi.feeds(), calendarApi.sources()]);
        feeds.value = feedList.items;
        sources.value = sourceList.items;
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
        error.value = getErrorMessage(e) || t('calendarPage.settings.feeds.error');
        await reload();
    } finally {
        busy.value = false;
    }
}

function create() {
    return run(async () => {
        const result = await calendarApi.createFeed({ name: name.value.trim() || undefined, showAmounts: showAmounts.value });
        feeds.value = [result.feed, ...feeds.value];
        created.value = { publicId: result.feed.publicId, url: feedUrl(result.feedPath) };
        copied.value = false;
        name.value = '';
        showAmounts.value = false;
    });
}

async function copy() {
    if (!created.value) return;
    try {
        await navigator.clipboard.writeText(created.value.url);
        copied.value = true;
        setTimeout(() => {
            copied.value = false;
        }, 2000);
    } catch {
        error.value = t('calendarPage.settings.feeds.copyError');
    }
}

function revoke() {
    const feed = toRevoke.value;
    if (!feed) return;
    return run(async () => {
        await calendarApi.revokeFeed(feed.publicId);
        feeds.value = feeds.value.map((f) => (f.publicId === feed.publicId ? { ...f, revokedAt: new Date().toISOString() } : f));
        if (created.value?.publicId === feed.publicId) created.value = null;
        toRevoke.value = null;
    });
}

/** Fenêtre d'un flux actif : jours passés ou à venir. */
function setWindow(feed: CalendarFeed, field: 'pastDays' | 'futureDays', value: number) {
    return run(async () => {
        const saved = await calendarApi.updateFeed(feed.publicId, { [field]: value });
        feeds.value = feeds.value.map((f) => (f.publicId === saved.publicId ? { ...f, ...saved } : f));
    });
}

function setIncluded(source: CalendarSourceSetting, value: boolean) {
    return run(async () => {
        const saved = await calendarApi.updateSource(source.key, { includeInFeed: value });
        sources.value = sources.value.map((item) => (item.key === saved.key ? saved : item));
    });
}

onMounted(async () => {
    await reload();
    loading.value = false;
});
</script>

<template>
    <section v-if="!loading" class="su-settings cal-feeds">
        <div class="su-settings__lead">
            <h2>{{ t('calendarPage.settings.feeds.title') }}</h2>
            <p>{{ t('calendarPage.settings.feeds.hint') }}</p>
        </div>
        <div class="su-settings__fields">
            <p v-if="error" class="cal-feeds__error is-full" role="alert">{{ error }}</p>

            <div v-if="created" class="cal-feeds__created is-full" data-test="feed-created">
                <p class="cal-feeds__warn">{{ t('calendarPage.settings.feeds.onceWarning') }}</p>
                <div class="cal-feeds__url">
                    <input
                        class="su-input"
                        readonly
                        :value="created.url"
                        :aria-label="t('calendarPage.settings.feeds.url')"
                        @focus="($event.target as HTMLInputElement).select()"
                    />
                    <button type="button" class="su-btn su-btn--ink" @click="copy">
                        {{ copied ? t('calendarPage.settings.feeds.copied') : t('calendarPage.settings.feeds.copy') }}
                    </button>
                </div>
                <p class="cal-feeds__hint">
                    <a :href="webcalUrl(created.url)">{{ t('calendarPage.settings.feeds.openApp') }}</a>
                    · {{ t('calendarPage.settings.feeds.howTo') }}
                </p>
                <button type="button" class="su-btn su-btn--ghost" @click="created = null">
                    {{ t('calendarPage.settings.feeds.done') }}
                </button>
            </div>

            <form class="cal-feeds__create is-full" @submit.prevent="create">
                <input
                    v-model="name"
                    class="su-input"
                    maxlength="100"
                    :placeholder="t('calendarPage.settings.feeds.namePlaceholder')"
                    :aria-label="t('calendarPage.settings.feeds.name')"
                    :disabled="busy || atLimit"
                />
                <label class="cal-feeds__toggle">
                    <span>{{ t('calendarPage.settings.feeds.showAmounts') }}</span>
                    <AppSwitch v-model="showAmounts" :disabled="busy || atLimit" />
                </label>
                <button type="submit" class="su-btn" :disabled="busy || atLimit">
                    {{ t('calendarPage.settings.feeds.create') }}
                </button>
            </form>
            <p v-if="atLimit" class="cal-feeds__hint is-full">{{ t('calendarPage.settings.feeds.limit', { n: MAX_ACTIVE_FEEDS }) }}</p>

            <ul v-if="active.length" class="cal-list is-full">
                <li v-for="feed in active" :key="feed.publicId" class="cal-list__item" :data-feed="feed.publicId">
                    <span class="cal-list__main">
                        <span class="cal-list__title">{{ feed.name }}</span>
                        <span class="cal-list__meta">{{ feedMeta(feed) }}</span>
                        <span class="cal-feeds__window">
                            <select
                                class="su-input su-input--sm"
                                data-test="feed-past"
                                :aria-label="t('calendarPage.settings.feeds.pastLabel')"
                                :value="feed.pastDays ?? 7"
                                :disabled="busy"
                                @change="setWindow(feed, 'pastDays', Number(($event.target as HTMLSelectElement).value))"
                            >
                                <option v-for="n in FEED_PAST_DAYS" :key="n" :value="n">
                                    {{ t('calendarPage.settings.feeds.pastDays', { n }) }}
                                </option>
                            </select>
                            <select
                                class="su-input su-input--sm"
                                data-test="feed-future"
                                :aria-label="t('calendarPage.settings.feeds.futureLabel')"
                                :value="feed.futureDays ?? 358"
                                :disabled="busy"
                                @change="setWindow(feed, 'futureDays', Number(($event.target as HTMLSelectElement).value))"
                            >
                                <option v-for="n in FEED_FUTURE_DAYS" :key="n" :value="n">
                                    {{ t('calendarPage.settings.feeds.futureDays', { n }) }}
                                </option>
                            </select>
                        </span>
                    </span>
                    <button type="button" class="su-btn su-btn--ghost" :disabled="busy" @click="toRevoke = feed">
                        {{ t('calendarPage.settings.feeds.revoke') }}
                    </button>
                </li>
            </ul>
            <p v-else class="cal-feeds__hint is-full">{{ t('calendarPage.settings.feeds.empty') }}</p>

            <details v-if="revoked.length" class="cal-feeds__revoked is-full" data-test="feeds-revoked">
                <summary>{{ t('calendarPage.settings.feeds.revokedTitle', { n: revoked.length }) }}</summary>
                <ul class="cal-list">
                    <li v-for="feed in revoked" :key="feed.publicId" class="cal-list__item">
                        <span class="cal-list__main">
                            <span class="cal-list__title">{{ feed.name }}</span>
                            <span class="cal-list__meta">{{
                                t('calendarPage.settings.feeds.revokedAt', { date: formatDate(feed.revokedAt!) })
                            }}</span>
                        </span>
                    </li>
                </ul>
            </details>

            <div v-if="sources.length" class="cal-feeds__sources is-full">
                <h3>{{ t('calendarPage.settings.feeds.sourcesTitle') }}</h3>
                <p class="cal-feeds__hint">{{ t('calendarPage.settings.feeds.sourcesHint') }}</p>
                <div v-for="source in sources" :key="source.key" class="su-switch-row" :data-source="source.key">
                    <div class="su-switch-row__text">
                        <label class="su-switch-row__label" :for="`cal-feed-source-${source.key}`">{{ sourceLabel(source) }}</label>
                    </div>
                    <AppSwitch
                        :id="`cal-feed-source-${source.key}`"
                        :model-value="source.includeInFeed"
                        :disabled="busy"
                        @update:model-value="setIncluded(source, !!$event)"
                    />
                </div>
            </div>
        </div>

        <AppConfirmationModal
            v-model="revokeOpen"
            :title="t('calendarPage.settings.feeds.revokeTitle')"
            :message="t('calendarPage.settings.feeds.revokeBody', { name: toRevoke?.name ?? '' })"
            :confirm-label="t('calendarPage.settings.feeds.revoke')"
            confirm-color="error"
            :loading="busy"
            @confirm="revoke"
        />
    </section>
</template>

<style scoped>
.cal-feeds__created {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: 8px;
}

.cal-feeds__url {
    display: flex;
    gap: 8px;
    width: 100%;
}

.cal-feeds__url .su-input {
    flex: 1;
    min-width: 0;
    font-family: ui-monospace, monospace;
    font-size: 13px;
}

.cal-feeds__create {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
}

.cal-feeds__create .su-input {
    flex: 1 1 200px;
    min-width: 0;
}

.cal-feeds__toggle {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
}

.cal-feeds__window {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 6px;
}

.cal-feeds__revoked summary {
    cursor: pointer;
    color: var(--gray);
    font-size: 13px;
}

.cal-feeds__sources h3 {
    margin: 0 0 4px;
    font-size: 15px;
}

.cal-feeds__warn {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
}

.cal-feeds__hint {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
}

.cal-feeds__error {
    margin: 0;
    color: var(--danger, #9b2c2c);
    font-size: 14px;
}
</style>
