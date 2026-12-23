/**
 * Navigation et coquille maison : onglets, fenêtres, panneaux dépliants, barre du haut et tiroir ; HTML et comportement
 * (clavier, défilement, doigt, largeur, route).
 */
import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import { expectHtml, expectJourney, JOURNEY_TIMEOUT, MENU_DELAY, press, type Case, type Journey } from './componentsHarness';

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
            <KitTabs v-model="onglet" color="primary" bg-color="surface" grow show-arrows next-icon="$next" prev-icon="$prev" align-tabs="center"
                center-active :centered="false" density="comfortable" selected-class="choisi" class="liste" id="barre">
                <KitTab value="a" color="error" class="onglet" title="Titre">A</KitTab>
                <KitTab value="b" disabled :ripple="false">B</KitTab>
                <KitTab value="c" prepend-icon="$next" append-icon="$prev" text="C" />
            </KitTabs>
            <KitTabs direction="vertical" stacked slider-color="secondary" height="60"><KitTab value="1">Un</KitTab><KitTab value="2">Deux</KitTab></KitTabs>
            <KitTabs fixed-tabs hide-slider show-arrows="always" align-tabs="title"><KitTab>Un</KitTab><KitTab slim size="small" variant="tonal">Deux</KitTab></KitTabs>
            <KitTabs align-tabs="end" density="compact" tag="nav" :mandatory="false" show-arrows="always">
                <template #prev="{ isSelected }"><i>{{ typeof isSelected }}</i></template><KitTab href="#x" value="x">X</KitTab>
                <template #next><i>›</i></template>
            </KitTabs>
         </div>`,
        { onglet: 'c' }
    ],
    [
        'fenêtres (variantes)',
        `<div>
            <AppWindow model-value="b" direction="vertical" reverse class="f" tag="section" theme="dark">
                <AppWindowItem value="a" eager>A</AppWindowItem><AppWindowItem value="b" class="g" transition="fade-transition">B</AppWindowItem>
            </AppWindow>
            <AppWindow crossfade :touch="false" :transition-duration="200"><AppWindowItem>Un</AppWindowItem><AppWindowItem disabled>Deux</AppWindowItem></AppWindow>
            <AppWindow v-slot="{ group }" :mandatory="false"><i>{{ group.items.value.length }}</i></AppWindow>
         </div>`
    ],
    [
        'panneaux dépliants (variantes)',
        `<div>
            <AppExpansionPanels :model-value="1" variant="accordion" elevation="0" color="primary">
                <AppExpansionPanel title="Un" text="Texte un" /><AppExpansionPanel title="Deux" text="Texte deux" bg-color="surface" rounded="lg" />
            </AppExpansionPanels>
            <AppExpansionPanels multiple :model-value="['x']" expand-icon="$plus" collapse-icon="$minus" theme="dark" class="p">
                <AppExpansionPanel v-for="nom in ['x', 'y']" :key="nom" :value="nom" class="mb-4">
                    <AppExpansionPanelTitle class="t" hide-actions>{{ nom }}</AppExpansionPanelTitle>
                    <AppExpansionPanelText class="u" eager>{{ nom }}</AppExpansionPanelText>
                </AppExpansionPanel>
            </AppExpansionPanels>
            <AppExpansionPanels flat tile readonly>
                <AppExpansionPanel><AppExpansionPanelTitle><template #default="{ expanded }">{{ expanded }}</template><template #actions="{ expanded }">{{ expanded }}</template></AppExpansionPanelTitle></AppExpansionPanel>
            </AppExpansionPanels>
         </div>`
    ],
    [
        'coquille (variantes)',
        `<AppRoot theme="dark" class="racine">
            <AppTopBar location="bottom" order="1" density="compact" color="primary" title="Bas"><template #append>Fin</template></AppTopBar>
            <AppTopBar name="haut" height="70" elevation="0" flat fixed class="front-lp-header"><b>Haut</b><template #extension>Suite</template></AppTopBar>
            <AppTopBar :model-value="false">Cachée</AppTopBar>
            <AppNavigationDrawer permanent width="200" order="-1" color="surface" border="end">
                <template #prepend>Avant</template>Fixe<template #append>Après</template>
            </AppNavigationDrawer>
            <AppNavigationDrawer :model-value="true" temporary location="end" scrim="primary" width="300" touchless persistent theme="light" floating
                elevation="3" rounded="lg" class="t"><AppList><AppListItem title="A" /></AppList></AppNavigationDrawer>
            <AppNavigationDrawer location="bottom" :model-value="false" tag="aside" :scrim="false">Bas</AppNavigationDrawer>
            <AppLayout class="dedans" full-height width="300"><AppTopBar absolute>Dedans</AppTopBar><AppNavigationDrawer absolute permanent>Dedans</AppNavigationDrawer></AppLayout>
         </AppRoot>`
    ],
    [
        'de droite à gauche',
        `<AppLocaleProvider rtl class="l">
            <AppLayout><AppNavigationDrawer permanent>Début</AppNavigationDrawer><AppNavigationDrawer permanent location="end">Fin</AppNavigationDrawer></AppLayout>
            <KitTabs model-value="1" show-arrows="always"><KitTab value="1">Un</KitTab><KitTab value="2">Deux</KitTab></KitTabs>
            <AppWindow model-value="1"><AppWindowItem value="1">Un</AppWindowItem></AppWindow>
         </AppLocaleProvider>`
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
            <KitTabs v-model="onglet" color="primary" @update:model-value="(v) => noter(v)">
                <KitTab id="a" value="a">A</KitTab><KitTab id="b" value="b" disabled>B</KitTab><KitTab id="c" value="c">C</KitTab>
                <KitTab v-if="encore" id="d" value="d">D</KitTab>
            </KitTabs>
            <AppWindow v-model="onglet"><AppWindowItem value="a">A</AppWindowItem><AppWindowItem value="c">C</AppWindowItem><AppWindowItem value="d">D</AppWindowItem></AppWindow>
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
            <KitTabs v-model="onglet" show-arrows><KitTab v-for="n in 6" :id="'t' + n" :key="n" :value="n">{{ n }}</KitTab></KitTabs>
            <KitTabs v-model="onglet" center-active show-arrows="always" class="centre"><KitTab v-for="n in 6" :key="n" :value="n">{{ n }}</KitTab></KitTabs>
            <button id="noter" @click="noter([...$el.querySelectorAll('.kit-slide-group__container')].map((el) => Math.round(el.scrollLeft)))">Noter</button>
         </div>`,
        { onglet: 1, journal: [] },
        [
            (find) => find('#noter').click(),
            (find) => find('.kit-slide-group__next').click(),
            (find) => find('#noter').click(),
            (find) => find('#t6').click(),
            (find) => find('#noter').click(),
            (find) => find('.kit-slide-group__prev').click(),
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
            <AppWindow id="f" v-model="un" @update:model-value="(v) => noter(v)">
                <AppWindowItem :value="1">1</AppWindowItem><AppWindowItem :value="2" disabled>2</AppWindowItem><AppWindowItem :value="3">3</AppWindowItem>
            </AppWindow>
            <AppWindow id="g" v-model="deux" continuous direction="vertical"><AppWindowItem v-for="n in 2" :key="n" :value="n">{{ n }}</AppWindowItem></AppWindow>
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
            <AppExpansionPanels v-model="un" elevation="0" @update:model-value="(v) => noter(v)">
                <AppExpansionPanel v-for="n in 3" :key="n" :value="n" :disabled="n === 3">
                    <AppExpansionPanelTitle :id="'t' + n" collapse-icon="$minus" expand-icon="$plus">Titre {{ n }}</AppExpansionPanelTitle>
                    <AppExpansionPanelText>Texte {{ n }}</AppExpansionPanelText>
                </AppExpansionPanel>
            </AppExpansionPanels>
            <AppExpansionPanels v-model="deux" multiple><AppExpansionPanel v-for="n in 2" :key="n" :title="'P' + n" :text="'Q' + n" class="p" /></AppExpansionPanels>
         </div>`,
        { un: null, deux: [], journal: [] },
        [
            (find) => find('#t1').click(),
            (find) => find('#t2').click(),
            (find) => find('#t2').click(),
            (find) => find('#t3').click(),
            (find) => find('.p .app-expansion-panel-title').click(),
            (find) => find('.p:nth-of-type(2) .app-expansion-panel-title').click(),
            (find) => find('.p .app-expansion-panel-title').click()
        ],
        MENU_DELAY
    ],
    [
        'coquille : tiroir ouvert, voile, largeur de l’écran, barre retirée',
        `<AppRoot>
            <AppTopBar v-if="barre" :height="64" order="0">Barre</AppTopBar>
            <AppNavigationDrawer v-model="tiroir" width="300" @update:model-value="(v) => noter(v)"><a id="lien">Lien</a></AppNavigationDrawer>
            <AppNavigationDrawer v-model="droite" location="right" temporary class="droite">Droite</AppNavigationDrawer>
            <button id="ouvrir" @click="tiroir = !tiroir">Menu</button><button id="droite" @click="droite = !droite">Droite</button>
            <button id="barre" @click="barre = !barre">Barre</button>
         </AppRoot>`,
        { tiroir: null, droite: false, barre: true, journal: [] },
        [
            (find) => find('#ouvrir').click(),
            (find) => find('.app-navigation-drawer__scrim').click(),
            (find) => find('#droite').click(),
            (find) => find('.app-navigation-drawer__scrim').click(),
            (find) => find('#barre').click(),
            () => resizeTo(1600),
            (find) => find('#ouvrir').click(),
            (find) => find('#ouvrir').click(),
            (find) => find('#barre').click(),
            () => resizeTo(900),
            (find) => find('.app-navigation-drawer').dispatchEvent(new MouseEvent('mouseenter')),
            (find) => find('.app-navigation-drawer').dispatchEvent(new MouseEvent('mouseleave'))
        ],
        MENU_DELAY
    ],
    [
        'tiroir tiré au doigt : ouvert, relâché à mi-course, refermé, coup sec',
        `<AppRoot><AppNavigationDrawer v-model="ouvert" temporary width="300" @update:model-value="(v) => noter(v)">Tiroir</AppNavigationDrawer>Page</AppRoot>`,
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
        `<AppRoot>
            <AppNavigationDrawer v-model="un" temporary location="right" width="200">Droite</AppNavigationDrawer>
            <AppNavigationDrawer v-model="deux" temporary location="bottom" width="100">Bas</AppNavigationDrawer>
            <AppNavigationDrawer v-model="trois" temporary touchless>Sans geste</AppNavigationDrawer>
         </AppRoot>`,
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
    const width = (el: Element) => (el.matches('.kit-tab') ? 150 : el.matches('.kit-slide-group__container') ? 320 : 900);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
        return width(this);
    });
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
        return this.matches('.kit-tab') ? [...this.parentElement!.children].indexOf(this) * 150 : 0;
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

describe('navigation et coquille maison', () => {
    beforeEach(() => {
        // Défilement animé par le navigateur : jsdom ne connaît pas `scrollTo` sur un élément.
        Element.prototype.scrollTo ??= () => {};
    });

    it.each(CASES)('%s', async (_name, template, data = {}) => {
        await expectHtml(template, data);
    });

    it.each(JOURNEYS)(
        'parcours : %s',
        async (_name, template, data, steps, delay) => {
            mockSizes();
            await expectJourney(template, data, steps, { delay });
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
            await expectJourney(
                `<AppRoot>
                    <p>{{ $route.path }}</p>
                    <AppNavigationDrawer v-model="un" temporary>Un</AppNavigationDrawer>
                    <AppNavigationDrawer v-model="deux" temporary location="right" disable-route-watcher>Deux</AppNavigationDrawer>
                    <button id="ouvrir" @click="un = deux = true">Ouvrir</button>
                 </AppRoot>`,
                { un: false, deux: false, journal: [] },
                [() => router.push('/a'), (find) => find('#ouvrir').click(), () => router.push('/b')],
                { delay: MENU_DELAY, plugins }
            );
        },
        JOURNEY_TIMEOUT
    );
});
