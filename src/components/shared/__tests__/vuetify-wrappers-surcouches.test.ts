/**
 * Surcouches maison (sortie de Vuetify, phase 5) : menus, infobulles, dialogues et panneaux du bas comparés à ceux de
 * Vuetify, même HTML, même placement et même comportement (clavier, focus, clic à côté, pile, retour arrière, défilement).
 */
import { afterEach, describe, it, vi } from 'vitest';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import {
    expectSameHtml,
    expectSameJourney,
    JOURNEY_TIMEOUT,
    MENU_DELAY,
    mousedown,
    type Case,
    type Journey,
    type Step
} from './wrappersHarness';

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

const CASES: Case[] = [
    [
        'menus (variantes)',
        `<div>
            <button id="cible">Cible</button>
            <v-menu activator="#cible" :model-value="true" location="top start" offset="4 8" max-height="200" max-width="300">A</v-menu>
            <v-menu :model-value="true" submenu min-width="0" :offset="12" scrim="primary" opacity="0.3" content-class="app-select-menu">
                <template #activator="{ props, isActive }"><button v-bind="props" :class="{ ouvert: isActive }">B</button></template>
                <v-list><v-list-item title="Un" /></v-list>
            </v-menu>
            <v-menu disabled eager persistent width="240" transition="slide-y-transition" id="menu-c" class="c" style="color: red">
                <template #activator="{ props, targetRef }"><i :ref="targetRef"><button v-bind="props">C</button></i></template>C
            </v-menu>
            <v-menu open-on-hover :open-on-click="false" open-on-focus :activator-props="{ title: 'Ouvrir', class: 'd' }">
                <template #activator="{ props }"><button v-bind="props">D</button></template>D
            </v-menu>
            <v-menu :model-value="true" theme="dark" z-index="3000" :content-props="{ role: 'note', class: 'e' }" target="#cible">E</v-menu>
         </div>`
    ],
    [
        'infobulles (variantes)',
        `<div>
            <v-tooltip text="Texte" location="top" open-delay="100"><template #activator="{ props }"><b v-bind="props">A</b></template></v-tooltip>
            <v-tooltip text="Visible" :model-value="true" location="bottom end" origin="top" offset="4" max-width="200" theme="dark">
                <template #activator="{ props }"><b v-bind="props">B</b></template>
            </v-tooltip>
            <v-tooltip :eager="false" text="Pas rendue" transition="fade-transition"><template #activator="{ props }"><b v-bind="props">C</b></template></v-tooltip>
            <v-tooltip open-on-click :open-on-hover="false" disabled id="aide" content-class="tax-help__tip"><template #default>Slot</template></v-tooltip>
         </div>`
    ],
    [
        'dialogues (variantes)',
        `<div>
            <v-dialog :model-value="true" max-width="480" aria-labelledby="titre" content-class="fenetre" :content-props="{ id: 'corps' }">
                <h2 id="titre">Titre</h2>
            </v-dialog>
            <v-dialog :model-value="true" fullscreen width="300" max-width="200" scrollable :scrim="false" transition="fade-transition">Plein</v-dialog>
            <v-dialog :model-value="true" persistent width="100%" height="50" max-height="80" scrim="error" opacity="0.2" class="d" style="top: 1px">B</v-dialog>
            <v-dialog><template #activator="{ props }"><button v-bind="props">Ouvrir</button></template>Fermé</v-dialog>
            <v-dialog v-slot="{ isActive }" :model-value="true"><i>{{ String(isActive.value) }}</i></v-dialog>
         </div>`
    ],
    [
        'panneaux du bas et surcouches (variantes)',
        `<div>
            <v-bottom-sheet :model-value="true" inset max-width="400" content-class="feuille" class="b" persistent>Feuille</v-bottom-sheet>
            <v-bottom-sheet fullscreen :model-value="true" :scrim="false">Pleine</v-bottom-sheet>
            <v-overlay :model-value="true" attach="body" location-strategy="connected" location="center" target="body" width="120">A</v-overlay>
            <v-overlay :model-value="true" absolute scrim="surface" opacity="0.72" class="align-center justify-center" theme="light">B</v-overlay>
            <v-overlay :model-value="true" attach transition="scale-transition" min-height="20" z-index="7">C</v-overlay>
            <v-overlay eager>Prête</v-overlay>
         </div>`
    ],
    [
        'surcouche dans une autre langue et de droite à gauche',
        `<v-locale-provider rtl>
            <v-menu :model-value="true" location="end"><template #activator="{ props }"><button v-bind="props">A</button></template>B</v-menu>
            <v-dialog :model-value="true">C</v-dialog>
         </v-locale-provider>`
    ]
];

const click = (el: HTMLElement) => {
    mousedown(el);
    el.click();
};
/** Clic à un endroit précis (les menus parents regardent où tombe le clic). */
const clickAt = (el: HTMLElement, clientX: number, clientY: number) => {
    mousedown(el);
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX, clientY }));
};
const pointer = (el: HTMLElement, name: string) => el.dispatchEvent(new MouseEvent(name, { bubbles: false }));
const keydown = (el: EventTarget, key: string, init: KeyboardEventInit = {}) =>
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
const focused = () => document.activeElement as HTMLElement;

const JOURNEYS: Journey[] = [
    [
        'menu : clic, flèches, choix, Échap, clic à côté, Tab',
        `<div>
            <v-menu v-model="ouvert" location="bottom end" :offset="4" @update:model-value="(v) => noter(v)">
                <template #activator="{ props }"><button id="ouvrir" v-bind="props" @click="noter('clic')">Ouvrir</button></template>
                <v-list>
                    <v-list-item id="un" title="Un" @click="noter('un')" /><v-list-item id="deux" title="Deux" @click="noter('deux')" />
                </v-list>
            </v-menu>
            <button id="ailleurs">Ailleurs</button>
         </div>`,
        { ouvert: false, journal: [] },
        [
            (find) => find('#ouvrir').focus(),
            () => keydown(focused(), 'ArrowDown'),
            () => keydown(focused(), 'ArrowDown'),
            (find) => find('#deux').click(),
            (find) => find('#ouvrir').click(),
            () => keydown(document.body, 'Escape'),
            (find) => find('#ouvrir').click(),
            (find) => click(find('#ailleurs')),
            (find) => find('#ouvrir').click(),
            (find) => find('#un').focus(),
            () => keydown(focused(), 'Escape'),
            (find) => find('#ouvrir').click(),
            (find) => keydown(find('#deux'), 'Tab'),
            () => keydown(focused(), 'ArrowUp')
        ],
        MENU_DELAY
    ],
    [
        'menu : reste ouvert au clic dedans, voile, fermeture persistante, désactivation',
        `<div>
            <v-menu v-model="un" :close-on-content-click="false" scrim><template #activator="{ props }"><button id="a" v-bind="props">A</button></template>
                <form><input id="champ"><textarea id="zone" /></form><input id="libre"><button id="dedans" @click="noter('dedans')">Dedans</button>
            </v-menu>
            <v-menu v-model="deux" persistent :disabled="bloque"><template #activator="{ props }"><button id="b" v-bind="props">B</button></template>B</v-menu>
            <button id="bloquer" @click="bloque = !bloque">Bloquer</button>
         </div>`,
        { un: false, deux: false, bloque: false, journal: [] },
        [
            (find) => find('#a').click(),
            (find) => find('#dedans').click(),
            (find) => keydown(find('#champ'), 'Enter'),
            (find) => keydown(find('#zone'), 'Enter'),
            (find) => keydown(find('#libre'), 'Enter'),
            (find) => click(find('.v-overlay__scrim')),
            (find) => find('#b').click(),
            () => keydown(document.body, 'Escape'),
            (find) => click(find('#a')),
            (find) => find('#bloquer').click(),
            (find) => find('#b').click(),
            (find) => find('#bloquer').click(),
            (find) => find('#b').click()
        ],
        MENU_DELAY
    ],
    [
        'sous-menus : flèches, fermeture en chaîne',
        `<div>
            <v-menu v-model="un"><template #activator="{ props }"><button id="a" v-bind="props">A</button></template>
                <v-list>
                    <v-list-item id="x" title="X">
                        <v-menu v-model="deux" activator="parent" submenu><v-list><v-list-item id="y" title="Y" @click="noter('y')" /></v-list></v-menu>
                    </v-list-item>
                    <v-list-item id="z" title="Z">
                        <v-menu v-model="trois" activator="parent" submenu open-on-hover><v-list><v-list-item id="w" title="W" /></v-list></v-menu>
                    </v-list-item>
                </v-list>
            </v-menu>
            <button id="ailleurs">Ailleurs</button>
         </div>`,
        { un: false, deux: false, trois: false, journal: [] },
        [
            (find) => find('#a').click(),
            (find) => find('#x').focus(),
            (find) => keydown(find('#x'), 'ArrowRight'),
            (find) => keydown(find('#y'), 'ArrowLeft'),
            (find) => keydown(find('#x'), 'ArrowRight'),
            (find) => clickAt(find('#y'), 900, 700),
            (find) => find('#a').click(),
            (find) => pointer(find('#z'), 'mouseenter'),
            (find) => keydown(find('#z'), 'ArrowRight'),
            (find) => clickAt(find('#ailleurs'), 900, 700)
        ],
        420
    ],
    [
        'dialogues empilés : focus gardé puis rendu, Échap, voile, refus de fermer',
        `<div>
            <v-dialog v-model="un" max-width="400" @after-enter="noter('ouvert')" @after-leave="noter('fermé')" @click:outside="noter('dehors')" @keydown="(e) => noter(e.key)">
                <template #activator="{ props }"><button id="ouvrir" v-bind="props">Ouvrir</button></template>
                <div><input id="champ"><button id="suite" @click="deux = true">Suite</button><button id="fin" @click="un = false">Fin</button></div>
            </v-dialog>
            <v-dialog v-model="deux" persistent transition="fade-transition" class="second" @update:model-value="(v) => noter(v)">
                <div><button id="ok" @click="deux = false">Ok</button></div>
            </v-dialog>
            <button id="dehors">Dehors</button>
         </div>`,
        { un: false, deux: false, journal: [] },
        [
            (find) => find('#ouvrir').focus(),
            (find) => find('#ouvrir').click(),
            (find) => find('#fin').focus(),
            () => keydown(focused(), 'Tab'),
            () => keydown(focused(), 'Tab', { shiftKey: true }),
            (find) => find('#dehors').focus(),
            (find) => find('#suite').click(),
            () => keydown(document.body, 'Escape'),
            (find) => click(find('.second .v-overlay__scrim')),
            (find) => find('#ok').focus(),
            () => keydown(focused(), 'Tab'),
            (find) => find('#ok').click(),
            () => keydown(document.body, 'Escape'),
            (find) => find('#ouvrir').click(),
            (find) => click(find('.v-overlay__scrim')),
            (find) => find('#ouvrir').click(),
            (find) => find('#fin').click()
        ],
        MENU_DELAY + 40
    ],
    [
        'menu dans un dialogue : Échap ferme le menu, puis le dialogue',
        `<div>
            <v-dialog v-model="un"><div>
                <v-menu v-model="deux"><template #activator="{ props }"><button id="menu" v-bind="props">Menu</button></template>
                    <v-list><v-list-item id="choix" title="Choix" /></v-list>
                </v-menu>
            </div></v-dialog>
            <v-tooltip activator="#ouvrir" text="Aide" /><button id="ouvrir" @click="un = true">Ouvrir</button>
         </div>`,
        { un: false, deux: false, journal: [] },
        [
            (find) => find('#ouvrir').click(),
            (find) => find('#menu').click(),
            (find) => find('#choix').focus(),
            () => keydown(focused(), 'Escape'),
            () => keydown(focused(), 'Escape')
        ],
        MENU_DELAY + 40
    ],
    [
        'infobulle : survol, délais, focus, contenu interactif',
        `<div>
            <v-tooltip open-delay="60" close-delay="30" text="Aide" @update:model-value="(v) => noter(v)">
                <template #activator="{ props }"><button id="a" v-bind="props">A</button></template>
            </v-tooltip>
            <span id="b">B<v-tooltip v-model="visible" activator="parent" interactive location="top"><a id="lien" href="#x">Lien</a></v-tooltip></span>
            <v-tooltip open-on-focus :open-on-hover="false" text="Focus"><template #activator="{ props }"><button id="c" v-bind="props">C</button></template></v-tooltip>
         </div>`,
        { visible: false, journal: [] },
        [
            (find) => pointer(find('#a'), 'mouseenter'),
            (find) => pointer(find('#a'), 'mouseleave'),
            (find) => pointer(find('#b'), 'mouseenter'),
            (find) => {
                pointer(find('#b'), 'mouseleave');
                pointer(find('#lien').closest<HTMLElement>('.v-overlay__content')!, 'mouseenter');
            },
            () => keydown(document.body, 'Escape'),
            (find) => find('#c').focus(),
            (find) => find('#c').blur()
        ],
        MENU_DELAY + 80
    ],
    [
        'panneau du bas : ouverture, Échap, clic sur le voile',
        `<div>
            <button id="ouvrir" @click="ouvert = true">Ouvrir</button>
            <v-bottom-sheet v-model="ouvert" aria-label="Actions"><button id="action" @click="noter('action')">Action</button></v-bottom-sheet>
         </div>`,
        { ouvert: false, journal: [] },
        [
            (find) => find('#ouvrir').click(),
            (find) => find('#action').click(),
            () => keydown(document.body, 'Escape'),
            (find) => find('#ouvrir').click(),
            (find) => click(find('.v-overlay__scrim'))
        ],
        MENU_DELAY + 40
    ],
    [
        'surcouche contenue dans une zone qui défile',
        `<div id="zone" style="overflow-y: auto; position: relative">
            <button id="basculer" @click="ouvert = !ouvert">Basculer</button>
            <v-overlay v-model="ouvert" contained scroll-strategy="block" scrim="surface" @click:outside="noter('dehors')">Dedans</v-overlay>
            <v-overlay v-model="autre" activator="#basculer" :open-on-click="false" location-strategy="connected" scroll-strategy="close">Autre</v-overlay>
         </div>`,
        { ouvert: false, autre: false, journal: [] },
        [
            (find) => (find('#zone').scrollTop = 40),
            (find) => find('#basculer').click(),
            (find) => find('#basculer').click(),
            (_find, page) => ((page as unknown as { autre: boolean }).autre = true),
            (find) => find('#zone').dispatchEvent(new Event('scroll')),
            (_find, page) => ((page as unknown as { autre: boolean }).autre = true),
            () => document.dispatchEvent(new Event('scroll'))
        ],
        MENU_DELAY
    ]
];

describe('surcouches maison (phase 5) : mêmes rendus et mêmes comportements que Vuetify', () => {
    it.each(CASES)('%s', async (_name, template, data = {}) => {
        await expectSameHtml(template, data);
    });

    it.each(JOURNEYS)(
        'parcours identique — %s',
        async (_name, template, data, steps, delay) => {
            // Zones qui défilent : plus hautes dedans que dehors, sinon rien n'est à bloquer.
            vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(2000);
            vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(500);
            await expectSameJourney(template, data, steps, delay);
        },
        JOURNEY_TIMEOUT
    );
});

/** Retour arrière (navigateur, téléphone) : ferme la surcouche du dessus et reste sur la page. */
describe('retour arrière', () => {
    let router: Router;
    const plugins = () => {
        const page = { template: '<i>page</i>' };
        router = createRouter({
            history: createMemoryHistory(),
            routes: ['/', '/a', '/b'].map((path) => ({ path, component: page }))
        });
        return [router];
    };
    const go = (path: string) => router.push(path);
    const back: Step = async () => {
        window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
        router.back();
        await new Promise((resolve) => setTimeout(resolve, 30));
    };
    it.each<Journey>([
        [
            'dialogue, puis menu par-dessus, puis page',
            `<div>
                <p id="chemin">{{ $route.path }}</p>
                <v-dialog v-model="un"><div>
                    <v-menu v-model="deux" activator="#ancre"><b>Menu</b></v-menu><button id="ancre">Ancre</button>
                </div></v-dialog>
                <v-tooltip :model-value="true" text="Aide" /><v-overlay v-model="trois" :close-on-back="false" />
             </div>`,
            { un: false, deux: false, trois: false, journal: [] },
            [
                () => go('/a'),
                () => go('/b'),
                (_find, page) => ((page as unknown as { un: boolean }).un = true),
                (find) => find('#ancre').click(),
                back,
                back,
                (_find, page) => ((page as unknown as { trois: boolean }).trois = true),
                back,
                () => go('/')
            ],
            MENU_DELAY + 40
        ],
        [
            'dialogue qui refuse de se fermer',
            `<div><p>{{ $route.path }}</p><v-dialog v-model="un" persistent>Un</v-dialog></div>`,
            { un: false, journal: [] },
            [() => go('/a'), (_find, page) => ((page as unknown as { un: boolean }).un = true), back, back],
            MENU_DELAY + 40
        ]
    ])(
        '%s',
        async (_name, template, data, steps, delay) => {
            await expectSameJourney(template, data, steps, delay, plugins);
        },
        JOURNEY_TIMEOUT
    );
});
