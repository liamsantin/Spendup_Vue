<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { BanIcon, DotsVerticalIcon, MessagesIcon, PencilIcon, UserMinusIcon, UsersIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import FriendListItem from '@/features/friends/components/FriendListItem.vue';
import FriendNicknameModal from '@/features/friends/components/FriendNicknameModal.vue';
import { getFriendDisplayNameFromItem } from '@/features/friends/display-name';
import { useFriendsStore } from '@/features/friends/stores/friends-store';
import type { FriendItem } from '@/features/friends/types';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import { useExchangesStore } from '@/features/exchanges/stores/exchanges-store';
import { exchangeConversationPath } from '@/features/exchanges/paths';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';

const { t, locale } = useI18n();
const store = useFriendsStore();
const exchanges = useExchangesStore();
const router = useRouter();

onMounted(() => {
    void exchanges.fetchSummary();
});

/** Conversation avec la personne, dans la page Échanges. */
function openFriend(friend: FriendItem) {
    void router.push(exchangeConversationPath(friend.user.publicId));
}

const removeOpen = ref(false);
const removeTarget = ref<FriendItem | null>(null);
const nicknameOpen = ref(false);
const nicknameTarget = ref<FriendItem | null>(null);

const removeDisplayName = computed(() => (removeTarget.value ? getFriendDisplayNameFromItem(removeTarget.value) : ''));

function formatDate(value: string) {
    return new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { dateStyle: 'medium' }).format(new Date(value));
}

function openRemoveFriend(friend: FriendItem) {
    removeTarget.value = friend;
    removeOpen.value = true;
}

function onRemoveOpenChange(open: boolean) {
    removeOpen.value = open;
    if (!open) removeTarget.value = null;
}

function openNicknameModal(friend: FriendItem) {
    nicknameTarget.value = friend;
    nicknameOpen.value = true;
}

function onNicknameOpenChange(open: boolean) {
    nicknameOpen.value = open;
    if (!open) nicknameTarget.value = null;
}

async function confirmRemoveFriend() {
    const friendshipPublicId = removeTarget.value?.friendshipPublicId;
    if (!friendshipPublicId) return;
    try {
        await store.removeFriend(friendshipPublicId);
        removeOpen.value = false;
        removeTarget.value = null;
    } catch {
        // erreur via store.error
    }
}
</script>

<template>
    <div>
        <AppAlert v-if="store.error" type="error" class="su-alert" closable @dismiss="store.error = null">
            {{ store.error }}
        </AppAlert>

        <AppLoading v-if="store.loadingFriends && !store.friends.length" />
        <div v-else-if="!store.friends.length" class="su-empty">
            <span class="su-empty__mark"><UsersIcon :size="24" stroke-width="1.5" /></span>
            {{ t('friendsPage.empty.friends') }}
        </div>
        <div v-else class="su-surface">
            <FriendListItem
                v-for="(friend, i) in store.friends"
                :key="friend.friendshipPublicId"
                variant="glass"
                :index="i"
                :friendship-public-id="friend.friendshipPublicId"
                :user="friend.user"
                :nickname="friend.nickname"
                :subtitle="t('friendsPage.friends.since', { date: formatDate(friend.friendsSince) })"
                class="friend-row--link"
                role="link"
                tabindex="0"
                @click="openFriend(friend)"
                @keydown.enter="openFriend(friend)"
            >
                <template #actions>
                    <span
                        v-if="exchanges.badgeFor(friend.user.publicId) > 0"
                        class="su-chip"
                        style="--chip-color: var(--blue)"
                        :title="t('exchanges.badge', { count: exchanges.badgeFor(friend.user.publicId) })"
                        >{{ exchanges.badgeFor(friend.user.publicId) }}</span
                    >
                    <AppMenu location="bottom end">
                        <template #activator="{ props: menuProps }">
                            <button v-bind="menuProps" class="su-orb" type="button" :disabled="store.acting" :aria-label="t('common.more')">
                                <DotsVerticalIcon size="18" stroke-width="1.75" />
                            </button>
                        </template>
                        <!-- Menu Swiss (maquette 09) : icône dans un carré teinté + titre 700. -->
                        <AppSheet class="su-menu friend-actions-menu">
                            <button type="button" class="su-menu-item" @click="openFriend(friend)">
                                <span class="su-menu-item__icon"><MessagesIcon :size="18" stroke-width="1.6" /></span>
                                <span class="su-menu-item__title">{{ t('friendsPage.actions.exchanges') }}</span>
                            </button>
                            <button type="button" class="su-menu-item" @click="openNicknameModal(friend)">
                                <span class="su-menu-item__icon"><PencilIcon :size="18" stroke-width="1.6" /></span>
                                <span class="su-menu-item__title">{{ t('friendsPage.actions.nickname') }}</span>
                            </button>
                            <button type="button" class="su-menu-item" @click="openRemoveFriend(friend)">
                                <span class="su-menu-item__icon friend-actions-menu__icon--gray"
                                    ><UserMinusIcon :size="18" stroke-width="1.6"
                                /></span>
                                <span class="su-menu-item__title">{{ t('friendsPage.actions.remove') }}</span>
                            </button>
                            <button
                                type="button"
                                class="su-menu-item friend-actions-menu__item--danger"
                                @click="store.blockUser(friend.user.publicId)"
                            >
                                <span class="su-menu-item__icon friend-actions-menu__icon--danger"
                                    ><BanIcon :size="18" stroke-width="1.6"
                                /></span>
                                <span class="su-menu-item__title">{{ t('friendsPage.actions.block') }}</span>
                            </button>
                        </AppSheet>
                    </AppMenu>
                </template>
            </FriendListItem>
            <div v-if="store.hasMoreFriends" class="su-more">
                <button class="su-btn su-btn--ghost" type="button" :disabled="store.loadingMoreFriends" @click="store.loadMoreFriends()">
                    {{ t('friendsPage.loadMore') }}
                </button>
            </div>
        </div>

        <FriendNicknameModal v-model="nicknameOpen" :friend="nicknameTarget" @update:model-value="onNicknameOpenChange" />

        <AppConfirmationModal
            :model-value="removeOpen"
            :title="t('friendsPage.removeModal.title')"
            :message="t('friendsPage.removeModal.body', { name: removeDisplayName })"
            :confirm-label="t('friendsPage.removeModal.confirm')"
            confirm-color="error"
            :loading="store.acting"
            @update:model-value="onRemoveOpenChange"
            @confirm="confirmRemoveFriend"
        />
    </div>
</template>

<style scoped>
.friend-row--link {
    cursor: pointer;
}

.friend-actions-menu {
    display: flex;
    flex-direction: column;
    width: min(260px, calc(100vw - 24px));
}

.friend-actions-menu__icon--gray {
    background: var(--t-gray-bg);
    color: var(--t-gray-ink);
}

.friend-actions-menu__icon--danger {
    background: var(--danger-soft);
    color: var(--danger);
}

.friend-actions-menu__item--danger .su-menu-item__title {
    color: var(--danger);
}
</style>
