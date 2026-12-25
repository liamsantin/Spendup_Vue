<script setup lang="ts">
/**
 * Partage des frais d'un événement à budget (phase 5) : rôle et part (égale, pourcentage, montant fixe) de chaque invité, payé / part / reste par personne,
 * remboursements proposés et création des dettes partagées dues à l'organisateur. Le bilan PDF se télécharge ici.
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { calendarApi } from '@/features/calendar/api';
import { formatOccurrenceAmount } from '@/features/calendar/occurrences';
import {
    CALENDAR_SPLIT_ROLES,
    type CalendarBudgetSplit,
    type CalendarSplitPerson,
    type CalendarSplitRole,
    type CalendarSplitShareMode
} from '@/features/calendar/types';
import { getErrorMessage } from '@/utils/errors/app-error';
import { userCurrency } from '@/features/user-settings/display-preferences';

const props = defineProps<{ eventPublicId: string; title: string }>();

const { t } = useI18n();

const split = ref<CalendarBudgetSplit | null>(null);
const loading = ref(true);
const acting = ref(false);
const error = ref<string | null>(null);
const dueDate = ref('');

const roleItems = computed(() => CALENDAR_SPLIT_ROLES.map((value) => ({ title: t(`calendarPage.split.roles.${value}`), value })));
const SHARE_MODES: CalendarSplitShareMode[] = ['equal', 'percent', 'fixed'];
const creatable = computed(() => split.value?.transfers.filter((x) => x.canCreate) ?? []);
const names = computed(() => new Map((split.value?.people ?? []).map((p) => [p.userPublicId, p.displayName])));

function money(amount: number): string {
    return formatOccurrenceAmount(amount, split.value?.currency ?? userCurrency(), false);
}

/** Le rôle se change pour un invité encore participant ; l'organisateur et les anciens participants restent figés. */
function editable(person: CalendarSplitPerson): boolean {
    return person.role != null && person.role !== 'organisateur';
}

function roleLabel(role: string | null): string {
    if (role == null) return t('calendarPage.split.formerGuest');
    return t(`calendarPage.split.roles.${role}`);
}

async function load() {
    loading.value = true;
    error.value = null;
    try {
        split.value = await calendarApi.budgetSplit(props.eventPublicId);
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

/** Mode choisi mais pas encore enregistré (pourcentage ou montant en attente de sa valeur). */
const pendingMode = ref<Record<string, CalendarSplitShareMode>>({});

/** Un invité prend une part réglable s'il est encore participant et que son rôle partage les frais. */
function shareEditable(person: CalendarSplitPerson): boolean {
    return editable(person) && person.sharesCost && person.role !== 'observateur';
}

function shareMode(person: CalendarSplitPerson): CalendarSplitShareMode {
    const pending = pendingMode.value[person.userPublicId];
    if (pending) return pending;
    if (person.sharePercent != null) return 'percent';
    if (person.shareFixedAmount != null) return 'fixed';
    return 'equal';
}

function shareValue(person: CalendarSplitPerson): number | '' {
    const mode = shareMode(person);
    if (mode === 'percent') return person.sharePercent ?? '';
    if (mode === 'fixed') return person.shareFixedAmount ?? '';
    return '';
}

function saveShare(person: CalendarSplitPerson, share: { percent?: number; fixedAmount?: number }) {
    void run(async () => {
        split.value = await calendarApi.setSplitShare(props.eventPublicId, person.userPublicId, share);
        delete pendingMode.value[person.userPublicId];
    });
}

function setShareMode(person: CalendarSplitPerson, mode: CalendarSplitShareMode) {
    if (mode === shareMode(person)) return;
    if (mode === 'equal') {
        saveShare(person, {});
        return;
    }
    pendingMode.value = { ...pendingMode.value, [person.userPublicId]: mode };
}

function setShareValue(person: CalendarSplitPerson, raw: string) {
    const value = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(value) || value <= 0) return;
    saveShare(person, shareMode(person) === 'percent' ? { percent: value } : { fixedAmount: value });
}

function setRole(person: CalendarSplitPerson, role: CalendarSplitRole) {
    if (role === person.role) return;
    void run(async () => {
        await calendarApi.setParticipantRole(props.eventPublicId, person.userPublicId, role);
        split.value = await calendarApi.budgetSplit(props.eventPublicId);
    });
}

function createDebts() {
    void run(async () => {
        split.value = await calendarApi.createSplitDebts(props.eventPublicId, dueDate.value || undefined);
        dueDate.value = '';
    });
}

function downloadReport() {
    void run(async () => {
        const blob = await calendarApi.budgetReportPdf(props.eventPublicId);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `bilan-${
            props.title
                .trim()
                .replace(/[^\p{L}\p{N}]+/gu, '-')
                .replace(/^-|-$/g, '') || 'evenement'
        }.pdf`;
        link.click();
        // Révocation différée : certains moteurs (Safari / WKWebView) lisent le blob après `click()`.
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });
}

onMounted(() => void load());
watch(
    () => props.eventPublicId,
    () => void load()
);
defineExpose({ reload: load });
</script>

<template>
    <div class="cal-split">
        <h4 class="cal-split__sub">{{ t('calendarPage.split.title') }}</h4>
        <AppAlert v-if="error" type="error" class="mb-2" closable @dismiss="error = null">{{ error }}</AppAlert>
        <AppLoading v-if="loading" />

        <template v-else-if="split">
            <p v-if="split.people.length < 2" class="cal-split__hint">{{ t('calendarPage.split.alone') }}</p>
            <template v-else>
                <ul class="cal-split__list">
                    <li v-for="person in split.people" :key="person.userPublicId">
                        <span class="cal-split__name">
                            {{ person.displayName }}
                            <span class="cal-split__meta">
                                {{ t('calendarPage.split.figures', { paid: money(person.paid), share: money(person.share) }) }}
                            </span>
                        </span>
                        <div v-if="editable(person)" class="cal-split__role">
                            <AppSelect
                                :model-value="person.role"
                                :items="roleItems"
                                item-title="title"
                                item-value="value"
                                :label="t('calendarPage.split.role')"
                                :disabled="acting"
                                hide-details
                                @update:model-value="setRole(person, $event as CalendarSplitRole)"
                            />
                        </div>
                        <span v-else class="cal-split__meta">{{ roleLabel(person.role) }}</span>
                        <div v-if="shareEditable(person)" class="cal-split__share">
                            <select
                                class="su-input cal-split__mode"
                                :aria-label="t('calendarPage.split.share')"
                                :value="shareMode(person)"
                                :disabled="acting"
                                @change="setShareMode(person, ($event.target as HTMLSelectElement).value as CalendarSplitShareMode)"
                            >
                                <option v-for="mode in SHARE_MODES" :key="mode" :value="mode">
                                    {{ t(`calendarPage.split.shareModes.${mode}`) }}
                                </option>
                            </select>
                            <input
                                v-if="shareMode(person) !== 'equal'"
                                type="number"
                                min="0.01"
                                :max="shareMode(person) === 'percent' ? 100 : undefined"
                                step="0.01"
                                class="su-input cal-split__value"
                                :aria-label="t('calendarPage.split.shareValue')"
                                :value="shareValue(person)"
                                :disabled="acting"
                                @change="setShareValue(person, ($event.target as HTMLInputElement).value)"
                            />
                            <span v-if="shareMode(person) === 'percent'" class="cal-split__meta">%</span>
                        </div>
                        <span class="cal-split__balance" :class="{ 'is-owed': person.outstanding > 0, 'is-owing': person.outstanding < 0 }">
                            {{
                                person.outstanding === 0
                                    ? t('calendarPage.split.settled')
                                    : formatOccurrenceAmount(person.outstanding, split.currency)
                            }}
                        </span>
                    </li>
                </ul>
                <p v-if="split.sharesExceedTotal" class="cal-split__hint cal-split__warn">{{ t('calendarPage.split.exceeded') }}</p>

                <template v-if="split.transfers.length">
                    <h4 class="cal-split__sub">{{ t('calendarPage.split.transfers') }}</h4>
                    <ul class="cal-split__transfers">
                        <li v-for="transfer in split.transfers" :key="`${transfer.fromUserPublicId}:${transfer.toUserPublicId}`">
                            {{
                                t('calendarPage.split.owes', {
                                    from: transfer.fromName,
                                    to: transfer.toName,
                                    amount: money(transfer.amount)
                                })
                            }}
                            <span v-if="!transfer.canCreate && transfer.blockedReason" class="cal-split__meta">
                                · {{ t(`calendarPage.split.blocked.${transfer.blockedReason}`) }}
                            </span>
                        </li>
                    </ul>
                    <div v-if="creatable.length" class="cal-split__create">
                        <div class="su-field">
                            <label class="su-field__label" for="cal-split-due">{{ t('calendarPage.split.dueDate') }}</label>
                            <input id="cal-split-due" v-model="dueDate" type="date" class="su-input" />
                        </div>
                        <button type="button" class="su-btn" :disabled="acting" @click="createDebts">
                            {{ t('calendarPage.split.createDebts', { count: creatable.length }, creatable.length) }}
                        </button>
                    </div>
                </template>
                <p v-else class="cal-split__hint">{{ t('calendarPage.split.balanced') }}</p>

                <template v-if="split.debts.length">
                    <h4 class="cal-split__sub">{{ t('calendarPage.split.debts') }}</h4>
                    <ul class="cal-split__transfers">
                        <li v-for="debt in split.debts" :key="debt.publicId">
                            {{
                                t('calendarPage.split.debtLine', {
                                    from: names.get(debt.debtorUserPublicId) ?? '—',
                                    amount: formatOccurrenceAmount(debt.amount, debt.currency, false),
                                    repaid: formatOccurrenceAmount(debt.repaidAmount, debt.currency, false)
                                })
                            }}
                        </li>
                    </ul>
                </template>
            </template>
        </template>

        <button type="button" class="su-link cal-split__report" :disabled="acting" @click="downloadReport">
            {{ t('calendarPage.split.report') }}
        </button>
    </div>
</template>

<style scoped>
.cal-split__sub {
    margin: 16px 0 8px;
    font-size: 14px;
    font-weight: 600;
}

.cal-split__hint {
    margin: 6px 0;
    font-size: 13px;
    opacity: 0.75;
}

.cal-split__list,
.cal-split__transfers {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
}

.cal-split__list li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 6px 0;
    border-bottom: 1px solid var(--line, rgba(0, 0, 0, 0.1));
}

.cal-split__transfers li {
    padding: 4px 0;
    font-size: 14px;
}

/* Le nom garde une largeur lisible : sur une fenêtre étroite, le rôle et le solde passent à la ligne. */
.cal-split__name {
    display: flex;
    flex: 1 1 12em;
    flex-direction: column;
    min-width: 12em;
}

.cal-split__meta {
    font-size: 13px;
    opacity: 0.75;
}

.cal-split__role {
    flex: 0 0 170px;
    max-width: 170px;
}

.cal-split__share {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 6px;
}

.cal-split__mode {
    width: 140px;
}

.cal-split__value {
    width: 90px;
}

.cal-split__warn {
    color: var(--danger, #9b2c2c);
    opacity: 1;
}

.cal-split__balance {
    flex: none;
    min-width: 90px;
    text-align: right;
    font-variant-numeric: tabular-nums;
}

.cal-split__balance.is-owed {
    color: var(--t-green-ink);
}

.cal-split__balance.is-owing {
    color: var(--danger, #9b2c2c);
}

.cal-split__create {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 8px;
    margin-top: 8px;
}

.cal-split__report {
    margin-top: 16px;
}
</style>
