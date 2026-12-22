/**
 * Calendrier maison : jours, formats dans chaque langue, bornes et navigation (mois, années, valeur changée de
 * l'extérieur).
 */
import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import { setDisplayPreferences } from '@/features/user-settings/display-preferences';
import { expectHtml, expectJourney, JOURNEY_TIMEOUT, MENU_DELAY, outline, type Case, type Journey } from './componentsHarness';

beforeEach(() => {
    // Aujourd'hui figé : mardi 22 décembre 2026.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 15, 30) });
});
afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
});

const jour = (year: number, month: number, day: number) => new Date(year, month - 1, day);

/**
 * Calendriers de la page, en texte : date choisie, mois et année affichés, jours de la semaine, puis les semaines ou la
 * liste de choix. `[21]` choisi, `(22)` aujourd'hui, `-5` hors bornes, `~30` jour d'un mois voisin, `·` case vide.
 */
function calendars(): string {
    const label = (button: HTMLButtonElement | null, selected: boolean, adjacent = false) => {
        if (!button) return '·';
        const text = `${adjacent ? '~' : ''}${button.disabled ? '-' : ''}${button.textContent?.trim()}`;
        if (selected) return `[${text}]`;
        return button.hasAttribute('aria-current') ? `(${text})` : text;
    };
    const describeOne = (calendar: Element) => {
        const all = <E extends Element = Element>(selector: string) => [...calendar.querySelectorAll<E>(selector)];
        const texts = (selector: string) => all(selector).map((el) => el.textContent?.trim());
        const days = all('.v-date-picker-month__day:not(.v-date-picker-month__weekday)').map((day) =>
            label(day.querySelector('button'), day.matches('[class*="--selected"]'), day.matches('[class*="--adjacent"]'))
        );
        const weeks = Array.from({ length: days.length / 7 }, (_, week) => days.slice(week * 7, week * 7 + 7).join(' '));
        const choices = all<HTMLButtonElement>('.v-date-picker-months button, .v-date-picker-years button').map((button) =>
            label(button, button.matches('.v-btn--active, .v-btn--variant-flat'))
        );
        return [
            [...texts('.v-date-picker-header__content'), ...texts('.v-date-picker-controls button')].filter(Boolean).join(' | '),
            texts('.v-date-picker-month__weekday').join(' '),
            ...weeks,
            choices.join(' ')
        ]
            .filter(Boolean)
            .join('\n');
    };
    return [...document.querySelectorAll('.v-date-picker')].map(describeOne).join('\n\n');
}

/** Toute la page, sans les cases des jours. */
function withoutDays(): string {
    document.querySelectorAll('.v-date-picker-month__days').forEach((days) => days.replaceChildren());
    return outline();
}

const GRIDS: Case[] = [
    ['jours des mois voisins', `<AppCalendar :model-value="jour" show-adjacent-months color="secondary" />`, { jour: jour(2026, 2, 28) }],
    [
        'premier jour de la semaine',
        `<div>
            <AppCalendar v-for="n in 7" :key="n" :model-value="jour" :first-day-of-week="n - 1" />
            <AppCalendar :model-value="jour" first-day-of-week="6" show-adjacent-months /><AppCalendar :model-value="jour" />
         </div>`,
        { jour: jour(2026, 3, 1) }
    ],
    [
        'bornes',
        `<div>
            <AppCalendar :model-value="jour" min="2026-12-05" max="2026-12-24" />
            <AppCalendar min="2027-02-10" /><AppCalendar max="2026-10-03" />
            <AppCalendar :model-value="jour" min="2026-11-30" max="2027-01-01" show-adjacent-months />
            <AppCalendar :model-value="jour" min="2025-12-31" max="2028-01-01" /><AppCalendar min="n'importe quoi" />
         </div>`,
        { jour: jour(2026, 12, 21) }
    ],
    [
        'vues, mois et année imposés',
        `<div>
            <AppCalendar view-mode="months" :model-value="jour" color="primary" min="2026-03-15" max="2026-10-03" />
            <AppCalendar view-mode="year" :model-value="jour" color="primary" min="2020-03-15" max="2030-10-03" />
            <AppCalendar view-mode="year" height="300" /><AppCalendar :month="0" :year="2024" /><AppCalendar view-mode="months" :year="2023" height="200" />
         </div>`,
        { jour: jour(2026, 6, 15) }
    ],
    [
        'langues',
        `<div>
            <AppLocaleProvider v-for="langue in ['fr', 'en', 'de-CH', 'it-CH']" :key="langue" :locale="langue">
                <AppCalendar :model-value="jour" show-adjacent-months first-day-of-week="1" /><AppCalendar view-mode="months" />
            </AppLocaleProvider>
         </div>`,
        { jour: jour(2026, 8, 1) }
    ],
    // Mois de 28 à 31 jours, commencés chaque jour de la semaine, et passage à l'heure d'été.
    [
        'tous les mois de 2024 à 2027',
        `<div><AppCalendar v-for="n in 48" :key="n" :month="(n - 1) % 12" :year="2024 + Math.floor((n - 1) / 12)" show-adjacent-months /></div>`
    ]
];

const byTestId = (id: string) => `[data-testid="${id}"]`;
const dayButton = (iso: string) => `[data-v-date="${iso}"] button`;

const JOURNEYS: Journey[] = [
    [
        'navigation : mois, années, vues, choix',
        `<AppCalendar v-model="jour" color="primary" show-adjacent-months @update:model-value="(v) => noter(v)" @update:month="(v) => noter('mois ' + v)"
            @update:year="(v) => noter('année ' + v)" @update:view-mode="(v) => noter(v)" />`,
        { jour: jour(2026, 12, 21), journal: [] },
        [
            (find) => find(byTestId('next-month')).click(),
            (find) => find(byTestId('prev-month')).click(),
            (find) => find(byTestId('prev-year')).click(),
            (find) => find(byTestId('next-year')).click(),
            (find) => find(byTestId('month-btn')).click(),
            (find) => find('.v-date-picker-months button:nth-of-type(3)').click(),
            (find) => find(byTestId('year-btn')).click(),
            (find) => find('.v-date-picker-years button:nth-of-type(99)').click(),
            (find) => find(byTestId('month-btn')).click(),
            (find) => find(byTestId('year-btn')).click(),
            (find) => find('.v-date-picker-header').click(),
            (find) => find('.v-date-picker-month__day--adjacent button').click(),
            (find) => find('.v-date-picker-month__day--week-start:not(.v-date-picker-month__day--adjacent) button').click()
        ],
        MENU_DELAY
    ],
    [
        'navigation dans des bornes',
        `<AppCalendar v-model="jour" min="2026-02-10" max="2027-03-20" @update:month="(v) => noter('mois ' + v)" @update:year="(v) => noter('année ' + v)" />`,
        { jour: jour(2026, 12, 21), journal: [] },
        [
            (find) => find(byTestId('next-year')).click(),
            (find) => find(byTestId('next-month')).click(),
            (find) => find(byTestId('prev-year')).click(),
            (find) => find(byTestId('prev-month')).click(),
            (find) => find(byTestId('prev-month')).click(),
            (find) => find(dayButton('2026-02-10')).click(),
            (find) => find(byTestId('month-btn')).click(),
            (find) => find('.v-date-picker-months button:nth-of-type(1)').click(),
            (find) => find('.v-date-picker-months button:nth-of-type(12)').click()
        ],
        MENU_DELAY
    ],
    [
        'valeur, langue et premier jour changés de l’extérieur',
        `<AppLocaleProvider :locale="langue">
            <AppCalendar :model-value="jour" :first-day-of-week="premier" />
            <button id="apres" @click="jour = '2027-05-09'" /><button id="avant" @click="jour = '2026-05-10'" /><button id="meme" @click="jour = '2026-05-10'" />
            <button id="vide" @click="jour = null" /><button id="langue" @click="langue = 'de-CH'" /><button id="premier" @click="premier = 0" />
         </AppLocaleProvider>`,
        { jour: '2026-12-21', langue: 'fr', premier: 1, journal: [] },
        [
            (find) => find('#apres').click(),
            (find) => find('#avant').click(),
            (find) => find('#meme').click(),
            (find) => find('#langue').click(),
            (find) => find('#premier').click(),
            (find) => find('#vide').click()
        ],
        MENU_DELAY
    ]
];

describe('calendrier maison', () => {
    it('sans valeur', async () => {
        await expectHtml(`<AppCalendar color="primary" :show-adjacent-months="false" :first-day-of-week="1" />`);
    });

    it('habillage', async () => {
        await expectHtml(
            `<div>
                <AppCalendar title="Choisir" header="Quand ?" bg-color="surface" header-color="primary" elevation="3" rounded="lg" width="300" class="c" id="cal" />
                <AppCalendar hide-header border theme="dark" min-width="200" style="color: red" data-test="x" /><AppCalendar disabled /><AppCalendar readonly :model-value="jour" />
                <AppCalendar><template #title><b>Titre</b></template>
                    <template #controls="{ viewMode, disabled, monthYearText, monthText, yearText }">{{ [viewMode, disabled, monthYearText, monthText, yearText] }}</template>
                </AppCalendar>
                <AppLocaleProvider rtl><AppCalendar :model-value="jour" first-day-of-week="1" /></AppLocaleProvider>
             </div>`,
            { jour: '2026-12-01' },
            withoutDays
        );
    });

    it.each(GRIDS)(
        '%s',
        async (_name, template, data = {}) => {
            await expectHtml(template, data, calendars);
        },
        JOURNEY_TIMEOUT
    );

    it.each(JOURNEYS)(
        'parcours : %s',
        async (_name, template, data, steps, delay) => {
            await expectJourney(template, data, steps, { delay, read: calendars });
        },
        JOURNEY_TIMEOUT
    );

    it('la région des réglages change les formats de date', async () => {
        setDisplayPreferences({ locale: 'fr-FR' });
        try {
            await expectHtml(`<AppCalendar model-value="2026-12-21" />`, {}, calendars);
        } finally {
            setDisplayPreferences(null);
        }
    });
});
