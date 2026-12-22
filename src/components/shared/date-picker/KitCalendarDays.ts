import 'vuetify/lib/components/VDatePicker/VDatePickerMonth.css';
import { computed, defineComponent, h, shallowRef, watch, type PropType } from 'vue';
import AppButton from '@/components/shared/button/AppButton.vue';
import { useLocale } from '@/components/shared/kit/theme';
import { MaybeTransition } from '@/components/shared/kit/transition';
import { formatCalendarDate, weekdayNames } from '@/utils/helpers/calendar-formats';
import { endOfDay, isSameDay, isSameMonth, monthDays, toIsoDay, useCalendarLocale } from './dateAdapter';

/**
 * Jours d'un mois du calendrier (`v-date-picker-month`), maison (sortie de Vuetify, phase 6) : reprise de
 * `VDatePickerMonth` et `useCalendar` de Vuetify 3.12.8 (licence MIT) : 6 semaines, jour choisi, aujourd'hui, bornes,
 * glissement d'un mois à l'autre. Non repris, faute d'usage : choix multiple ou d'une période, numéros de semaine,
 * événements, jours autorisés au cas par cas.
 */
export default defineComponent({
    name: 'KitCalendarDays',
    props: {
        modelValue: { type: Array as PropType<Date[]>, required: true as const },
        /** Mois (0 à 11) et année affichés. */
        month: { type: Number, required: true as const },
        year: { type: Number, required: true as const },
        color: String,
        min: { type: Date as PropType<Date | null>, default: null },
        max: { type: Date as PropType<Date | null>, default: null },
        disabled: { type: Boolean, default: null },
        readonly: Boolean,
        showAdjacentMonths: Boolean,
        firstDayOfWeek: { type: Number, required: true as const }
    },
    emits: ['pick'],
    setup(props, { emit }) {
        const { t } = useLocale();
        const locale = useCalendarLocale();
        const isReverse = shallowRef(false);

        function isDisabled(date: Date): boolean {
            if (props.disabled) return true;
            if (props.min && endOfDay(date) < props.min) return true;
            return !!props.max && date > props.max;
        }
        const days = computed(() => {
            const month = new Date(props.year, props.month, 1);
            const today = new Date();
            return monthDays(month, props.firstDayOfWeek).map((date, index) => ({
                date,
                isAdjacent: !isSameMonth(date, month),
                isDisabled: isDisabled(date),
                isSelected: props.modelValue.some((value) => isSameDay(date, value)),
                isToday: isSameDay(date, today),
                isWeekEnd: index % 7 === 6,
                isWeekStart: index % 7 === 0,
                isoDate: toIsoDay(date)
            }));
        });
        watch(days, (val, oldVal) => {
            isReverse.value = val[0]!.date < oldVal[0]!.date;
        });

        return () =>
            h('div', { class: 'v-date-picker-month', style: { '--v-date-picker-days-in-week': 7 } }, [
                false,
                h(
                    MaybeTransition,
                    { name: isReverse.value ? 'picker-reverse-transition' : 'picker-transition' },
                    {
                        default: () => [
                            h('div', { key: days.value[0]!.date.toString(), class: 'v-date-picker-month__days' }, [
                                weekdayNames(locale.value, props.firstDayOfWeek).map((weekday) =>
                                    h('div', { class: ['v-date-picker-month__day', 'v-date-picker-month__weekday'] }, [weekday])
                                ),
                                days.value.map((day) =>
                                    h(
                                        'div',
                                        {
                                            class: [
                                                'v-date-picker-month__day',
                                                {
                                                    'v-date-picker-month__day--adjacent': day.isAdjacent,
                                                    'v-date-picker-month__day--hide-adjacent': day.isAdjacent && !props.showAdjacentMonths,
                                                    'v-date-picker-month__day--selected': day.isSelected,
                                                    'v-date-picker-month__day--week-end': day.isWeekEnd,
                                                    'v-date-picker-month__day--week-start': day.isWeekStart
                                                }
                                            ],
                                            'data-v-date': !day.isDisabled ? day.isoDate : undefined
                                        },
                                        [
                                            (props.showAdjacentMonths || !day.isAdjacent) &&
                                                h(
                                                    AppButton,
                                                    {
                                                        class: 'v-date-picker-month__day-btn',
                                                        color: day.isSelected || day.isToday ? props.color : undefined,
                                                        disabled: day.isDisabled,
                                                        readonly: props.readonly,
                                                        icon: true,
                                                        ripple: false,
                                                        variant: day.isSelected ? 'flat' : day.isToday ? 'outlined' : 'text',
                                                        'aria-label': t(
                                                            `$vuetify.datePicker.ariaLabel.${day.isToday ? 'currentDate' : 'selectDate'}`,
                                                            formatCalendarDate(day.date, 'fullDateWithWeekday', locale.value)
                                                        ),
                                                        'aria-current': day.isToday ? 'date' : undefined,
                                                        onClick: () => emit('pick', day.date)
                                                    },
                                                    { default: () => [formatCalendarDate(day.date, 'dayOfMonth', locale.value), null] }
                                                )
                                        ]
                                    )
                                )
                            ])
                        ]
                    }
                )
            ]);
    }
});
