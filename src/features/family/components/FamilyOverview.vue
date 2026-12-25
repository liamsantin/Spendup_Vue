<script setup lang="ts">
/**
 * Avec foyer : en-tête, ressources communes (« En commun »), membres (actions selon les droits), invitations en attente,
 * bloc « Inviter », zone de danger.
 * Propriétaire : transférer la propriété (il devient admin, puis peut quitter) ou dissoudre le foyer.
 */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import FriendListItem from '@/features/friends/components/FriendListItem.vue';
import { getFriendDisplayName } from '@/features/friends/display-name';
import FamilyEditModal from '@/features/family/components/FamilyEditModal.vue';
import FamilyInvitePanel from '@/features/family/components/FamilyInvitePanel.vue';
import FamilySharedResources from '@/features/family/components/FamilySharedResources.vue';
import { familyPlanNotice, memberActions } from '@/features/family/rules';
import { useFamilyStore } from '@/features/family/stores/family-store';
import type { FamilyMember } from '@/features/family/types';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import { useExchangesStore } from '@/features/exchanges/stores/exchanges-store';
import { exchangeConversationPath } from '@/features/exchanges/paths';

const { t, locale } = useI18n();
const store = useFamilyStore();
const router = useRouter();
// Pastilles d'échanges : aussi pour un membre qui n'est pas un ami (roadmap Échanges, phase 2).
const exchanges = useExchangesStore();
onMounted(() => {
    void exchanges.fetchSummary();
});

function openExchanges(member: FamilyMember) {
    void router.push(exchangeConversationPath(member.user.publicId));
}
const planNotice = computed(() => familyPlanNotice(store.family));

const editOpen = ref(false);
const leaveOpen = ref(false);
const dissolveOpen = ref(false);
const transferTo = ref<string | null>(null);
const transferOpen = ref(false);
const removing = ref<FamilyMember | null>(null);
const removeOpen = computed({
    get: () => removing.value != null,
    set: (value: boolean) => {
        if (!value) removing.value = null;
    }
});

const family = computed(() => store.family!);
const permissions = computed(() => family.value.permissions);
const canInviteOrCode = computed(() => permissions.value.canInvite || permissions.value.canManageCode);
const transferItems = computed(() =>
    store.members
        .filter((member) => !member.isMe)
        .map((member) => ({ title: getFriendDisplayName(member.user), value: member.memberPublicId }))
);
const transferName = computed(() => transferItems.value.find((item) => item.value === transferTo.value)?.title ?? '');

function formatDate(value: string | null, withTime = false) {
    if (!value) return '';
    return new Intl.DateTimeFormat(
        resolveFormatLocale(locale.value),
        withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }
    ).format(new Date(value));
}

function memberLine(member: FamilyMember) {
    const role = t(`familyPage.roles.${member.role}`);
    return member.joinedAt ? t('familyPage.members.line', { role, date: formatDate(member.joinedAt) }) : role;
}

function actionsFor(member: FamilyMember) {
    return memberActions(member, permissions.value, family.value.myRole);
}

async function safely(action: () => Promise<unknown>) {
    try {
        await action();
    } catch {
        // erreur via store.error
    }
}

async function confirmRemove() {
    const member = removing.value;
    if (!member) return;
    await safely(() => store.removeMember(member.memberPublicId));
    removing.value = null;
}

async function confirmLeave() {
    await safely(() => store.leave());
    leaveOpen.value = false;
}

async function confirmTransfer() {
    const target = transferTo.value;
    if (!target) return;
    await safely(() => store.transfer(target));
    transferOpen.value = false;
    transferTo.value = null;
}

async function confirmDissolve() {
    await safely(() => store.dissolve());
    dissolveOpen.value = false;
}
</script>

<template>
    <div class="family-overview">
        <section class="su-section family-head">
            <header class="su-section__head">
                <div>
                    <h2 data-test="family-name">{{ family.name }}</h2>
                    <p v-if="family.description">{{ family.description }}</p>
                </div>
                <button v-if="permissions.canEdit" type="button" class="su-btn su-btn--sm" @click="editOpen = true">
                    {{ t('familyPage.actions.edit') }}
                </button>
            </header>
            <dl class="family-head__facts">
                <div>
                    <dt>{{ t('familyPage.facts.members') }}</dt>
                    <dd>{{ t('familyPage.facts.seats', { used: family.seatsUsed, max: family.maxMembers }) }}</dd>
                </div>
                <div>
                    <dt>{{ t('familyPage.facts.owner') }}</dt>
                    <dd>{{ getFriendDisplayName(family.owner) }}</dd>
                </div>
                <div>
                    <dt>{{ t('familyPage.facts.myRole') }}</dt>
                    <dd>{{ t(`familyPage.roles.${family.myRole}`) }}</dd>
                </div>
                <div>
                    <dt>{{ t('familyPage.fields.currency') }}</dt>
                    <dd>{{ family.currency }}</dd>
                </div>
            </dl>
        </section>

        <div v-if="planNotice" class="family-plan" :class="`family-plan--${planNotice.state}`" role="status" data-test="family-plan">
            <strong>{{ t(`familyPage.plan.${planNotice.state}.title`) }}</strong>
            <span>
                {{
                    t(`familyPage.plan.${planNotice.state}.body`, {
                        readOnly: formatDate(planNotice.readOnlyFrom),
                        dissolves: formatDate(planNotice.dissolvesAt)
                    })
                }}
            </span>
        </div>

        <FamilySharedResources />

        <div class="su-split">
            <section class="su-section">
                <header class="su-section__head">
                    <div>
                        <h2>{{ t('familyPage.members.title') }}</h2>
                        <p>{{ t('familyPage.members.subtitle') }}</p>
                    </div>
                </header>
                <FriendListItem
                    v-for="(member, i) in store.members"
                    :key="member.memberPublicId"
                    variant="glass"
                    :index="i"
                    :user="member.user"
                    :subtitle="memberLine(member)"
                    :data-member-id="member.memberPublicId"
                >
                    <template #actions>
                        <span v-if="member.isMe" class="family-me">{{ t('familyPage.members.me') }}</span>
                        <template v-else>
                            <span
                                v-if="exchanges.badgeFor(member.user.publicId) > 0"
                                class="su-chip"
                                style="--chip-color: var(--blue)"
                                data-test="family-exchange-badge"
                                :title="t('exchanges.badge', { count: exchanges.badgeFor(member.user.publicId) })"
                                >{{ exchanges.badgeFor(member.user.publicId) }}</span
                            >
                            <button type="button" class="su-btn su-btn--sm" data-test="family-exchanges" @click="openExchanges(member)">
                                {{ t('friendsPage.actions.exchanges') }}
                            </button>
                        </template>
                        <button
                            v-if="actionsFor(member).promote"
                            type="button"
                            class="su-btn su-btn--sm"
                            :disabled="store.acting"
                            @click="safely(() => store.setRole(member.memberPublicId, 'admin'))"
                        >
                            {{ t('familyPage.actions.promote') }}
                        </button>
                        <button
                            v-if="actionsFor(member).demote"
                            type="button"
                            class="su-btn su-btn--sm"
                            :disabled="store.acting"
                            @click="safely(() => store.setRole(member.memberPublicId, 'membre'))"
                        >
                            {{ t('familyPage.actions.demote') }}
                        </button>
                        <button
                            v-if="actionsFor(member).remove"
                            type="button"
                            class="su-btn su-btn--sm su-btn--danger"
                            :disabled="store.acting"
                            @click="removing = member"
                        >
                            {{ t('familyPage.actions.remove') }}
                        </button>
                    </template>
                </FriendListItem>

                <template v-if="store.pendingInvitations.length">
                    <h3 class="family-sub">{{ t('familyPage.pending.title') }}</h3>
                    <FriendListItem
                        v-for="(invitation, i) in store.pendingInvitations"
                        :key="invitation.invitationPublicId"
                        variant="glass"
                        :index="i"
                        :user="invitation.invitee"
                        :subtitle="t('familyPage.pending.line', { date: formatDate(invitation.invitedAt) })"
                    >
                        <template #actions>
                            <button
                                type="button"
                                class="su-btn su-btn--sm su-btn--danger"
                                :disabled="store.acting"
                                @click="safely(() => store.cancelInvitation(invitation.invitationPublicId))"
                            >
                                {{ t('familyPage.actions.cancelInvitation') }}
                            </button>
                        </template>
                    </FriendListItem>
                </template>
            </section>

            <FamilyInvitePanel v-if="canInviteOrCode" />
        </div>

        <section class="su-section family-danger">
            <header class="su-section__head">
                <div>
                    <h2>{{ t('familyPage.danger.title') }}</h2>
                    <p>{{ permissions.canLeave ? t('familyPage.danger.leaveHint') : t('familyPage.danger.ownerHint') }}</p>
                </div>
                <button
                    v-if="permissions.canLeave"
                    type="button"
                    class="su-btn su-btn--danger"
                    :disabled="store.acting"
                    @click="leaveOpen = true"
                >
                    {{ t('familyPage.actions.leave') }}
                </button>
            </header>

            <div v-if="permissions.canTransferOwnership" class="family-danger__row">
                <div class="family-danger__text">
                    <h3>{{ t('familyPage.danger.transferTitle') }}</h3>
                    <p>{{ transferItems.length ? t('familyPage.danger.transferHint') : t('familyPage.danger.transferAlone') }}</p>
                </div>
                <div v-if="transferItems.length" class="family-danger__actions">
                    <AppSelect
                        v-model="transferTo"
                        :items="transferItems"
                        item-title="title"
                        item-value="value"
                        :label="t('familyPage.danger.newOwner')"
                        hide-details
                    />
                    <button type="button" class="su-btn" :disabled="store.acting || !transferTo" @click="transferOpen = true">
                        {{ t('familyPage.actions.transfer') }}
                    </button>
                </div>
            </div>

            <div v-if="permissions.canDissolve" class="family-danger__row">
                <div class="family-danger__text">
                    <h3>{{ t('familyPage.danger.dissolveTitle') }}</h3>
                    <p>{{ t('familyPage.danger.dissolveHint') }}</p>
                </div>
                <button type="button" class="su-btn su-btn--danger" :disabled="store.acting" @click="dissolveOpen = true">
                    {{ t('familyPage.actions.dissolve') }}
                </button>
            </div>
        </section>

        <FamilyEditModal v-model="editOpen" />

        <AppConfirmationModal
            v-model="removeOpen"
            :title="t('familyPage.confirm.removeTitle')"
            :message="removing ? t('familyPage.confirm.removeBody', { name: getFriendDisplayName(removing.user) }) : ''"
            :confirm-label="t('familyPage.actions.remove')"
            :loading="store.acting"
            @confirm="confirmRemove"
        />
        <AppConfirmationModal
            v-model="leaveOpen"
            :title="t('familyPage.confirm.leaveTitle')"
            :message="t('familyPage.confirm.leaveBody', { name: family.name })"
            :confirm-label="t('familyPage.actions.leave')"
            :loading="store.acting"
            @confirm="confirmLeave"
        />
        <AppConfirmationModal
            v-model="transferOpen"
            :title="t('familyPage.confirm.transferTitle')"
            :message="t('familyPage.confirm.transferBody', { name: transferName })"
            :confirm-label="t('familyPage.actions.transfer')"
            :loading="store.acting"
            @confirm="confirmTransfer"
        />
        <AppConfirmationModal
            v-model="dissolveOpen"
            :title="t('familyPage.confirm.dissolveTitle')"
            :message="t('familyPage.confirm.dissolveBody', { name: family.name })"
            :confirm-label="t('familyPage.actions.dissolve')"
            :loading="store.acting"
            @confirm="confirmDissolve"
        />
    </div>
</template>

<style scoped>
/* minmax(0) : sans lui, la ligne la plus large d'une carte élargit toute la page */
.family-overview {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
}

.family-danger__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid var(--line, rgba(0, 0, 0, 0.08));
}

.family-danger__text h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
}

.family-danger__text p {
    margin: 4px 0 0;
    color: var(--gray);
    font-size: 13px;
}

.family-danger__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    min-width: min(100%, 320px);
}

.family-danger__actions > :first-child {
    flex: 1 1 200px;
}

.family-head__facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 12px;
    margin: 12px 0 0;
}

.family-head__facts dt {
    color: var(--gray);
    font-size: 12px;
}

.family-head__facts dd {
    margin: 2px 0 0;
    font-weight: 600;
}

.family-sub {
    margin: 18px 0 6px;
    font-size: 15px;
    font-weight: 600;
}

.family-me {
    color: var(--gray);
    font-size: 13px;
}

.family-plan {
    display: grid;
    gap: 4px;
    padding: 12px 16px;
    border-radius: 12px;
    border: 1px solid var(--line, rgba(0, 0, 0, 0.08));
    background: var(--t-amber-bg);
    font-size: 14px;
}

.family-plan--readOnly {
    background: var(--danger-soft);
}
</style>
