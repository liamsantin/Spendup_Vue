/**
 * Calendrier maison (sortie de Vuetify, phase 6) comparé à `v-date-picker` : mêmes jours, mêmes formats dans chaque
 * langue, mêmes bornes et même navigation (mois, années, valeur changée de l'extérieur).
 */
import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import { expectSameHtml, expectSameJourney, JOURNEY_TIMEOUT, MENU_DELAY, vuetify, type Case, type Journey } from './wrappersHarness';

beforeEach(() => {
    // Aujourd'hui figé : mardi 22 décembre 2026.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 15, 30) });
});
afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
});

const jour = (year: number, month: number, day: number) => new Date(year, month - 1, day);

const CASES: Case[] = [
    ['sans valeur', `<v-date-picker color="primary" :show-adjacent-months="false" :first-day-of-week="1" />`],
    ['jours des mois voisins', `<v-date-picker :model-value="jour" show-adjacent-months color="secondary" />`, { jour: jour(2026, 2, 28) }],
    [
        'premier jour de la semaine',
        `<div>
            <v-date-picker v-for="n in 7" :key="n" :model-value="jour" :first-day-of-week="n - 1" />
            <v-date-picker :model-value="jour" first-day-of-week="6" show-adjacent-months /><v-date-picker :model-value="jour" />
         </div>`,
        { jour: jour(2026, 3, 1) }
    ],
    [
        'bornes',
        `<div>
            <v-date-picker :model-value="jour" min="2026-12-05" max="2026-12-24" />
            <v-date-picker min="2027-02-10" /><v-date-picker max="2026-10-03" />
            <v-date-picker :model-value="jour" min="2026-11-30" max="2027-01-01" show-adjacent-months />
            <v-date-picker :model-value="jour" min="2025-12-31" max="2028-01-01" /><v-date-picker min="n'importe quoi" />
         </div>`,
        { jour: jour(2026, 12, 21) }
    ],
    [
        'vues, mois et année imposés',
        `<div>
            <v-date-picker view-mode="months" :model-value="jour" color="primary" min="2026-03-15" max="2026-10-03" />
            <v-date-picker view-mode="year" :model-value="jour" color="primary" min="2020-03-15" max="2030-10-03" />
            <v-date-picker view-mode="year" height="300" /><v-date-picker :month="0" :year="2024" /><v-date-picker view-mode="months" :year="2023" height="200" />
         </div>`,
        { jour: jour(2026, 6, 15) }
    ],
    [
        'habillage',
        `<div>
            <v-date-picker title="Choisir" header="Quand ?" bg-color="surface" header-color="primary" elevation="3" rounded="lg" width="300" class="c" id="cal" />
            <v-date-picker hide-header border theme="dark" min-width="200" style="color: red" data-test="x" /><v-date-picker disabled /><v-date-picker readonly :model-value="jour" />
            <v-date-picker><template #title><b>Titre</b></template>
                <template #controls="{ viewMode, disabled, monthYearText, monthText, yearText }">{{ [viewMode, disabled, monthYearText, monthText, yearText] }}</template>
            </v-date-picker>
         </div>`,
        { jour: '2026-12-01' }
    ],
    [
        'langues',
        `<div>
            <v-locale-provider v-for="langue in ['fr', 'en', 'de-CH', 'it-CH']" :key="langue" :locale="langue">
                <v-date-picker :model-value="jour" show-adjacent-months first-day-of-week="1" /><v-date-picker view-mode="months" /><v-date-picker view-mode="year" min="2020-01-01" max="2027-01-01" />
            </v-locale-provider>
            <v-locale-provider rtl><v-date-picker :model-value="jour" first-day-of-week="1" /></v-locale-provider>
         </div>`,
        { jour: jour(2026, 8, 1) }
    ],
    // Mois de 28 à 31 jours, commencés chaque jour de la semaine, et passage à l'heure d'été.
    [
        'tous les mois de 2024 à 2027',
        `<div><v-date-picker v-for="n in 48" :key="n" :month="(n - 1) % 12" :year="2024 + Math.floor((n - 1) / 12)" show-adjacent-months /></div>`
    ]
];

const byTestId = (id: string) => `[data-testid="${id}"]`;
const dayButton = (iso: string) => `[data-v-date="${iso}"] button`;

const JOURNEYS: Journey[] = [
    [
        'navigation : mois, années, vues, choix',
        `<v-date-picker v-model="jour" color="primary" show-adjacent-months @update:model-value="(v) => noter(v)" @update:month="(v) => noter('mois ' + v)"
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
        `<v-date-picker v-model="jour" min="2026-02-10" max="2027-03-20" @update:month="(v) => noter('mois ' + v)" @update:year="(v) => noter('année ' + v)" />`,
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
        `<v-locale-provider :locale="langue">
            <v-date-picker :model-value="jour" :first-day-of-week="premier" />
            <button id="apres" @click="jour = '2027-05-09'" /><button id="avant" @click="jour = '2026-05-10'" /><button id="meme" @click="jour = '2026-05-10'" />
            <button id="vide" @click="jour = null" /><button id="langue" @click="langue = 'de-CH'" /><button id="premier" @click="premier = 0" />
         </v-locale-provider>`,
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

describe('calendrier maison (phase 6) : mêmes rendus et mêmes comportements que Vuetify', () => {
    it.each(CASES)(
        '%s',
        async (_name, template, data = {}) => {
            await expectSameHtml(template, data);
        },
        JOURNEY_TIMEOUT
    );

    it.each(JOURNEYS)(
        'parcours identique — %s',
        async (_name, template, data, steps, delay) => {
            await expectSameJourney(template, data, steps, delay);
        },
        JOURNEY_TIMEOUT
    );

    it('la région des réglages change les formats de date', async () => {
        const { locale } = vuetify.date.options;
        const before = locale.fr;
        locale.fr = 'fr-FR';
        try {
            await expectSameHtml(`<v-date-picker model-value="2026-12-21" />`);
        } finally {
            locale.fr = before;
        }
    });
});
