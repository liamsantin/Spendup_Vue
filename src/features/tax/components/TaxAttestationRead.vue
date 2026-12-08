<script setup lang="ts">
/**
 * « Lire une attestation » dans les étapes des déductions (lot 4, phase 5) : don, frais de garde, primes d'assurance
 * maladie ou intérêts d'une dette, lus sur l'appareil (PDF, scan ou photo). Le montant est proposé sur la ligne qui
 * correspond, à accepter dans la liste des montants lus. Rien n'est inscrit d'office.
 */
defineOptions({ name: 'TaxAttestationRead' });

import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import DocumentReadButton from '@/features/ocr/components/DocumentReadButton.vue';
import DocumentCapture from '@/features/ocr/components/DocumentCapture.vue';
import ReadValueHint from '@/features/ocr/components/ReadValueHint.vue';
import { useDocumentReading } from '@/features/ocr/useDocumentReading';
import { readAttestation, type AttestationReading } from '@/features/ocr/readers/tax-attestation';
import { attestationSuggestions } from '@/features/tax/attestation';
import { useTaxMoney } from '@/features/tax/composables/useTaxMoney';
import type { TaxLine, TaxPerson, TaxSuggestion } from '@/features/tax/types';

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
const attestation = useDocumentReading<File, AttestationReading>((file, signal) => readAttestation(file, { locale: locale.value, signal }));

function onPicked(event: Event) {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    target.value = '';
    if (file) void attestation.read(file);
}

const proposal = computed(() => {
    const found = attestation.result.value;
    if (!found) return null;
    return t('taxPage.attestation.found', { kind: t(`taxPage.attestation.kinds.${found.kind}`), amount: money(found.amount) });
});

const warnings = computed(() => {
    const found = attestation.result.value;
    if (!found) return [];
    const list: string[] = [];
    if (found.fromOcr) list.push(t('taxPage.salaryCertificate.fromOcr'));
    if (found.year !== null && props.year !== undefined && found.year !== props.year)
        list.push(t('taxPage.salaryCertificate.otherYear', { year: found.year }));
    return list;
});

function apply() {
    const found = attestation.result.value;
    if (!found) return;
    const origin = t('taxPage.attestation.origin', {
        kind: t(`taxPage.attestation.kinds.${found.kind}`),
        issuer: found.issuer ?? ''
    }).trim();
    const items = attestationSuggestions(found, props.person, props.lines, origin);
    attestation.clear();
    emit('read', items);
}
</script>

<template>
    <div class="tax-attestation-read" data-test="tax-attestation">
        <div class="tax-attestation-read__row">
            <DocumentReadButton
                :reading="attestation.reading.value"
                :disabled="disabled"
                :label="t('taxPage.attestation.button')"
                @read="input?.click()"
            />
            <DocumentCapture :disabled="disabled || attestation.reading.value" @pick="(file) => void attestation.read(file)" />
            <span class="tax-attestation-read__hint">{{ t('taxPage.attestation.hint') }}</span>
            <input
                ref="input"
                type="file"
                accept="image/*,application/pdf"
                hidden
                :aria-label="t('taxPage.attestation.button')"
                @change="onPicked"
            />
        </div>
        <ReadValueHint
            :reading="attestation.reading.value"
            :found="proposal"
            :failed="attestation.failed.value"
            :reading-text="t('ocr.reading')"
            :nothing-text="t('taxPage.attestation.nothing')"
            @apply="apply"
            @dismiss="attestation.clear()"
        />
        <ul v-if="attestation.result.value && warnings.length" class="tax-attestation-read__warnings" role="note">
            <li v-for="warning in warnings" :key="warning">{{ warning }}</li>
        </ul>
    </div>
</template>

<style scoped>
.tax-attestation-read {
    margin-bottom: 16px;
}

.tax-attestation-read__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin-bottom: 8px;
}

.tax-attestation-read__hint {
    color: var(--gray);
    font-size: 13px;
}

.tax-attestation-read__warnings {
    margin: 0;
    padding-left: 18px;
    color: var(--warning, #b45309);
    font-size: 13px;
}
</style>
