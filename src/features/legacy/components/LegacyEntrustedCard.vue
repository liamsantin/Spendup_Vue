<script setup lang="ts">
/**
 * Dossiers qui me sont confiés (phase 4) : invitations reçues à son adresse vérifiée et désignations acceptées.
 * Tant que l'accès n'est pas ouvert : existence et réglages seulement. Une fois ouvert : lecture et impression des parties
 * choisies. Accepter crée au besoin sa paire de clés (Coffre ouvert) ; son empreinte se compare de vive voix (D7).
 */
defineOptions({ name: 'LegacyEntrustedCard' });

import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { CheckIcon, FingerprintIcon, LogoutIcon, XIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import LegacyOpenedView from '@/features/legacy/components/LegacyOpenedView.vue';
import { isDemoSession } from '@/features/demo/session';
import type { LegacyEntrusted, LegacyRequestReason } from '@/features/legacy/contacts';
import { formatLegacyDate } from '@/features/legacy/format';
import { LEGACY_SECTIONS } from '@/features/legacy/sections';
import { useLegacyContactsStore } from '@/features/legacy/stores/legacy-contacts-store';

const { t, locale } = useI18n();
const store = useLegacyContactsStore();

const toLeave = ref<LegacyEntrusted | null>(null);
const readingId = ref<string | null>(null);
const leaveOpen = computed({
    get: () => toLeave.value != null,
    set: (value: boolean) => {
        if (!value) toLeave.value = null;
    }
});
const hasAccepted = computed(() => store.entrusted.some((e) => e.status === 'accepted'));

onMounted(() => {
    void store.loadEntrusted();
});

function reasonsOf(entry: LegacyEntrusted): string {
    return [
        entry.mayRequestDeath ? t('legacyPage.contacts.reasons.death') : null,
        entry.mayRequestIncapacity ? t('legacyPage.contacts.reasons.incapacity') : null
    ]
        .filter(Boolean)
        .join(', ');
}

async function act(action: () => Promise<unknown>) {
    try {
        await action();
    } catch {
        // erreur exposée par le store
    }
}

function reasonsAllowed(entry: LegacyEntrusted): LegacyRequestReason[] {
    return [entry.mayRequestDeath ? ('death' as const) : null, entry.mayRequestIncapacity ? ('incapacity' as const) : null].filter(
        (reason): reason is LegacyRequestReason => reason != null
    );
}

function accessText(entry: LegacyEntrusted): string {
    const request = entry.latestRequest;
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

function canRequest(entry: LegacyEntrusted): boolean {
    const status = entry.latestRequest?.status;
    if (entry.status !== 'accepted' || !entry.sealed) return false;
    if (status === 'pending' || status === 'opened') return false;
    const until = entry.latestRequest?.blockedUntil;
    return !until || new Date(until).getTime() <= Date.now();
}

async function confirmLeave() {
    const entry = toLeave.value;
    if (entry) await act(() => store.leave(entry.publicId));
    toLeave.value = null;
}
</script>

<template>
    <section v-if="store.entrusted.length > 0" class="su-section" data-test="legacy-entrusted">
        <header class="su-section__head">
            <div>
                <h2>{{ t('legacyPage.entrusted.title') }}</h2>
                <p>{{ t('legacyPage.entrusted.text') }}</p>
            </div>
        </header>
        <AppAlert v-if="store.error" type="error" class="mb-3" closable data-test="legacy-entrusted-error" @dismiss="store.clearError()">
            {{ store.error }}
        </AppAlert>

        <LegacyOpenedView v-if="readingId" :public-id="readingId" @back="readingId = null" />
        <ul v-else class="legacy-entrusted__list">
            <li v-for="entry in store.entrusted" :key="entry.publicId" class="legacy-entrusted__item" data-test="legacy-entrusted-item">
                <div class="legacy-entrusted__main">
                    <strong>{{ t(`legacyPage.entrusted.from`, { name: entry.ownerName }) }}</strong>
                    <span class="legacy-entrusted__status" data-test="legacy-entrusted-status">
                        {{ t(`legacyPage.entrusted.status.${entry.status}`) }}
                    </span>
                    <p class="legacy-entrusted__meta">
                        {{ t(`legacyPage.contacts.relations.${entry.relation}`) }} ·
                        {{ t('legacyPage.contacts.sectionsCount', { count: entry.sections.length, total: LEGACY_SECTIONS.length }) }} ·
                        {{ t('legacyPage.contacts.waitShort', { count: entry.waitDays }, entry.waitDays) }} ·
                        {{ reasonsOf(entry) }}
                    </p>
                    <p v-if="entry.status === 'invited' && entry.invitationExpiresAt" class="legacy-entrusted__meta">
                        {{ t('legacyPage.contacts.expires', { date: formatLegacyDate(entry.invitationExpiresAt, locale) }) }}
                    </p>
                    <p v-else-if="entry.status === 'accepted'" class="legacy-entrusted__meta" data-test="legacy-entrusted-sealed">
                        {{ entry.sealed ? t('legacyPage.entrusted.sealed') : t('legacyPage.entrusted.notSealed') }}
                    </p>
                    <p v-if="entry.latestRequest" class="legacy-entrusted__meta" data-test="legacy-entrusted-access">
                        {{ accessText(entry) }}
                    </p>
                </div>
                <div class="legacy-entrusted__actions">
                    <template v-if="canRequest(entry)">
                        <button
                            v-for="reason in reasonsAllowed(entry)"
                            :key="reason"
                            type="button"
                            class="su-btn su-btn--sm"
                            :data-test="`legacy-entrusted-request-${reason}`"
                            :disabled="store.acting"
                            @click="act(() => store.requestAccess(entry.publicId, reason))"
                        >
                            {{ t(`legacyPage.access.request.${reason}`) }}
                        </button>
                    </template>
                    <template v-else-if="entry.latestRequest?.status === 'pending'">
                        <button
                            type="button"
                            class="su-btn su-btn--sm"
                            data-test="legacy-entrusted-cancel"
                            :disabled="store.acting"
                            @click="act(() => store.cancelAccess(entry.publicId))"
                        >
                            {{ t('legacyPage.access.cancel') }}
                        </button>
                        <button
                            v-if="isDemoSession() && entry.latestRequest.opensAt"
                            type="button"
                            class="su-btn su-btn--sm"
                            data-test="legacy-entrusted-advance"
                            :disabled="store.acting"
                            @click="act(() => store.advanceAccess(entry.publicId))"
                        >
                            {{ t('legacyPage.access.advance') }}
                        </button>
                    </template>
                    <button
                        v-else-if="entry.latestRequest?.status === 'opened'"
                        type="button"
                        class="su-btn su-btn--sm su-btn--ink"
                        data-test="legacy-entrusted-read"
                        :disabled="store.acting"
                        @click="readingId = entry.publicId"
                    >
                        {{ t('legacyPage.access.read') }}
                    </button>
                    <template v-if="entry.status === 'invited'">
                        <button
                            type="button"
                            class="su-btn su-btn--sm su-btn--ink"
                            data-test="legacy-entrusted-accept"
                            :disabled="store.acting"
                            @click="act(() => store.accept(entry.publicId))"
                        >
                            <CheckIcon size="16" aria-hidden="true" />
                            {{ t('legacyPage.entrusted.accept') }}
                        </button>
                        <button
                            type="button"
                            class="su-btn su-btn--sm"
                            data-test="legacy-entrusted-decline"
                            :disabled="store.acting"
                            @click="act(() => store.decline(entry.publicId))"
                        >
                            <XIcon size="16" aria-hidden="true" />
                            {{ t('legacyPage.entrusted.decline') }}
                        </button>
                    </template>
                    <button
                        v-else
                        type="button"
                        class="su-btn su-btn--sm"
                        data-test="legacy-entrusted-leave"
                        :disabled="store.acting"
                        @click="toLeave = entry"
                    >
                        <LogoutIcon size="16" aria-hidden="true" />
                        {{ t('legacyPage.entrusted.leave.action') }}
                    </button>
                </div>
            </li>
        </ul>

        <p v-if="hasAccepted && store.ownFingerprint" class="legacy-entrusted__fingerprint" data-test="legacy-entrusted-fingerprint">
            <FingerprintIcon size="14" aria-hidden="true" />
            <span>{{ t('legacyPage.entrusted.fingerprint') }}</span>
            <code>{{ store.ownFingerprint }}</code>
        </p>
        <p class="legacy-entrusted__meta">{{ t('legacyPage.entrusted.acceptHint') }}</p>

        <AppConfirmationModal
            v-model="leaveOpen"
            :title="t('legacyPage.entrusted.leave.title')"
            :message="t('legacyPage.entrusted.leave.message', { name: toLeave?.ownerName ?? '' })"
            :confirm-label="t('legacyPage.entrusted.leave.confirm')"
            confirm-color="error"
            :loading="store.acting"
            @confirm="confirmLeave"
        />
    </section>
</template>

<style scoped>
.legacy-entrusted__list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.legacy-entrusted__item {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 12px;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: 12px;
}

.legacy-entrusted__main {
    min-width: 0;
    overflow-wrap: anywhere;
}

.legacy-entrusted__status {
    margin-left: 10px;
    padding: 1px 8px;
    border-radius: 999px;
    background: var(--surface-2, rgba(0, 0, 0, 0.05));
    font-size: 12px;
}

.legacy-entrusted__meta {
    margin: 4px 0 0;
    color: var(--gray);
    font-size: 13px;
}

.legacy-entrusted__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 6px;
}

.legacy-entrusted__fingerprint {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin: 12px 0 0;
    font-size: 13px;
}

.legacy-entrusted__fingerprint code {
    font-family: ui-monospace, monospace;
    letter-spacing: 0.04em;
}
</style>
