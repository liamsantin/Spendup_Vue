import type { Ref } from 'vue';

/** Clés d'injection et état partagé entre `AppWindow` et ses panneaux (mêmes clés que Vuetify). */
export const WINDOW_KEY = Symbol.for('vuetify:v-window');
export const WINDOW_GROUP_KEY = Symbol.for('vuetify:v-window-group');

export interface WindowProvide {
    transition: Readonly<Ref<string>>;
    isReversed: Ref<boolean>;
    transitionCount: Ref<number>;
    transitionHeight: Ref<string | undefined>;
    rootRef: Ref<HTMLElement | undefined>;
}
