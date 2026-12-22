import 'vuetify/lib/components/VDatePicker/VDatePickerControls.css';
import { defineComponent, Fragment, h, type PropType } from 'vue';
import AppButton from '@/components/shared/button/AppButton.vue';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { useLocale } from '@/components/shared/kit/theme';
import AppSpacer from '@/components/shared/spacer/AppSpacer.vue';

/**
 * Mois et année du calendrier (`v-date-picker-controls`), maison (sortie de Vuetify, phase 6) : reprise de
 * `VDatePickerControls` de Vuetify 3.12.8 (licence MIT), variante « docked », la seule utilisée.
 */
export type CalendarView = 'month' | 'months' | 'year';
export type CalendarControl = 'text' | 'mode' | 'prev-month' | 'next-month' | 'prev-year' | 'next-year';

export default defineComponent({
    name: 'KitCalendarControls',
    props: {
        /** Contrôles bloqués, ou tous (`true`). */
        disabled: { type: [Boolean, Array] as PropType<boolean | CalendarControl[]>, default: null },
        text: String,
        monthText: String,
        yearText: String,
        viewMode: { type: String as PropType<CalendarView>, default: 'month' }
    },
    emits: ['click:year', 'click:month', 'click:prev', 'click:next', 'click:prev-year', 'click:next-year'],
    setup(props, { emit, slots }) {
        const { t } = useLocale();
        const label = (key: string): string => t(`$vuetify.datePicker.ariaLabel.${key}`);
        const isDisabled = (control: CalendarControl): boolean =>
            Array.isArray(props.disabled) ? props.disabled.includes(control) : !!props.disabled;
        const openMonths = (): void => emit('click:month');
        const openYears = (): void => emit('click:year');
        const prevMonth = (): void => emit('click:prev');
        const nextMonth = (): void => emit('click:next');
        const prevYear = (): void => emit('click:prev-year');
        const nextYear = (): void => emit('click:next-year');

        const arrow = (control: CalendarControl, icon: string, ariaLabel: string, onClick: () => void) =>
            h(AppButton, { 'data-testid': control, disabled: isDisabled(control), icon, 'aria-label': label(ariaLabel), onClick });
        const picker = (unit: 'month' | 'year', control: CalendarControl, text: string | undefined, onClick: () => void) =>
            h(AppButton, {
                class: `v-date-picker-controls__only-${unit}-btn`,
                'data-testid': `${unit}-btn`,
                density: 'default',
                disabled: isDisabled(control),
                text,
                appendIcon: '$subgroup',
                rounded: true,
                'aria-label': label(unit === 'month' ? 'selectMonth' : 'selectYear'),
                onClick
            });

        return () =>
            h(
                KitDefaultsProvider,
                { defaults: { VBtn: { density: 'comfortable', variant: 'text' } } },
                {
                    default: () => [
                        h('div', { class: ['v-date-picker-controls', 'v-date-picker-controls--variant-docked'] }, [
                            slots.default?.({
                                viewMode: props.viewMode,
                                disabled: Array.isArray(props.disabled) ? props.disabled : [],
                                monthYearText: props.text ?? '',
                                monthText: props.monthText ?? '',
                                yearText: props.yearText ?? '',
                                openMonths,
                                openYears,
                                prevMonth,
                                nextMonth,
                                prevYear,
                                nextYear
                            }) ??
                                h(Fragment, null, [
                                    false,
                                    h(Fragment, null, [
                                        h('div', { class: 'v-date-picker-controls__month' }, [
                                            arrow('prev-month', '$prev', 'previousMonth', prevMonth),
                                            picker('month', 'text', props.monthText, openMonths),
                                            arrow('next-month', '$next', 'nextMonth', nextMonth)
                                        ]),
                                        h(AppSpacer),
                                        h('div', { class: 'v-date-picker-controls__year' }, [
                                            arrow('prev-year', '$prev', 'previousYear', prevYear),
                                            picker('year', 'mode', props.yearText, openYears),
                                            arrow('next-year', '$next', 'nextYear', nextYear)
                                        ])
                                    ])
                                ])
                        ])
                    ]
                }
            );
    }
});
