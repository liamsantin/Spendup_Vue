<script setup lang="ts">
/**
 * Conversation avec une personne : en-tête, fil en bulles (plus ancien en haut, comme une messagerie) et barre d’envoi.
 * Le fil vient de `useExchangesStore` (ouvert par la page) ; la barre ouvre la modale d’envoi sur la nature choisie.
 */
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { AddressBookIcon, ArrowsSplitIcon, CategoryIcon, FileIcon, MessagesIcon, RepeatIcon, SendIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import FilePreview from '@/features/files/components/FilePreview.vue';
import { useFriendAvatarUrl } from '@/features/friends/composables/useFriendAvatarUrl';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import { exchangesApi } from '@/features/exchanges/api';
import ExchangeSendModal from '@/features/exchanges/components/ExchangeSendModal.vue';
import ExchangeBudgetReviewModal from '@/features/exchanges/components/ExchangeBudgetReviewModal.vue';
import ExchangeRecurringAcceptModal from '@/features/exchanges/components/ExchangeRecurringAcceptModal.vue';
import ExchangeEntryItem from '@/features/exchanges/components/ExchangeEntryItem.vue';
import ExchangePersonHeader from '@/features/exchanges/components/ExchangePersonHeader.vue';
import { exchangeEntriesByDay, exchangePersonName } from '@/features/exchanges/format';
import { useExchangesStore } from '@/features/exchanges/stores/exchanges-store';
import type { ExchangeAcceptChoice, ExchangeAck, ExchangeEntry, ExchangeSendKind } from '@/features/exchanges/types';

defineProps<{ showBack?: boolean }>();
const emit = defineEmits<{ back: [] }>();

const { t, locale } = useI18n();
const store = useExchangesStore();
const name = computed(() => (store.thread ? exchangePersonName(store.thread.person) : ''));
const { avatarSrc } = useFriendAvatarUrl(
    () => store.thread?.person.publicId ?? '',
    () => store.thread?.person.profilePicture ?? null
);

const days = computed(() => exchangeEntriesByDay(store.thread?.items ?? []));

function dayLabel(day: string): string {
    const [y, m, d] = day.split('-').map(Number);
    const date = new Date(y!, m! - 1, d!);
    const today = new Date();
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return t('exchanges.chat.today');
    if (date.toDateString() === yesterday.toDateString()) return t('exchanges.chat.yesterday');
    const label = new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { weekday: 'long', day: 'numeric', month: 'long' }).format(
        date
    );
    return label.charAt(0).toLocaleUpperCase() + label.slice(1);
}

/** Bulle précédente du même côté le même jour : on ne répète pas l’avatar. */
function isGrouped(entries: ExchangeEntry[], index: number): boolean {
    return index > 0 && entries[index - 1]!.direction === entries[index]!.direction;
}

// ── défilement : en bas à l’ouverture et à chaque nouvel échange, position gardée en chargeant l’historique ──
const scroller = ref<HTMLElement | null>(null);
let keepFromBottom: number | null = null;

watch(
    () => [store.thread?.person.publicId, store.thread?.items.length] as const,
    async ([person], previous) => {
        await nextTick();
        const el = scroller.value;
        if (!el) return;
        if (keepFromBottom !== null && previous && person === previous[0]) {
            el.scrollTop = el.scrollHeight - keepFromBottom;
            keepFromBottom = null;
            return;
        }
        el.scrollTop = el.scrollHeight;
    },
    { flush: 'post' }
);

async function loadOlder() {
    const el = scroller.value;
    keepFromBottom = el ? el.scrollHeight - el.scrollTop : null;
    await store.loadMore();
}

// ── envoi ──
const sendOpen = ref(false);
const sendKind = ref<ExchangeSendKind>('file');
/** Raccourcis de la barre d’envoi ; les autres objets se choisissent dans la fenêtre d’envoi. */
const quickKinds: { kind: ExchangeSendKind; icon: unknown }[] = [
    { kind: 'file', icon: FileIcon },
    { kind: 'expenseShare', icon: ArrowsSplitIcon },
    { kind: 'recurringExpense', icon: RepeatIcon },
    { kind: 'tier', icon: AddressBookIcon },
    { kind: 'categoryTemplate', icon: CategoryIcon }
];

function openSend(kind: ExchangeSendKind = 'file') {
    sendKind.value = kind;
    sendOpen.value = true;
}

// ── aperçu d’un fichier reçu, revue d’un modèle de budget ──
const previewEntry = ref<ExchangeEntry | null>(null);
const previewOpen = computed({
    get: () => !!previewEntry.value,
    set: (value: boolean) => {
        if (!value) previewEntry.value = null;
    }
});
const reviewEntry = ref<ExchangeEntry | null>(null);
const reviewOpen = computed({
    get: () => reviewEntry.value?.kind === 'budgetTemplate',
    set: (value: boolean) => {
        if (!value) reviewEntry.value = null;
    }
});
/** Charge récurrente reçue : choix du compte avant d’accepter. */
const recurringOpen = computed({
    get: () => reviewEntry.value?.kind === 'recurringExpense',
    set: (value: boolean) => {
        if (!value) reviewEntry.value = null;
    }
});
const previewLoader = () => exchangesApi.content(previewEntry.value?.publicId ?? '');

async function onReviewAccept(choice: ExchangeAcceptChoice) {
    const entry = reviewEntry.value;
    if (!entry) return;
    try {
        await store.accept(entry.publicId, choice);
        reviewEntry.value = null;
    } catch {
        // erreur via store.error ; la revue reste ouverte
    }
}

async function run(action: (publicId: string) => Promise<unknown>, publicId: string) {
    try {
        await action(publicId);
        if (previewEntry.value?.publicId === publicId) previewEntry.value = null;
    } catch {
        // erreur via store.error
    }
}

async function onAck(publicId: string, value: ExchangeAck | null) {
    try {
        await store.ack(publicId, value);
    } catch {
        // erreur via store.error
    }
}
</script>

<template>
    <section class="chat">
        <AppLoading v-if="store.loading && !store.thread" class="chat__center" bare />
        <div v-else-if="store.notFound" class="chat__center su-empty">{{ t('exchanges.notFound') }}</div>
        <template v-else-if="store.thread">
            <ExchangePersonHeader :thread="store.thread" :show-back="showBack" @back="emit('back')" />

            <AppAlert v-if="store.error" type="error" class="chat__alert" closable @dismiss="store.error = null">
                {{ store.error }}
            </AppAlert>

            <div ref="scroller" class="chat__scroll" data-test="exchange-chat-scroll">
                <div v-if="store.hasMore" class="chat__more">
                    <button class="chat__pill" type="button" :disabled="store.loadingMore" @click="loadOlder">
                        {{ t('exchanges.loadMore') }}
                    </button>
                </div>
                <p class="chat__ephemeral">{{ t('exchanges.header.ephemeral', { days: store.thread.retentionDays }) }}</p>

                <div v-if="!store.thread.items.length" class="chat__empty">
                    <span class="chat__empty-mark"><MessagesIcon :size="28" stroke-width="1.5" /></span>
                    <p>{{ t('exchanges.empty') }}</p>
                    <button v-if="store.thread.person.canExchange" type="button" class="su-btn su-btn--ink" @click="openSend()">
                        {{ t('exchanges.chat.start', { name }) }}
                    </button>
                </div>

                <template v-for="group in days" :key="group.day">
                    <div class="chat__day">
                        <span>{{ dayLabel(group.day) }}</span>
                    </div>
                    <ExchangeEntryItem
                        v-for="(entry, index) in group.entries"
                        :key="entry.publicId"
                        :entry="entry"
                        :person-name="name"
                        :avatar-src="avatarSrc"
                        :grouped="isGrouped(group.entries, index)"
                        :acting="store.acting === entry.publicId"
                        @ack="onAck(entry.publicId, $event)"
                        @accept="run((id) => store.accept(id, $event), entry.publicId)"
                        @refuse="run(store.refuse, entry.publicId)"
                        @withdraw="run(store.withdraw, entry.publicId)"
                        @preview="previewEntry = entry"
                        @review="reviewEntry = entry"
                    />
                </template>
            </div>

            <footer v-if="store.thread.person.canExchange" class="chat__composer">
                <div class="chat__attach" role="group" :aria-label="t('exchanges.send.what')">
                    <button
                        v-for="item in quickKinds"
                        :key="item.kind"
                        type="button"
                        class="chat__attach-btn"
                        :title="t(`exchanges.send.objects.${item.kind}`)"
                        :aria-label="t(`exchanges.send.objects.${item.kind}`)"
                        @click="openSend(item.kind)"
                    >
                        <component :is="item.icon" :size="20" stroke-width="1.6" />
                    </button>
                </div>
                <button type="button" class="chat__input" data-test="exchange-composer" @click="openSend()">
                    {{ t('exchanges.chat.placeholder', { name }) }}
                </button>
                <button type="button" class="chat__send" :aria-label="t('exchanges.send.submit')" @click="openSend()">
                    <SendIcon :size="20" stroke-width="1.8" />
                </button>
            </footer>
            <footer v-else class="chat__composer chat__composer--readonly">{{ t('exchanges.chat.readOnly') }}</footer>

            <ExchangeSendModal
                v-model="sendOpen"
                :recipient-public-id="store.thread.person.publicId"
                :recipient-name="name"
                :initial-kind="sendKind"
            />
            <ExchangeBudgetReviewModal
                v-model="reviewOpen"
                :entry="reviewEntry"
                :acting="!!reviewEntry && store.acting === reviewEntry.publicId"
                @accept="onReviewAccept"
            />
            <ExchangeRecurringAcceptModal
                v-model="recurringOpen"
                :entry="reviewEntry"
                :acting="!!reviewEntry && store.acting === reviewEntry.publicId"
                @accept="onReviewAccept"
            />
            <AppModalBase
                v-model="previewOpen"
                :title="previewEntry?.file?.name || t('exchanges.actions.preview')"
                :max-width="920"
                :height="780"
                scrollable
                mobile-layout="fullscreen"
                :show-footer="false"
            >
                <FilePreview
                    v-if="previewEntry?.file"
                    :public-id="previewEntry.publicId"
                    :name-original="previewEntry.file.name"
                    :content-loader="previewLoader"
                />
            </AppModalBase>
        </template>
    </section>
</template>

<style scoped>
.chat {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    background: var(--bg);
}

.chat__center {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
}

.chat__alert {
    margin: 8px 16px 0;
}

.chat__scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 8px 16px 12px;
    background: color-mix(in srgb, var(--soft) 45%, var(--bg));
    scrollbar-width: thin;
}

.chat__more {
    display: flex;
    justify-content: center;
    margin-bottom: 8px;
}

.chat__pill {
    padding: 4px 14px;
    border: 1px solid var(--line);
    border-radius: 0;
    background: var(--bg);
    color: var(--ink);
    font-size: 0.8rem;
    cursor: pointer;
}

.chat__ephemeral {
    width: fit-content;
    max-width: 90%;
    margin: 0 auto 4px;
    padding: 4px 12px;
    border-radius: 0;
    background: var(--t-amber-bg, rgba(245, 158, 11, 0.12));
    color: var(--t-amber-ink, #92400e);
    font-size: 0.75rem;
    text-align: center;
}

.chat__day {
    display: flex;
    justify-content: center;
    margin: 14px 0 2px;
}

.chat__day span {
    padding: 3px 12px;
    border-radius: 0;
    background: var(--bg);
    box-shadow: 0 0 0 1px var(--line);
    color: var(--gray);
    font-size: 0.75rem;
}

.chat__empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    margin-top: 15%;
    color: var(--gray);
    text-align: center;
}

.chat__empty p {
    margin: 0;
}

.chat__empty-mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 56px;
    height: 56px;
    border-radius: 0;
    background: var(--blue-soft);
    color: var(--blue-ink);
}

.chat__composer {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-top: 1px solid var(--line);
    background: var(--bg);
}

.chat__composer--readonly {
    justify-content: center;
    color: var(--gray);
    font-size: 0.85rem;
}

.chat__attach {
    display: flex;
    gap: 2px;
}

.chat__attach-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--gray);
    cursor: pointer;
}

.chat__attach-btn:hover {
    background: var(--soft);
    color: var(--blue-ink);
}

.chat__input {
    flex: 1;
    min-width: 0;
    height: 36px;
    padding: 0 16px;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 0;
    background: var(--soft);
    color: var(--gray);
    font: inherit;
    text-align: left;
    white-space: nowrap;
    text-overflow: ellipsis;
    cursor: text;
}

.chat__input:hover {
    border-color: var(--blue);
}

.chat__send {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 0;
    background: var(--blue-btn);
    color: #fff;
    cursor: pointer;
}

@media (max-width: 599px) {
    .chat__attach {
        display: none;
    }
}
</style>
