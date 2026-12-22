<script setup lang="ts">
/**
 * Sélecteur de date Spend.Up — champ + `v-date-picker` (réf. Modernize Calendar).
 * `modelValue` : jour calendaire `YYYY-MM-DD` ou `null`.
 */
defineOptions({ name: 'AppDatePicker' });

import AppCalendar from '@/components/shared/date-picker/AppCalendar.vue';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import { computed, isRef, ref, type ComponentPublicInstance } from 'vue';
import { CalendarIcon } from 'vue-tabler-icons';
import { useLocale } from '@/components/shared/kit/theme';
import { i18n } from '@/plugins/i18n';
import { isoToVuetifyFirstDayOfWeek, resolveFormatLocale, userFirstDayOfWeek } from '@/features/user-settings/display-preferences';
import AppButton from '@/components/shared/button/AppButton.vue';
import AppSpacer from '@/components/shared/spacer/AppSpacer.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = withDefaults(
    defineProps<{
        modelValue?: string | null;
        label?: string;
        placeholder?: string;
        color?: string;
        variant?: 'outlined' | 'plain' | 'underlined' | 'filled' | 'solo' | 'solo-inverted' | 'solo-filled';
        hideDetails?: boolean | 'auto';
        disabled?: boolean;
        readonly?: boolean;
        clearable?: boolean;
        id?: string;
        /** Date min (`YYYY-MM-DD`). */
        min?: string;
        /** Date max (`YYYY-MM-DD`). */
        max?: string;
        showAdjacentMonths?: boolean;
    }>(),
    {
        modelValue: null,
        label: undefined,
        placeholder: 'Sélectionner une date',
        color: 'primary',
        variant: 'outlined',
        hideDetails: true,
        disabled: false,
        readonly: false,
        clearable: true,
        id: undefined,
        min: undefined,
        max: undefined,
        showAdjacentMonths: false
    }
);

const emit = defineEmits<{
    'update:modelValue': [value: string | null];
}>();

const menuOpen = ref(false);

/** Libellés du calendrier, dans la langue de Vuetify. */
const { t: vuetifyT } = useLocale();

/**
 * Nom des boutons mois et année : le libellé de Vuetify suivi du texte affiché (« déc. », « 2026 »),
 * pour qu'on puisse les désigner par ce qu'on voit (WCAG 2.5.3, « Étiquette dans le nom »).
 */
function controlLabel(key: 'selectMonth' | 'selectYear', visibleText: string): string {
    return `${vuetifyT(`$vuetify.datePicker.ariaLabel.${key}`)}, ${visibleText}`;
}

/** Locale de format des réglages (`fr-CH`…), alignée sur la langue affichée. */
const displayFormatter = computed(() => new Intl.DateTimeFormat(resolveFormatLocale(i18n.global.locale.value), { dateStyle: 'medium' }));

/** Premier jour de semaine des réglages (ISO 1–7), converti pour Vuetify (0 = dimanche). */
const firstDayOfWeek = computed(() => isoToVuetifyFirstDayOfWeek(userFirstDayOfWeek()));

function parseYmd(value: string | null | undefined): Date | null {
    if (!value) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return Number.isNaN(date.getTime()) ? null : date;
}

function formatLocalYmd(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function toYmd(value: unknown): string | null {
    if (value == null || value === '') return null;
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return null;
        return formatLocalYmd(value);
    }
    if (typeof value === 'string') {
        if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
        const parsed = new Date(value);
        if (Number.isNaN(parsed.getTime())) return null;
        return formatLocalYmd(parsed);
    }
    return null;
}

const displayValue = computed(() => {
    const date = parseYmd(props.modelValue);
    return date ? displayFormatter.value.format(date) : '';
});

const pickerValue = computed(() => parseYmd(props.modelValue));

function onPick(value: unknown) {
    emit('update:modelValue', toYmd(value));
    menuOpen.value = false;
}

/**
 * Rôle combobox posé sur l'input seul : la prop `role` de Vuetify le recopierait aussi sur le conteneur
 * du champ, qui n'a ni `aria-expanded` ni `aria-controls`. Vuetify ne repose pas l'attribut ensuite.
 */
function applyComboboxRole(field: unknown): void {
    const root = (field as ComponentPublicInstance | null)?.$el as HTMLElement | undefined;
    root?.querySelector?.('input')?.setAttribute('role', 'combobox');
}

/**
 * Ref de l'activateur : celle de Vuetify (positionnement du menu) est conservée, et le champ reçoit son
 * rôle dès qu'il existe. Mémorisée pour que Vue ne la rappelle pas à chaque rendu.
 */
let forwardedRef: unknown;
let composedRef: ((field: unknown) => void) | undefined;
function activatorFieldRef(vuetifyRef: unknown): (field: unknown) => void {
    if (!composedRef || forwardedRef !== vuetifyRef) {
        forwardedRef = vuetifyRef;
        composedRef = (field: unknown) => {
            if (isRef(vuetifyRef)) vuetifyRef.value = field;
            else if (typeof vuetifyRef === 'function') vuetifyRef(field);
            applyComboboxRole(field);
        };
    }
    return composedRef;
}

/**
 * Props d'activation du menu pour le champ (WCAG 4.1.2) : le champ est une combobox qui ouvre un calendrier
 * (`aria-haspopup="dialog"`, `aria-expanded`). `aria-controls` ne désigne le calendrier que lorsqu'il est
 * dans la page (ouvert) ; `aria-owns` est retiré, il rattacherait le calendrier au champ texte.
 */
function fieldActivatorProps(activatorProps: Record<string, unknown>): Record<string, unknown> {
    const rest: Record<string, unknown> = { ...activatorProps, ref: activatorFieldRef(activatorProps.ref) };
    delete rest['aria-owns'];
    if (!menuOpen.value) delete rest['aria-controls'];
    return rest;
}

function clear() {
    emit('update:modelValue', null);
}
</script>

<template>
    <AppMenu v-model="menuOpen" :close-on-content-click="false" location="bottom start" min-width="0" :disabled="disabled || readonly">
        <template #activator="{ props: activatorProps }">
            <AppTextField
                :id="id"
                :model-value="displayValue"
                :label="label"
                :placeholder="placeholder"
                :color="color"
                :variant="variant"
                :hide-details="hideDetails"
                :disabled="disabled"
                :readonly="true"
                :clearable="clearable && !!modelValue && !disabled && !readonly"
                v-bind="fieldActivatorProps(activatorProps)"
                aria-haspopup="dialog"
                @click:clear.stop.prevent="clear"
            >
                <template #append-inner>
                    <CalendarIcon size="18" stroke-width="1.5" class="text-medium-emphasis" />
                </template>
            </AppTextField>
        </template>

        <div role="dialog" :aria-label="label || placeholder">
            <AppCalendar
                :model-value="pickerValue"
                :color="color"
                :min="min"
                :max="max"
                :show-adjacent-months="showAdjacentMonths"
                :first-day-of-week="firstDayOfWeek"
                @update:model-value="onPick"
            >
                <!-- contrôles de Vuetify (variante « docked ») repris pour nommer les boutons mois et année -->
                <template
                    #controls="{ disabled: off, monthText, yearText, prevMonth, nextMonth, prevYear, nextYear, openMonths, openYears }"
                >
                    <div class="v-date-picker-controls__month">
                        <AppButton
                            icon="$prev"
                            :disabled="off.includes('prev-month')"
                            :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.previousMonth')"
                            @click="prevMonth"
                        />
                        <AppButton
                            class="v-date-picker-controls__only-month-btn"
                            density="default"
                            rounded
                            append-icon="$subgroup"
                            :text="monthText"
                            :disabled="off.includes('text')"
                            :aria-label="controlLabel('selectMonth', monthText)"
                            @click="openMonths"
                        />
                        <AppButton
                            icon="$next"
                            :disabled="off.includes('next-month')"
                            :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.nextMonth')"
                            @click="nextMonth"
                        />
                    </div>
                    <AppSpacer />
                    <div class="v-date-picker-controls__year">
                        <AppButton
                            icon="$prev"
                            :disabled="off.includes('prev-year')"
                            :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.previousYear')"
                            @click="prevYear"
                        />
                        <AppButton
                            class="v-date-picker-controls__only-year-btn"
                            density="default"
                            rounded
                            append-icon="$subgroup"
                            :text="yearText"
                            :disabled="off.includes('mode')"
                            :aria-label="controlLabel('selectYear', yearText)"
                            @click="openYears"
                        />
                        <AppButton
                            icon="$next"
                            :disabled="off.includes('next-year')"
                            :aria-label="vuetifyT('$vuetify.datePicker.ariaLabel.nextYear')"
                            @click="nextYear"
                        />
                    </div>
                </template>
            </AppCalendar>
        </div>
    </AppMenu>
</template>
