<script lang="ts">
/**
 * Calendrier (`v-date-picker`), maison (sortie de Vuetify, phase 6) : reprise de `VDatePicker` et `VPicker` de Vuetify
 * 3.12.8 (licence MIT) pour le choix d'un jour : titre et date choisie, mois et année (slot `controls`), jours, choix du
 * mois et de l'année, bornes `min` et `max`. Usages : docs/components/vuetify-wrappers.md.
 *
 * `modelValue` : `Date`, jour `AAAA-MM-JJ` ou `null` ; `update:modelValue` rend une `Date` (minuit, heure locale).
 */
import 'vuetify/lib/components/VDatePicker/VDatePicker.css';
import KitCalendarControls, { type CalendarControl, type CalendarView } from './KitCalendarControls';
import 'vuetify/lib/components/VDatePicker/VDatePickerHeader.css';
import KitCalendarDays from './KitCalendarDays';
import KitCalendarMonths from './KitCalendarMonths';
import KitCalendarYears from './KitCalendarYears';
import 'vuetify/lib/labs/VPicker/VPicker.css';
import { computed, defineComponent, Fragment, h, mergeProps, shallowRef, toRef, watch, type PropType } from 'vue';
import { FadeTransition } from '@/components/shared/kit/cssTransition';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { filterProps, forwardedKeys, wrapInArray } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel } from '@/components/shared/kit/observers';
import {
    borderProps,
    componentProps,
    dimensionProps,
    elevationProps,
    roundedProps,
    tagProps,
    useBackgroundColor
} from '@/components/shared/kit/styling';
import { themeProps, useLocale, useRtl } from '@/components/shared/kit/theme';
import { MaybeTransition } from '@/components/shared/kit/transition';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';
import { formatCalendarDate } from '@/utils/helpers/calendar-formats';
import { addDays, endOfMonth, endOfYear, isSameDay, isValid, startOfMonth, startOfYear, toDate, useCalendarLocale } from './dateAdapter';

const sheetProps = { ...borderProps, ...dimensionProps, ...elevationProps, ...roundedProps, ...tagProps(), ...themeProps };
const SHEET_KEYS = forwardedKeys(sheetProps);

export default defineComponent({
    name: 'AppCalendar',
    props: {
        modelValue: null,
        title: { type: String, default: '$vuetify.datePicker.title' },
        header: { type: String, default: '$vuetify.datePicker.header' },
        color: String,
        headerColor: String,
        bgColor: String,
        hideHeader: Boolean,
        min: null,
        max: null,
        month: Number,
        year: Number,
        viewMode: { type: String as PropType<CalendarView>, default: 'month' },
        disabled: { type: Boolean, default: null },
        readonly: Boolean,
        showAdjacentMonths: Boolean,
        /** 0 (dimanche) à 6 ; lundi sans réglage. */
        firstDayOfWeek: { type: [Number, String], default: 1 },
        ...componentProps,
        ...sheetProps,
        ...asProp
    },
    emits: {
        'update:modelValue': (date: Date) => date instanceof Date,
        'update:month': (month: number) => Number.isInteger(month),
        'update:year': (year: number) => Number.isInteger(year),
        'update:viewMode': (view: CalendarView) => typeof view === 'string'
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VDatePicker');
        const calendarLocale = useCalendarLocale();
        const { t } = useLocale();
        const { rtlClasses } = useRtl();
        const model = useProxiedModel<Date[], unknown>(
            props,
            'modelValue',
            undefined,
            (v) => wrapInArray(v).map((value) => toDate(value)!),
            (v) => v[0]
        );
        const viewMode = useProxiedModel<CalendarView>(props, 'viewMode');

        // --- Bornes et mois affiché ------------------------------------------------------------------------------------
        const boundary = (value: unknown): Date | null => {
            const date = value ? toDate(value) : null;
            return isValid(date) ? date : null;
        };
        const minDate = computed(() => boundary(props.min));
        const maxDate = computed(() => boundary(props.max));
        const shownDate = computed(() => {
            const today = new Date();
            const selected = model.value[0];
            if (selected) return isValid(selected) ? selected : today;
            if (minDate.value && today < minDate.value) return minDate.value;
            return maxDate.value && today > maxDate.value ? maxDate.value : today;
        });
        const internalMonth = useProxiedModel<number | undefined>(props, 'month');
        const month = computed({
            get: () => Number(internalMonth.value ?? shownDate.value.getMonth()),
            set: (v) => (internalMonth.value = v)
        });
        const internalYear = useProxiedModel<number | undefined>(props, 'year');
        const year = computed({
            get: () => Number(internalYear.value ?? shownDate.value.getFullYear()),
            set: (v) => (internalYear.value = v)
        });
        const monthStart = computed(() => new Date(year.value, month.value, 1));
        const firstDayOfWeek = computed(() => Number(props.firstDayOfWeek) % 7);

        // --- En-tête ---------------------------------------------------------------------------------------------------
        const headerColor = toRef(() => props.headerColor ?? props.color);
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(headerColor);
        const isReversing = shallowRef(false);
        const header = computed(() => {
            const selected = model.value[0];
            return selected && isValid(selected)
                ? formatCalendarDate(selected, 'normalDateWithWeekday', calendarLocale.value)
                : t(props.header);
        });

        // --- Navigation -------------------------------------------------------------------------------------------------
        const disabledControls = computed<true | CalendarControl[]>(() => {
            if (props.disabled) return true;
            if (viewMode.value !== 'month') return ['prev-month', 'next-month', 'prev-year', 'next-year'];
            const controls: CalendarControl[] = [];
            const start = monthStart.value;
            if (minDate.value) {
                if (minDate.value > addDays(startOfMonth(start), -1)) controls.push('prev-month');
                if (minDate.value > addDays(startOfYear(start), -1)) controls.push('prev-year');
            }
            if (maxDate.value) {
                if (addDays(endOfMonth(start), 1) > maxDate.value) controls.push('next-month');
                if (addDays(endOfYear(start), 1) > maxDate.value) controls.push('next-year');
            }
            return controls;
        });
        const toggleView = (view: CalendarView): void => {
            viewMode.value = viewMode.value === view ? 'month' : view;
        };
        const leaveView = (view: CalendarView): void => {
            if (viewMode.value === view) viewMode.value = 'month';
        };
        function shiftMonth(step: 1 | -1): void {
            const target = month.value + step;
            if (target >= 0 && target <= 11) {
                month.value = target;
            } else {
                year.value += step;
                month.value = step > 0 ? 0 : 11;
                leaveView('year');
            }
            leaveView('months');
        }
        function shiftYear(step: 1 | -1): void {
            year.value += step;
            // Mois hors des bornes dans la nouvelle année : celui de la borne.
            const start = new Date(year.value, month.value, 1);
            if (step > 0 && maxDate.value && start > maxDate.value) month.value = maxDate.value.getMonth();
            if (step < 0 && minDate.value && minDate.value > endOfMonth(start)) month.value = minDate.value.getMonth();
            leaveView('year');
        }
        watch(model, (val, oldVal) => {
            const after = val[val.length - 1];
            if (!after) return;
            const before = oldVal[oldVal.length - 1] ?? new Date();
            if (isSameDay(before, after)) return;
            if (after.getMonth() !== month.value) {
                month.value = after.getMonth();
                leaveView('months');
            }
            if (after.getFullYear() !== year.value) {
                year.value = after.getFullYear();
                leaveView('year');
            }
            isReversing.value = before < after;
        });
        provideSubDefaults();

        // --- Rendu ------------------------------------------------------------------------------------------------------
        const renderHeader = () =>
            h(
                'div',
                { key: 'header', class: ['v-picker__header-wrapper', backgroundColorClasses.value], style: [backgroundColorStyles.value] },
                [
                    h('div', { key: 'picker-title', class: 'v-picker-title' }, [
                        slots.title?.() ?? h('div', { class: 'v-date-picker__title' }, [t(props.title)])
                    ]),
                    h('div', { class: 'v-picker__header' }, [
                        h(
                            'div',
                            {
                                key: 'header',
                                class: [
                                    'v-date-picker-header',
                                    { 'v-date-picker-header--clickable': viewMode.value !== 'month' },
                                    backgroundColorClasses.value
                                ],
                                style: backgroundColorStyles.value,
                                onClick: () => {
                                    viewMode.value = 'month';
                                }
                            },
                            [
                                undefined,
                                h(
                                    MaybeTransition,
                                    { key: 'content', name: `date-picker-header${isReversing.value ? '-reverse' : ''}-transition` },
                                    {
                                        default: () => [
                                            h('div', { key: header.value, class: 'v-date-picker-header__content' }, [header.value])
                                        ]
                                    }
                                ),
                                false
                            ]
                        )
                    ])
                ]
            );
        const renderView = () => {
            const shared = { color: props.color, min: minDate.value, max: maxDate.value };
            if (viewMode.value === 'months') {
                return h(KitCalendarMonths, {
                    key: 'date-picker-months',
                    ...shared,
                    height: props.height,
                    month: month.value,
                    year: year.value,
                    onPick: (value: number) => {
                        month.value = value;
                        leaveView('months');
                    }
                });
            }
            if (viewMode.value === 'year') {
                return h(KitCalendarYears, {
                    key: 'date-picker-years',
                    ...shared,
                    height: props.height,
                    year: year.value,
                    onPick: (value: number) => {
                        year.value = value;
                        leaveView('year');
                    }
                });
            }
            return h(KitCalendarDays, {
                key: 'date-picker-month',
                ...shared,
                modelValue: model.value,
                month: month.value,
                year: year.value,
                disabled: props.disabled,
                readonly: props.readonly,
                showAdjacentMonths: props.showAdjacentMonths,
                firstDayOfWeek: firstDayOfWeek.value,
                onPick: (date: Date) => (model.value = [date])
            });
        };

        return () =>
            h(
                AppSheet,
                mergeProps(filterProps(props, SHEET_KEYS), {
                    color: props.bgColor,
                    class: ['v-picker', 'v-date-picker', `v-date-picker--${viewMode.value}`, rtlClasses.value, props.class],
                    style: [props.style]
                } as Record<string, unknown>),
                {
                    default: () => [
                        !props.hideHeader && renderHeader(),
                        h('div', { class: 'v-picker__body' }, [
                            h(Fragment, null, [
                                h(
                                    KitCalendarControls,
                                    {
                                        disabled: disabledControls.value,
                                        viewMode: viewMode.value,
                                        text: formatCalendarDate(monthStart.value, 'monthAndYear', calendarLocale.value),
                                        monthText: formatCalendarDate(monthStart.value, 'monthShort', calendarLocale.value),
                                        yearText: formatCalendarDate(monthStart.value, 'year', calendarLocale.value),
                                        'onClick:next': () => shiftMonth(1),
                                        'onClick:prev': () => shiftMonth(-1),
                                        'onClick:next-year': () => shiftYear(1),
                                        'onClick:prev-year': () => shiftYear(-1),
                                        'onClick:month': () => toggleView('months'),
                                        'onClick:year': () => toggleView('year')
                                    } as Record<string, unknown>,
                                    { default: slots.controls }
                                ),
                                h(FadeTransition, { hideOnLeave: true }, { default: () => [renderView()] })
                            ])
                        ]),
                        undefined
                    ]
                }
            );
    }
});
</script>
