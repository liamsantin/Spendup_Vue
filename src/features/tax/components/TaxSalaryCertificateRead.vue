<script setup lang="ts">
/**
 * « Lire le certificat de salaire » dans l'étape des revenus (lot 4, phase 5) : formulaire 11 lu par cases sur
 * l'appareil (PDF, scan ou photo), contrôle net = brut − cotisations, puis propositions à accepter dans la liste des
 * montants lus. Rien n'est inscrit d'office.
 */
defineOptions({ name: 'TaxSalaryCertificateRead' });

import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import DocumentReadButton from '@/features/ocr/components/DocumentReadButton.vue';
import DocumentCapture from '@/features/ocr/components/DocumentCapture.vue';
import ReadValueHint from '@/features/ocr/components/ReadValueHint.vue';
import { useDocumentReading } from '@/features/ocr/useDocumentReading';
import { readSalaryCertificate, type SalaryCertificateReading } from '@/features/ocr/readers/salary-certificate';
import { salaryCertificateSuggestions } from '@/features/tax/salary-certificate';
import { useTaxMoney } from '@/features/tax/composables/useTaxMoney';
import type { TaxLine, TaxPerson, TaxSuggestion } from '@/features/tax/types';
import GlossaryTip from '@/features/glossary/components/GlossaryTip.vue';

const props = defineProps<{
    person: TaxPerson;
    lines: TaxLine[];
    year?: number;
    disabled?: boolean;
}>();

const emit = defineEmits<{ read: [items: TaxSuggestion[]] }>();

const { t, locale } = useI18n();
const money = useTaxMoney();
const input = ref<HTMLInputElement | null>(null);
const certificate = useDocumentReading<File, SalaryCertificateReading>((file, signal) =>
    readSalaryCertificate(file, { locale: locale.value, signal })
);

function onPicked(event: Event) {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    target.value = '';
    if (file) void certificate.read(file);
}

const shown = ['8', '9', '10.1', '10.2', '11'] as const;

const proposal = computed(() => {
    const found = certificate.result.value;
    if (!found) return null;
    const values = shown
        .filter((box) => found.boxes[box] !== undefined && found.boxes[box] !== 0)
        .map((box) => t('taxPage.salaryCertificate.box', { box, amount: money(found.boxes[box]!) }))
        .join(' · ');
    return t('taxPage.salaryCertificate.found', { values });
});

const warnings = computed(() => {
    const found = certificate.result.value;
    if (!found) return [];
    const list: string[] = [];
    if (found.netCheck === 'mismatch') list.push(t('taxPage.salaryCertificate.netMismatch'));
    if (found.netCheck === 'missing') list.push(t('taxPage.salaryCertificate.netMissing'));
    if (found.fromOcr) list.push(t('taxPage.salaryCertificate.fromOcr'));
    if (found.year !== null && props.year !== undefined && found.year !== props.year)
        list.push(t('taxPage.salaryCertificate.otherYear', { year: found.year }));
    return list;
});

function apply() {
    const found = certificate.result.value;
    if (!found) return;
    const items = salaryCertificateSuggestions(found, props.person, props.lines, (box) =>
        t('taxPage.salaryCertificate.origin', { box, employer: found.employer ?? '' }).trim()
    );
    certificate.clear();
    emit('read', items);
}
</script>

<template>
    <div class="tax-salary-read" data-test="tax-salary-certificate">
        <div class="tax-salary-read__row">
            <DocumentReadButton
                :reading="certificate.reading.value"
                :disabled="disabled"
                :label="t('taxPage.salaryCertificate.button')"
                @read="input?.click()"
            />
            <DocumentCapture :disabled="disabled || certificate.reading.value" @pick="(file) => void certificate.read(file)" />
            <span class="tax-salary-read__hint">{{ t('taxPage.salaryCertificate.hint') }}<GlossaryTip term="salaryCertificate" /></span>
            <input
                ref="input"
                type="file"
                accept="image/*,application/pdf"
                hidden
                :aria-label="t('taxPage.salaryCertificate.button')"
                @change="onPicked"
            />
        </div>
        <ReadValueHint
            :reading="certificate.reading.value"
            :found="proposal"
            :failed="certificate.failed.value"
            :reading-text="t('ocr.reading')"
            :nothing-text="t('taxPage.salaryCertificate.nothing')"
            @apply="apply"
            @dismiss="certificate.clear()"
        />
        <ul v-if="certificate.result.value && warnings.length" class="tax-salary-read__warnings" role="note">
            <li v-for="warning in warnings" :key="warning">{{ warning }}</li>
        </ul>
    </div>
</template>

<style scoped>
.tax-salary-read {
    margin-bottom: 16px;
}

.tax-salary-read__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin-bottom: 8px;
}

.tax-salary-read__hint {
    color: var(--gray);
    font-size: 13px;
}

.tax-salary-read__warnings {
    margin: 0;
    padding-left: 18px;
    color: var(--t-amber-ink);
    font-size: 13px;
}
</style>
