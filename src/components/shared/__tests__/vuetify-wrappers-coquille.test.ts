/**
 * Navigation et coquille maison (sortie de Vuetify, phase 6) : onglets, fenêtres, panneaux dépliants, barre du haut et
 * tiroir comparés à ceux de Vuetify, même HTML et même comportement (clavier, défilement, doigt, largeur, route).
 */
import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import { expectSameHtml, expectSameJourney, JOURNEY_TIMEOUT, MENU_DELAY, press, type Case, type Journey } from './wrappersHarness';

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    resizeTo(1024);
});

/** Largeur de l'écran : au-dessus ou au-dessous du point de rupture du tiroir (1280 px). */
function resizeTo(width: number) {
    Object.defineProperty(window, 'innerWidth', { value: width, configurable: true, writable: true });
    window.dispatchEvent(new Event('resize'));
}

const CASES: Case[] = [
    [
        'onglets (variantes)',
        `<div>
            <v-tabs v-model="onglet" color="primary" bg-color="surface" grow show-arrows next-icon="$next" prev-icon="$prev" align-tabs="center"
                center-active :centered="false" density="comfortable" selected-class="choisi" class="liste" id="barre">
                <v-tab value="a" color="error" class="onglet" title="Titre">A</v-tab>
                <v-tab value="b" disabled :ripple="false">B</v-tab>
                <v-tab value="c" prepend-icon="$next" append-icon="$prev" text="C" />
            </v-tabs>
            <v-tabs direction="vertical" stacked slider-color="secondary" height="60"><v-tab value="1">Un</v-tab><v-tab value="2">Deux</v-tab></v-tabs>
            <v-tabs fixed-tabs hide-slider show-arrows="always" align-tabs="title"><v-tab>Un</v-tab><v-tab slim size="small" variant="tonal">Deux</v-tab></v-tabs>
            <v-tabs align-tabs="end" density="compact" tag="nav" :mandatory="false" show-arrows="always">
                <template #prev="{ isSelected }"><i>{{ typeof isSelected }}</i></template><v-tab href="#x" value="x">X</v-tab>
                <template #next><i>›</i></template>
            </v-tabs>
         </div>`,
        { onglet: 'c' }
    ],
    [
        'fenêtres (variantes)',
        `<div>
            <v-window model-value="b" direction="vertical" reverse class="f" tag="section" theme="dark">
                <v-window-item value="a" eager>A</v-window-item><v-window-item value="b" class="g" transition="fade-transition">B</v-window-item>
            </v-window>
            <v-window crossfade :touch="false" :transition-duration="200"><v-window-item>Un</v-window-item><v-window-item disabled>Deux</v-window-item></v-window>
            <v-window v-slot="{ group }" :mandatory="false"><i>{{ group.items.value.length }}</i></v-window>
         </div>`
    ],
    [
        'panneaux dépliants (variantes)',
        `<div>
            <v-expansion-panels :model-value="1" variant="accordion" elevation="0" color="primary">
                <v-expansion-panel title="Un" text="Texte un" /><v-expansion-panel title="Deux" text="Texte deux" bg-color="surface" rounded="lg" />
            </v-expansion-panels>
            <v-expansion-panels multiple :model-value="['x']" expand-icon="$plus" collapse-icon="$minus" theme="dark" class="p">
                <v-expansion-panel v-for="nom in ['x', 'y']" :key="nom" :value="nom" class="mb-4">
                    <v-expansion-panel-title class="t" hide-actions>{{ nom }}</v-expansion-panel-title>
                    <v-expansion-panel-text class="u" eager>{{ nom }}</v-expansion-panel-text>
                </v-expansion-panel>
            </v-expansion-panels>
            <v-expansion-panels flat tile readonly>
                <v-expansion-panel><v-expansion-panel-title><template #default="{ expanded }">{{ expanded }}</template><template #actions="{ expanded }">{{ expanded }}</template></v-expansion-panel-title></v-expansion-panel>
            </v-expansion-panels>
         </div>`
    ],
    [
        'coquille (variantes)',
        `<v-app theme="dark" class="racine">
            <v-app-bar location="bottom" order="1" density="compact" color="primary" title="Bas"><template #append>Fin</template></v-app-bar>
            <v-app-bar name="haut" height="70" elevation="0" flat fixed class="front-lp-header"><b>Haut</b><template #extension>Suite</template></v-app-bar>
            <v-app-bar :model-value="false">Cachée</v-app-bar>
            <v-navigation-drawer permanent width="200" order="-1" color="surface" border="end">
                <template #prepend>Avant</template>Fixe<template #append>Après</template>
            </v-navigation-drawer>
            <v-navigation-drawer :model-value="true" temporary location="end" scrim="primary" width="300" touchless persistent theme="light" floating
                elevation="3" rounded="lg" class="t"><v-list><v-list-item title="A" /></v-list></v-navigation-drawer>
            <v-navigation-drawer location="bottom" :model-value="false" tag="aside" :scrim="false">Bas</v-navigation-drawer>
            <v-layout class="dedans" full-height width="300"><v-app-bar absolute>Dedans</v-app-bar><v-navigation-drawer absolute permanent>Dedans</v-navigation-drawer></v-layout>
         </v-app>`
    ],
    [
        'de droite à gauche',
        `<v-locale-provider rtl class="l">
            <v-layout><v-navigation-drawer permanent>Début</v-navigation-drawer><v-navigation-drawer permanent location="end">Fin</v-navigation-drawer></v-layout>
            <v-tabs model-value="1" show-arrows="always"><v-tab value="1">Un</v-tab><v-tab value="2">Deux</v-tab></v-tabs>
            <v-window model-value="1"><v-window-item value="1">Un</v-window-item></v-window>
         </v-locale-provider>`
    ]
];

const keydown = (key: string) => press(document.activeElement as HTMLElement, key);

/** Geste du doigt : `points` = [x, y, instant en ms] ; instants imposés, pour une vitesse identique aux deux rendus. */
function swipe(el: EventTarget, points: Array<[number, number, number]>, release = true) {
    points.forEach(([clientX, clientY, time], i) => {
        const touches = [{ identifier: 1, clientX, clientY, target: el }];
        const send = (name: string) => {
            const event = Object.assign(new Event(name, { bubbles: true, cancelable: true }), { changedTouches: touches, touches });
            Object.defineProperty(event, 'timeStamp', { value: time });
            el.dispatchEvent(event);
        };
        if (i === 0) send('touchstart');
        else send('touchmove');
        if (release && i === points.length - 1) send('touchend');
    });
}

const JOURNEYS: Journey[] = [
    [
        'onglets et fenêtre : clic, clavier, onglet désactivé, valeur imposée',
        `<div>
            <v-tabs v-model="onglet" color="primary" @update:model-value="(v) => noter(v)">
                <v-tab id="a" value="a">A</v-tab><v-tab id="b" value="b" disabled>B</v-tab><v-tab id="c" value="c">C</v-tab>
                <v-tab v-if="encore" id="d" value="d">D</v-tab>
            </v-tabs>
            <v-window v-model="onglet"><v-window-item value="a">A</v-window-item><v-window-item value="c">C</v-window-item><v-window-item value="d">D</v-window-item></v-window>
            <button id="ajouter" @click="encore = !encore">+</button><button id="imposer" @click="onglet = 'a'">A</button>
         </div>`,
        { onglet: null, encore: false, journal: [] },
        [
            (find) => find('#c').click(),
            (find) => find('#c').focus(),
            () => keydown('ArrowRight'),
            () => keydown('ArrowRight'),
            () => keydown('ArrowLeft'),
            () => keydown('Home'),
            () => keydown('End'),
            (find) => find('#b').click(),
            (find) => find('#ajouter').click(),
            (find) => find('#d').click(),
            (find) => find('#imposer').click(),
            (find) => find('#c').click(),
            (find) => find('#ajouter').click()
        ],
        MENU_DELAY
    ],
    [
        'onglets qui débordent : flèches, onglet amené à l’écran, focus',
        `<div>
            <v-tabs v-model="onglet" show-arrows><v-tab v-for="n in 6" :id="'t' + n" :key="n" :value="n">{{ n }}</v-tab></v-tabs>
            <v-tabs v-model="onglet" center-active show-arrows="always" class="centre"><v-tab v-for="n in 6" :key="n" :value="n">{{ n }}</v-tab></v-tabs>
            <button id="noter" @click="noter([...$el.querySelectorAll('.v-slide-group__container')].map((el) => Math.round(el.scrollLeft)))">Noter</button>
         </div>`,
        { onglet: 1, journal: [] },
        [
            (find) => find('#noter').click(),
            (find) => find('.v-slide-group__next').click(),
            (find) => find('#noter').click(),
            (find) => find('#t6').click(),
            (find) => find('#noter').click(),
            (find) => find('.v-slide-group__prev').click(),
            (find) => find('#noter').click(),
            (find) => find('#t1').focus(),
            (find) => find('#noter').click(),
            () => keydown('End'),
            (find) => find('#noter').click()
        ],
        420
    ],
    [
        'fenêtre : balayage au doigt, panneau désactivé',
        `<div>
            <v-window id="f" v-model="un" @update:model-value="(v) => noter(v)">
                <v-window-item :value="1">1</v-window-item><v-window-item :value="2" disabled>2</v-window-item><v-window-item :value="3">3</v-window-item>
            </v-window>
            <v-window id="g" v-model="deux" continuous direction="vertical"><v-window-item v-for="n in 2" :key="n" :value="n">{{ n }}</v-window-item></v-window>
         </div>`,
        { un: 1, deux: 1, journal: [] },
        [
            (find) =>
                swipe(find('#f'), [
                    [300, 50, 0],
                    [200, 52, 40],
                    [80, 55, 80]
                ]),
            (find) =>
                swipe(find('#f'), [
                    [80, 50, 0],
                    [90, 52, 40]
                ]),
            (find) =>
                swipe(find('#f'), [
                    [80, 50, 0],
                    [200, 52, 40],
                    [330, 55, 80]
                ]),
            (find) =>
                swipe(find('#g'), [
                    [300, 50, 0],
                    [100, 50, 80]
                ]),
            (find) =>
                swipe(find('#g'), [
                    [300, 50, 0],
                    [100, 50, 80]
                ])
        ],
        MENU_DELAY
    ],
    [
        'panneaux dépliants : ouverture, plusieurs à la fois, clavier, désactivé',
        `<div>
            <v-expansion-panels v-model="un" elevation="0" @update:model-value="(v) => noter(v)">
                <v-expansion-panel v-for="n in 3" :key="n" :value="n" :disabled="n === 3">
                    <v-expansion-panel-title :id="'t' + n" collapse-icon="$minus" expand-icon="$plus">Titre {{ n }}</v-expansion-panel-title>
                    <v-expansion-panel-text>Texte {{ n }}</v-expansion-panel-text>
                </v-expansion-panel>
            </v-expansion-panels>
            <v-expansion-panels v-model="deux" multiple><v-expansion-panel v-for="n in 2" :key="n" :title="'P' + n" :text="'Q' + n" class="p" /></v-expansion-panels>
         </div>`,
        { un: null, deux: [], journal: [] },
        [
            (find) => find('#t1').click(),
            (find) => find('#t2').click(),
            (find) => find('#t2').click(),
            (find) => find('#t3').click(),
            (find) => find('.p .v-expansion-panel-title').click(),
            (find) => find('.p:nth-of-type(2) .v-expansion-panel-title').click(),
            (find) => find('.p .v-expansion-panel-title').click()
        ],
        MENU_DELAY
    ],
    [
        'coquille : tiroir ouvert, voile, largeur de l’écran, barre retirée',
        `<v-app>
            <v-app-bar v-if="barre" :height="64" order="0">Barre</v-app-bar>
            <v-navigation-drawer v-model="tiroir" width="300" @update:model-value="(v) => noter(v)"><a id="lien">Lien</a></v-navigation-drawer>
            <v-navigation-drawer v-model="droite" location="right" temporary class="droite">Droite</v-navigation-drawer>
            <button id="ouvrir" @click="tiroir = !tiroir">Menu</button><button id="droite" @click="droite = !droite">Droite</button>
            <button id="barre" @click="barre = !barre">Barre</button>
         </v-app>`,
        { tiroir: null, droite: false, barre: true, journal: [] },
        [
            (find) => find('#ouvrir').click(),
            (find) => find('.v-navigation-drawer__scrim').click(),
            (find) => find('#droite').click(),
            (find) => find('.v-navigation-drawer__scrim').click(),
            (find) => find('#barre').click(),
            () => resizeTo(1600),
            (find) => find('#ouvrir').click(),
            (find) => find('#ouvrir').click(),
            (find) => find('#barre').click(),
            () => resizeTo(900),
            (find) => find('.v-navigation-drawer').dispatchEvent(new MouseEvent('mouseenter')),
            (find) => find('.v-navigation-drawer').dispatchEvent(new MouseEvent('mouseleave'))
        ],
        MENU_DELAY
    ],
    [
        'tiroir tiré au doigt : ouvert, relâché à mi-course, refermé, coup sec',
        `<v-app><v-navigation-drawer v-model="ouvert" temporary width="300" @update:model-value="(v) => noter(v)">Tiroir</v-navigation-drawer>Page</v-app>`,
        { ouvert: false, journal: [] },
        [
            () =>
                swipe(
                    window,
                    [
                        [5, 100, 0],
                        [30, 101, 60],
                        [120, 102, 400]
                    ],
                    false
                ),
            () => swipe(window, [[120, 102, 500]]),
            () =>
                swipe(window, [
                    [5, 100, 0],
                    [30, 101, 200],
                    [200, 102, 900],
                    [205, 102, 1400]
                ]),
            () =>
                swipe(window, [
                    [290, 100, 0],
                    [250, 101, 200],
                    [240, 101, 900]
                ]),
            () =>
                swipe(window, [
                    [290, 100, 0],
                    [250, 101, 200],
                    [60, 102, 900],
                    [58, 102, 1500]
                ]),
            () =>
                swipe(window, [
                    [5, 100, 0],
                    [40, 101, 20],
                    [90, 101, 40]
                ]),
            () =>
                swipe(window, [
                    [280, 100, 0],
                    [240, 101, 20],
                    [190, 101, 40]
                ]),
            () =>
                swipe(window, [
                    [5, 100, 0],
                    [8, 160, 40],
                    [10, 300, 80]
                ])
        ],
        MENU_DELAY
    ],
    [
        'tiroirs tirés depuis la droite et le bas, tiroir sans geste',
        `<v-app>
            <v-navigation-drawer v-model="un" temporary location="right" width="200">Droite</v-navigation-drawer>
            <v-navigation-drawer v-model="deux" temporary location="bottom" width="100">Bas</v-navigation-drawer>
            <v-navigation-drawer v-model="trois" temporary touchless>Sans geste</v-navigation-drawer>
         </v-app>`,
        { un: false, deux: false, trois: false, journal: [] },
        [
            () =>
                swipe(window, [
                    [1020, 100, 0],
                    [980, 101, 200],
                    [860, 102, 900],
                    [858, 102, 1400]
                ]),
            () =>
                swipe(window, [
                    [830, 100, 0],
                    [900, 101, 200],
                    [1010, 102, 900],
                    [1012, 102, 1400]
                ]),
            () =>
                swipe(window, [
                    [500, 765, 0],
                    [501, 740, 200],
                    [502, 690, 900],
                    [502, 688, 1400]
                ]),
            () =>
                swipe(window, [
                    [5, 100, 0],
                    [30, 101, 200],
                    [250, 102, 900]
                ])
        ],
        MENU_DELAY
    ]
];

/** Mesures fictives (jsdom ne met rien en page) : onglets de 150 px dans une rangée visible de 320 px. */
function mockSizes() {
    const width = (el: Element) => (el.matches('.v-tab') ? 150 : el.matches('.v-slide-group__container') ? 320 : 900);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
        return width(this);
    });
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
        return this.matches('.v-tab') ? [...this.parentElement!.children].indexOf(this) * 150 : 0;
    });
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(900);
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
        return this === document.documentElement ? 1024 : width(this);
    });
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(768);
    // Une position de défilement changée par le code émet `scroll`, et les images d'animation suivent l'horloge de
    // `performance.now()`, comme dans un navigateur : jsdom ne fait ni l'un ni l'autre.
    const scrollLeft = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollLeft')!;
    vi.spyOn(Element.prototype, 'scrollLeft', 'set').mockImplementation(function (this: Element, value) {
        scrollLeft.set!.call(this, value);
        this.dispatchEvent(new Event('scroll'));
    });
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => window.setTimeout(() => frame(performance.now()), 16));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
    vi.stubGlobal(
        'ResizeObserver',
        class {
            constructor(private callback: ResizeObserverCallback) {}
            observe(target: Element) {
                const contentRect = new DOMRect(0, 0, width(target), 40);
                queueMicrotask(() =>
                    this.callback([{ target, contentRect } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)
                );
            }
            unobserve() {}
            disconnect() {}
        }
    );
}

describe('navigation et coquille maison (phase 6) : mêmes rendus et mêmes comportements que Vuetify', () => {
    beforeEach(() => {
        // Défilement animé par le navigateur : jsdom ne connaît pas `scrollTo` sur un élément.
        Element.prototype.scrollTo ??= () => {};
    });

    it.each(CASES)('%s', async (_name, template, data = {}) => {
        await expectSameHtml(template, data);
    });

    it.each(JOURNEYS)(
        'parcours identique — %s',
        async (_name, template, data, steps, delay) => {
            mockSizes();
            await expectSameJourney(template, data, steps, delay);
        },
        JOURNEY_TIMEOUT
    );

    it(
        'le tiroir se ferme au changement de page',
        async () => {
            let router: Router;
            const plugins = () => {
                const page = { template: '<i>page</i>' };
                router = createRouter({
                    history: createMemoryHistory(),
                    routes: ['/', '/a', '/b'].map((path) => ({ path, component: page }))
                });
                return [router];
            };
            await expectSameJourney(
                `<v-app>
                    <p>{{ $route.path }}</p>
                    <v-navigation-drawer v-model="un" temporary>Un</v-navigation-drawer>
                    <v-navigation-drawer v-model="deux" temporary location="right" disable-route-watcher>Deux</v-navigation-drawer>
                    <button id="ouvrir" @click="un = deux = true">Ouvrir</button>
                 </v-app>`,
                { un: false, deux: false, journal: [] },
                [() => router.push('/a'), (find) => find('#ouvrir').click(), () => router.push('/b')],
                MENU_DELAY,
                plugins
            );
        },
        JOURNEY_TIMEOUT
    );
});
