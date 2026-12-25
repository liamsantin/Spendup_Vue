<script setup lang="ts">
/**
 * Proches de confiance du dossier (phase 4) : invitation, réglages, retrait ; empreinte de la clé de chaque proche
 * accepté, à comparer de vive voix avec celle qu'il voit (D7). La clé du dossier est scellée automatiquement pour chaque
 * proche accepté. Tant que l'accès n'est pas ouvert, le proche n'en voit que l'existence. Le propriétaire ouvre sans délai,
 * refuse, retire ou referme ici, en un geste.
 */
defineOptions({ name: 'LegacyContactsCard' });

import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { FingerprintIcon, PencilIcon, TrashIcon, UserPlusIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import LegacyContactEditorModal from '@/features/legacy/components/modals/LegacyContactEditorModal.vue';
import { LEGACY_CONTACTS_MAX, type LegacyContact, type LegacyRequestReason } from '@/features/legacy/contacts';
import { formatLegacyDate } from '@/features/legacy/format';
import { LEGACY_SECTIONS } from '@/features/legacy/sections';
import { useLegacyContactsStore } from '@/features/legacy/stores/legacy-contacts-store';

const { t, locale } = useI18n();
const store = useLegacyContactsStore();

const editorOpen = ref(false);
const editing = ref<LegacyContact | null>(null);
const toRevoke = ref<LegacyContact | null>(null);

const full = computed(() => store.contacts.length >= LEGACY_CONTACTS_MAX);
const revokeOpen = computed({
    get: () => toRevoke.value != null,
    set: (value: boolean) => {
        if (!value) toRevoke.value = null;
    }
});

onMounted(() => {
    void store.loadContacts();
});

function nameOf(contact: LegacyContact): string {
    return contact.contactName ?? contact.inviteEmail ?? '';
}

function reasonsOf(contact: LegacyContact): string {
    const reasons = [
        contact.mayRequestDeath ? t('legacyPage.contacts.reasons.death') : null,
        contact.mayRequestIncapacity ? t('legacyPage.contacts.reasons.incapacity') : null
    ].filter(Boolean);
    return reasons.join(', ');
}

function openInvite() {
    editing.value = null;
    editorOpen.value = true;
}

function openEdit(contact: LegacyContact) {
    editing.value = contact;
    editorOpen.value = true;
}

function reasonsAllowed(contact: LegacyContact): LegacyRequestReason[] {
    return [contact.mayRequestDeath ? ('death' as const) : null, contact.mayRequestIncapacity ? ('incapacity' as const) : null].filter(
        (reason): reason is LegacyRequestReason => reason != null
    );
}

function accessText(contact: LegacyContact): string {
    const request = contact.latestRequest;
    if (!request) return '';
    if (request.status === 'pending' && request.opensAt) {
        return t('legacyPage.access.opensAt', { date: formatLegacyDate(request.opensAt, locale.value) });
    }
    if (request.status === 'pending') return t('legacyPage.access.noticePending');
    if (request.status === 'refused' && request.blockedUntil) {
        return t('legacyPage.access.blocked', { date: formatLegacyDate(request.blockedUntil, locale.value) });
    }
    return t(`legacyPage.access.status.${request.status}`);
}

async function act(action: () => Promise<unknown>) {
    try {
        await action();
    } catch {
        // erreur exposée par le store
    }
}

async function confirmRevoke() {
    const contact = toRevoke.value;
    if (!contact) return;
    try {
        await store.revoke(contact.publicId);
    } catch {
        // erreur exposée par le store
    }
    toRevoke.value = null;
}
</script>

<template>
    <section class="su-section" data-test="legacy-contacts">
        <header class="su-section__head">
            <div>
                <h2>{{ t('legacyPage.contacts.title') }}</h2>
                <p>{{ t('legacyPage.contacts.text') }}</p>
            </div>
            <button
                type="button"
                class="su-btn su-btn--sm"
                data-test="legacy-contact-invite"
                :disabled="store.acting || full"
                @click="openInvite"
            >
                <UserPlusIcon size="16" aria-hidden="true" />
                {{ t('legacyPage.contacts.invite') }}
            </button>
        </header>

        <AppAlert
            v-if="store.error && !editorOpen"
            type="error"
            class="mb-3"
            closable
            data-test="legacy-contacts-error"
            @dismiss="store.clearError()"
        >
            {{ store.error }}
        </AppAlert>
        <AppAlert v-if="store.sealPending" type="warning" class="mb-3" data-test="legacy-contacts-seal-pending">
            {{ t('legacyPage.contacts.sealPending') }}
        </AppAlert>
        <p v-if="full" class="legacy-contacts__hint">{{ t('legacyPage.contacts.full', { max: LEGACY_CONTACTS_MAX }) }}</p>

        <p v-if="store.contacts.length === 0 && !store.loading" class="legacy-contacts__hint" data-test="legacy-contacts-empty">
            {{ t('legacyPage.contacts.empty') }}
        </p>
        <ul v-else class="legacy-contacts__list">
            <li v-for="contact in store.contacts" :key="contact.publicId" class="legacy-contacts__item" data-test="legacy-contact">
                <div class="legacy-contacts__main">
                    <div class="legacy-contacts__name">
                        <strong>{{ nameOf(contact) }}</strong>
                        <span class="legacy-contacts__relation">{{ t(`legacyPage.contacts.relations.${contact.relation}`) }}</span>
                        <span
                            class="legacy-contacts__status"
                            :class="`legacy-contacts__status--${contact.status}`"
                            data-test="legacy-contact-status"
                        >
                            {{ t(`legacyPage.contacts.status.${contact.status}`) }}
                        </span>
                    </div>
                    <p class="legacy-contacts__meta">
                        {{ t('legacyPage.contacts.sectionsCount', { count: contact.sections.length, total: LEGACY_SECTIONS.length }) }} ·
                        {{ t('legacyPage.contacts.waitShort', { count: contact.waitDays }, contact.waitDays) }} ·
                        {{ reasonsOf(contact) }}
                    </p>
                    <p v-if="contact.status === 'invited' && contact.invitationExpiresAt" class="legacy-contacts__meta">
                        {{ t('legacyPage.contacts.expires', { date: formatLegacyDate(contact.invitationExpiresAt, locale) }) }}
                    </p>
                    <template v-else-if="contact.status === 'accepted'">
                        <p class="legacy-contacts__fingerprint" data-test="legacy-contact-fingerprint">
                            <FingerprintIcon size="14" aria-hidden="true" />
                            <span>{{ t('legacyPage.contacts.fingerprint') }}</span>
                            <code>{{ store.fingerprintOf(contact.contactPublicKey) ?? t('legacyPage.contacts.noKey') }}</code>
                        </p>
                        <p class="legacy-contacts__meta" data-test="legacy-contact-sealed">
                            {{ contact.sealed ? t('legacyPage.contacts.sealed') : t('legacyPage.contacts.notSealed') }}
                        </p>
                        <p v-if="contact.latestRequest" class="legacy-contacts__meta" data-test="legacy-contact-access">
                            {{ accessText(contact) }}
                        </p>
                    </template>
                </div>
                <div class="legacy-contacts__actions">
                    <template
                        v-if="
                            contact.status === 'accepted' &&
                            contact.sealed &&
                            contact.latestRequest?.status !== 'opened' &&
                            contact.latestRequest?.status !== 'closed'
                        "
                    >
                        <button
                            v-if="contact.latestRequest?.status === 'pending'"
                            type="button"
                            class="su-btn su-btn--sm"
                            data-test="legacy-contact-refuse"
                            :disabled="store.acting"
                            @click="act(() => store.refuseAccess(contact.latestRequest!.publicId))"
                        >
                            {{ t('legacyPage.access.refuse') }}
                        </button>
                        <button
                            v-for="reason in reasonsAllowed(contact)"
                            :key="reason"
                            type="button"
                            class="su-btn su-btn--sm"
                            :data-test="`legacy-contact-open-${reason}`"
                            :disabled="store.acting"
                            @click="act(() => store.openAccess(contact.publicId, reason))"
                        >
                            {{ t(`legacyPage.access.open.${reason}`) }}
                        </button>
                    </template>
                    <template v-else-if="contact.latestRequest?.status === 'opened'">
                        <button
                            type="button"
                            class="su-btn su-btn--sm"
                            data-test="legacy-contact-revoke-access"
                            :disabled="store.acting"
                            @click="act(() => store.revokeAccess(contact.latestRequest!.publicId))"
                        >
                            {{ t('legacyPage.access.revoke') }}
                        </button>
                        <button
                            v-if="contact.latestRequest.reason === 'incapacity'"
                            type="button"
                            class="su-btn su-btn--sm"
                            data-test="legacy-contact-close"
                            :disabled="store.acting"
                            @click="act(() => store.closeAccess(contact.latestRequest!.publicId))"
                        >
                            {{ t('legacyPage.access.close') }}
                        </button>
                    </template>
                    <button
                        v-if="contact.latestRequest?.status === 'closed' && contact.latestRequest.reason === 'incapacity'"
                        type="button"
                        class="su-btn su-btn--sm"
                        data-test="legacy-contact-reopen"
                        :disabled="store.acting"
                        @click="act(() => store.reopenAccess(contact.latestRequest!.publicId))"
                    >
                        {{ t('legacyPage.access.reopen') }}
                    </button>
                    <button
                        type="button"
                        class="su-btn su-btn--sm"
                        data-test="legacy-contact-edit"
                        :disabled="store.acting"
                        :aria-label="t('legacyPage.contacts.edit', { name: nameOf(contact) })"
                        @click="openEdit(contact)"
                    >
                        <PencilIcon size="16" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        class="su-btn su-btn--sm"
                        data-test="legacy-contact-revoke"
                        :disabled="store.acting"
                        :aria-label="t('legacyPage.contacts.revoke.action', { name: nameOf(contact) })"
                        @click="toRevoke = contact"
                    >
                        <TrashIcon size="16" aria-hidden="true" />
                    </button>
                </div>
            </li>
        </ul>
        <p v-if="store.contacts.some((c) => c.status === 'accepted')" class="legacy-contacts__hint">
            {{ t('legacyPage.contacts.compareHint') }}
        </p>

        <LegacyContactEditorModal v-model="editorOpen" :contact="editing" />
        <AppConfirmationModal
            v-model="revokeOpen"
            :title="t('legacyPage.contacts.revoke.title')"
            :message="t('legacyPage.contacts.revoke.message', { name: toRevoke ? nameOf(toRevoke) : '' })"
            :confirm-label="t('legacyPage.contacts.revoke.confirm')"
            confirm-color="error"
            :loading="store.acting"
            @confirm="confirmRevoke"
        />
    </section>
</template>

<style scoped>
.legacy-contacts__list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.legacy-contacts__item {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 12px;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: 12px;
}

.legacy-contacts__main {
    flex: 1 1 240px;
    min-width: 0;
}

.legacy-contacts__name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    overflow-wrap: anywhere;
}

.legacy-contacts__relation,
.legacy-contacts__meta,
.legacy-contacts__hint {
    color: var(--gray);
    font-size: 13px;
}

.legacy-contacts__meta,
.legacy-contacts__hint {
    margin: 4px 0 0;
}

.legacy-contacts__status {
    padding: 1px 8px;
    border-radius: 999px;
    background: var(--soft);
    font-size: 12px;
}

.legacy-contacts__status--accepted {
    color: rgb(var(--app-theme-success));
}

.legacy-contacts__fingerprint {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin: 6px 0 0;
    font-size: 13px;
}

.legacy-contacts__fingerprint code {
    font-family: ui-monospace, monospace;
    letter-spacing: 0.04em;
}

/* téléphone : les actions passent sous le proche */
.legacy-contacts__actions {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: flex-end;
    gap: 6px;
    max-width: 100%;
    margin-left: auto;
}
</style>
