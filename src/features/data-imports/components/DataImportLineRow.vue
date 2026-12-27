<script setup lang="ts">
/** Une ligne de la revue : ce qu'elle va créer ou changer, et pourquoi elle bloque. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { CheckIcon, DotsIcon } from 'vue-tabler-icons';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';
import { fieldOf, typeName, valueText } from '@/features/data-imports/format';
import type { PlanLine } from '@/features/data-imports/plan';
import { useDataImportDraftStore } from '@/features/data-imports/stores/data-import-draft-store';
import { EXISTING_POLICIES, labelOf, type ExistingPolicy, type PlanIssue } from '@/features/data-imports/types';

const props = defineProps<{ line: PlanLine; showType?: boolean }>();
const emit = defineEmits<{ edit: []; exclude: [value: boolean]; policy: [value: ExistingPolicy] }>();

const { t, locale } = useI18n();
const draft = useDataImportDraftStore();

const TONES = { new: 'done', update: 'todo', present: 'muted', error: 'error', excluded: 'muted' } as const;

const title = computed(() => props.line.title || t('dataImport.review.untitled'));

const details = computed(() => {
    const { line } = props;
    return [
        ...(props.showType ? [typeName(line.type, locale.value)] : []),
        ...(line.source ? [t('dataImport.review.row', { row: line.source.row })] : []),
        ...(line.knownAs ? [t('dataImport.review.knownAs', { name: line.knownAs })] : []),
        ...(line.citedBy ? [t('dataImport.review.cited', { count: line.citedBy }, line.citedBy)] : [])
    ].join(' · ');
});

/** Cellule d'Excel (« 2026-12-06 », « -54 ») montrée comme ailleurs dans l'application ; un autre texte reste tel quel. */
function readable(key: 'date' | 'amount' | 'debit' | 'credit'): string {
    const text = props.line.texts[key] ?? '';
    const field = fieldOf('transaction', key);
    const plain = key === 'date' ? /^\d{4}-\d{2}-\d{2}$/ : /^-?\d+(\.\d{1,2})?$/;
    return field && plain.test(text) ? valueText(field, text, locale.value) : text;
}

/** Montant et date d'une transaction, pour la reconnaître. */
const transaction = computed(() => {
    if (props.line.type !== 'transaction') return '';
    const debit = readable('debit');
    const amount = readable('amount') || (debit ? `− ${debit}` : readable('credit'));
    return [readable('date'), amount, props.line.texts.accountPublicId].filter(Boolean).join(' · ');
});

const changes = computed(() =>
    props.line.changes.flatMap((change) => {
        const field = fieldOf(props.line.type, change.field);
        if (!field) return [];
        return [
            {
                key: change.field,
                label: labelOf(field.labels, locale.value),
                before: valueText(field, change.before, locale.value) || t('common.emptyValue'),
                after: valueText(field, change.after, locale.value)
            }
        ];
    })
);

function issueText({ level, field, message }: PlanIssue): string {
    const known = field ? fieldOf(props.line.type, field) : undefined;
    const text = t(message.key, message.params ?? {});
    // Les textes des formulaires nomment déjà leur champ.
    if (!known || !message.key.startsWith('dataImport.')) return text;
    const outcome = level === 'warning' && known.link ? ` ${t('dataImport.issues.leftEmpty')}` : '';
    return `${labelOf(known.labels, locale.value)} : ${text}${outcome}`;
}

const policy = computed(() => draft.policies[props.line.id] ?? draft.policy);
</script>

<template>
    <li class="data-import-line" :class="{ 'is-excluded': line.status === 'excluded' }" :data-line-id="line.id">
        <div class="data-import-line__main">
            <p class="data-import-line__title">{{ title }}</p>
            <p v-if="details" class="data-import-line__sub">{{ details }}</p>
            <p v-if="transaction" class="data-import-line__sub">{{ transaction }}</p>
            <p v-for="change in changes" :key="change.key" class="data-import-line__change">
                {{ change.label }} : <del>{{ change.before }}</del> → <ins>{{ change.after }}</ins>
            </p>
            <p v-for="(issue, index) in line.issues" :key="index" class="data-import-line__issue" :class="`is-${issue.level}`">
                {{ issueText(issue) }}
            </p>
        </div>
        <span class="su-chip data-import-line__status" :class="`is-${TONES[line.status]}`">{{
            t(`dataImport.statuses.${line.status}`)
        }}</span>
        <AppMenu location="bottom end" :offset="4">
            <template #activator="{ props: menuProps }">
                <button v-bind="menuProps" type="button" class="su-orb" :aria-label="t('dataImport.review.actionsFor', { name: title })">
                    <DotsIcon :size="18" stroke-width="1.6" aria-hidden="true" />
                </button>
            </template>
            <AppSheet class="su-menu">
                <button v-if="line.source" type="button" class="su-menu-item" @click="emit('edit')">
                    <span class="su-menu-item__title">{{ t('dataImport.review.edit') }}</span>
                </button>
                <template v-if="line.existing">
                    <button
                        v-for="value in EXISTING_POLICIES"
                        :key="value"
                        type="button"
                        class="su-menu-item"
                        @click="emit('policy', value)"
                    >
                        <span class="su-menu-item__title">{{ t(`dataImport.policies.${value}`) }}</span>
                        <CheckIcon v-if="policy === value" :size="16" stroke-width="2" aria-hidden="true" />
                    </button>
                </template>
                <button type="button" class="su-menu-item" @click="emit('exclude', line.status !== 'excluded')">
                    <span class="su-menu-item__title">
                        {{ t(line.status === 'excluded' ? 'dataImport.review.include' : 'dataImport.review.exclude') }}
                    </span>
                </button>
            </AppSheet>
        </AppMenu>
    </li>
</template>

<style scoped>
.data-import-line {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 4px 14px;
    padding: 10px 0;
    border-bottom: 1px solid var(--line);
    font-size: 14px;
}

.data-import-line p {
    margin: 0;
    overflow-wrap: anywhere;
}

.data-import-line__title {
    font-weight: 700;
}

.is-excluded .data-import-line__title {
    color: var(--gray);
    text-decoration: line-through;
}

.data-import-line__sub {
    color: var(--gray);
    font-size: 13px;
}

.data-import-line__change {
    font-size: 13px;
}

.data-import-line__change del {
    color: var(--gray);
}

.data-import-line__change ins {
    font-weight: 700;
    text-decoration: none;
}

.data-import-line__issue {
    font-size: 13px;
}

.data-import-line__issue.is-error {
    color: var(--danger);
}

.data-import-line__issue.is-warning {
    color: var(--violet-ink);
}

.data-import-line__status.is-done {
    --chip-color: var(--blue);
}

.data-import-line__status.is-todo {
    --chip-color: var(--violet);
}

.data-import-line__status.is-error {
    --chip-color: var(--danger);
}

.data-import-line__status.is-muted {
    --chip-color: var(--gray);
}
</style>
