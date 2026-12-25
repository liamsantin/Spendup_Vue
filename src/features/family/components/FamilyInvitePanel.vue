<script setup lang="ts">
/**
 * Bloc « Inviter » (propriétaire et admins) : un ami, ou le code / lien / QR avec expiration.
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import QRCode from 'qrcode';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { appToDemoPath, isDemoSession } from '@/features/demo/session';
import { getFriendDisplayNameFromItem } from '@/features/friends/display-name';
import { listAllFriends } from '@/features/friends/list-all';
import type { FriendItem } from '@/features/friends/types';
import { FAMILY_CODE_DEFAULT_DAYS, familyCodeState, familyJoinPath, formatFamilyCode } from '@/features/family/rules';
import { useFamilyStore } from '@/features/family/stores/family-store';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';

const { t, locale } = useI18n();
const store = useFamilyStore();

const friends = ref<FriendItem[]>([]);
const friendsLoaded = ref(false);
const selectedFriend = ref<string | null>(null);
const days = ref(FAMILY_CODE_DEFAULT_DAYS);
const copied = ref(false);
const qrDataUrl = ref<string | null>(null);

const dayItems = computed(() => [1, 3, 7, 14, 30].map((value) => ({ title: t('familyPage.code.days', { count: value }, value), value })));

/** Amis qui ne sont ni membres ni déjà invités. */
const friendItems = computed(() => {
    const taken = new Set([
        ...store.members.map((member) => member.user.publicId),
        ...store.pendingInvitations.map((invitation) => invitation.invitee.publicId)
    ]);
    return friends.value
        .filter((friend) => !taken.has(friend.user.publicId))
        .map((friend) => ({ title: getFriendDisplayNameFromItem(friend), value: friend.user.publicId }));
});

const full = computed(() => store.seatsLeft <= 0);
const codeState = computed(() => familyCodeState(store.code));
const link = computed(() => {
    if (!store.code || codeState.value !== 'active') return null;
    const path = familyJoinPath(store.code.code);
    return `${window.location.origin}${isDemoSession() ? appToDemoPath(path) : path}`;
});
const expiresLabel = computed(() =>
    store.code?.expiresAt
        ? new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { dateStyle: 'medium', timeStyle: 'short' }).format(
              new Date(store.code.expiresAt)
          )
        : null
);

onMounted(async () => {
    try {
        friends.value = await listAllFriends();
    } catch {
        friends.value = [];
    } finally {
        friendsLoaded.value = true;
    }
});

watch(
    link,
    async (value) => {
        qrDataUrl.value = null;
        if (!value) return;
        try {
            qrDataUrl.value = await QRCode.toDataURL(value, { width: 200, margin: 2, errorCorrectionLevel: 'M' });
        } catch {
            qrDataUrl.value = null;
        }
    },
    { immediate: true }
);

async function invite() {
    if (!selectedFriend.value) return;
    try {
        await store.invite(selectedFriend.value);
        selectedFriend.value = null;
    } catch {
        // erreur via store.error
    }
}

async function activate(regenerate: boolean) {
    try {
        await store.activateCode(regenerate, days.value);
    } catch {
        // erreur via store.error
    }
}

async function deactivate() {
    try {
        await store.deactivateCode();
    } catch {
        // erreur via store.error
    }
}

async function copyLink() {
    if (!link.value) return;
    try {
        await navigator.clipboard.writeText(link.value);
        copied.value = true;
        setTimeout(() => (copied.value = false), 2000);
    } catch {
        copied.value = false;
    }
}
</script>

<template>
    <section class="su-section">
        <header class="su-section__head">
            <div>
                <h2>{{ t('familyPage.invite.title') }}</h2>
                <p>{{ full ? t('familyPage.invite.full') : t('familyPage.invite.subtitle', { count: store.seatsLeft }) }}</p>
            </div>
        </header>

        <div v-if="store.permissions?.canInvite" class="family-invite">
            <h3 class="family-invite__title">{{ t('familyPage.invite.friendTitle') }}</h3>
            <p v-if="friendsLoaded && !friendItems.length" class="family-invite__hint">
                {{ t('familyPage.invite.noFriends') }}
                <RouterLink to="/app/friends">{{ t('familyPage.invite.addFriends') }}</RouterLink>
            </p>
            <div v-else class="family-invite__row">
                <AppSelect
                    v-model="selectedFriend"
                    :items="friendItems"
                    item-title="title"
                    item-value="value"
                    :label="t('familyPage.invite.friend')"
                    :disabled="full"
                    hide-details
                />
                <button type="button" class="su-btn su-btn--ink" :disabled="full || !selectedFriend || store.acting" @click="invite">
                    {{ t('familyPage.invite.send') }}
                </button>
            </div>
        </div>

        <div v-if="store.permissions?.canManageCode && store.code" class="family-invite">
            <h3 class="family-invite__title">{{ t('familyPage.code.title') }}</h3>
            <p class="family-invite__hint">{{ t('familyPage.code.hint') }}</p>

            <template v-if="codeState === 'active'">
                <div class="family-code">
                    <div class="family-code__main">
                        <p class="family-code__value" data-test="family-code">{{ formatFamilyCode(store.code.code) }}</p>
                        <p class="family-invite__hint">{{ t('familyPage.code.expires', { date: expiresLabel }) }}</p>
                        <p class="family-code__link">{{ link }}</p>
                        <div class="family-invite__row">
                            <button type="button" class="su-btn su-btn--sm" @click="copyLink">
                                {{ copied ? t('familyPage.code.copied') : t('familyPage.code.copy') }}
                            </button>
                            <button type="button" class="su-btn su-btn--sm" :disabled="store.acting" @click="activate(true)">
                                {{ t('familyPage.code.regenerate') }}
                            </button>
                            <button type="button" class="su-btn su-btn--sm su-btn--danger" :disabled="store.acting" @click="deactivate">
                                {{ t('familyPage.code.deactivate') }}
                            </button>
                        </div>
                    </div>
                    <img
                        v-if="qrDataUrl"
                        class="family-code__qr"
                        :src="qrDataUrl"
                        width="160"
                        height="160"
                        :alt="t('familyPage.code.qrAlt')"
                    />
                </div>
            </template>
            <template v-else>
                <p class="family-invite__hint">
                    {{ codeState === 'expired' ? t('familyPage.code.expired') : t('familyPage.code.inactive') }}
                </p>
                <div class="family-invite__row">
                    <AppSelect
                        v-model="days"
                        :items="dayItems"
                        item-title="title"
                        item-value="value"
                        :label="t('familyPage.code.duration')"
                        hide-details
                    />
                    <button
                        type="button"
                        class="su-btn su-btn--ink"
                        :disabled="store.acting || full"
                        @click="activate(codeState === 'expired')"
                    >
                        {{ t('familyPage.code.activate') }}
                    </button>
                </div>
            </template>
        </div>
    </section>
</template>

<style scoped>
.family-invite {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    padding-top: 12px;
}

.family-invite + .family-invite {
    margin-top: 12px;
    border-top: 1px solid var(--line, rgba(0, 0, 0, 0.08));
}

.family-invite__title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
}

.family-invite__hint {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
    line-height: 1.45;
}

.family-invite__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
}

.family-invite__row > :first-child:not(button) {
    flex: 1 1 220px;
}

.family-code {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    align-items: center;
    justify-content: space-between;
}

.family-code__main {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
    min-width: 0;
    flex: 1 1 260px;
}

.family-code__value {
    margin: 0;
    font-size: 26px;
    font-weight: 700;
    letter-spacing: 0.12em;
    font-variant-numeric: tabular-nums;
}

.family-code__link {
    margin: 0;
    font-size: 13px;
    overflow-wrap: anywhere;
}

.family-code__qr {
    flex: none;
    border-radius: 8px;
}
</style>
