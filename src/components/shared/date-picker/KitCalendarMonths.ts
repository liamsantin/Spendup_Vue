import 'vuetify/lib/components/VDatePicker/VDatePickerMonths.css';
import { computed, defineComponent, h, type PropType } from 'vue';
import AppButton from '@/components/shared/button/AppButton.vue';
import { convertToUnit } from '@/components/shared/kit/styling';
import { formatCalendarDate } from '@/utils/helpers/calendar-formats';
import { startOfMonth, useCalendarLocale } from './dateAdapter';

/**
 * Choix du mois dans le calendrier (`v-date-picker-months`), maison (sortie de Vuetify, phase 6) : reprise de
 * `VDatePickerMonths` de Vuetify 3.12.8 (licence MIT).
 */
export default defineComponent({
    name: 'KitCalendarMonths',
    props: {
        /** Mois affiché (0 à 11). */
        month: { type: Number, required: true as const },
        year: { type: Number, required: true as const },
        color: String,
        height: [String, Number],
        min: { type: Date as PropType<Date | null>, default: null },
        max: { type: Date as PropType<Date | null>, default: null }
    },
    emits: ['pick'],
    setup(props, { emit }) {
        const locale = useCalendarLocale();
        const months = computed(() =>
            Array.from({ length: 12 }, (_, value) => {
                const date = new Date(props.year, value, 1);
                return {
                    value,
                    text: formatCalendarDate(date, 'monthShort', locale.value),
                    label: formatCalendarDate(date, 'month', locale.value),
                    isDisabled: (!!props.min && startOfMonth(props.min) > date) || (!!props.max && date > startOfMonth(props.max))
                };
            })
        );
        return () =>
            h('div', { class: 'v-date-picker-months', style: { height: convertToUnit(props.height) } }, [
                h('div', { class: 'v-date-picker-months__content' }, [
                    months.value.map(({ value, text, label, isDisabled }) => {
                        const isActive = props.month === value;
                        return h(AppButton, {
                            key: value,
                            active: isActive,
                            'aria-label': label,
                            color: isActive ? props.color : undefined,
                            disabled: isDisabled,
                            rounded: true,
                            text,
                            variant: isActive ? 'flat' : 'text',
                            onClick: () => emit('pick', value)
                        });
                    })
                ])
            ]);
    }
});
