import type { ObjectDirective } from 'vue';

/**
 * Gestes tactiles (sortie de Vuetify, phase 6) : reprise de la directive `v-touch` et de `useVelocity` de Vuetify 3.12.8
 * (licence MIT) — glisser d'un panneau à l'autre, tirer le tiroir de navigation.
 */
export interface TouchHandlers {
    left?: () => void;
    right?: () => void;
    up?: () => void;
    down?: () => void;
    start?: (gesture: { originalEvent: TouchEvent }) => void;
    move?: (gesture: { originalEvent: TouchEvent }) => void;
    end?: (gesture: { originalEvent: TouchEvent }) => void;
}

const DIRECTION_RATIO = 0.5;
const MIN_DISTANCE = 16;
const EVENTS = ['touchstart', 'touchend', 'touchmove'] as const;
type Listeners = Record<(typeof EVENTS)[number], (e: TouchEvent) => void>;

const listenersOf = new WeakMap<HTMLElement, Listeners>();

function createListeners(handlers: TouchHandlers): Listeners {
    let startX = 0;
    let startY = 0;
    return {
        touchstart(e) {
            const touch = e.changedTouches[0]!;
            startX = touch.clientX;
            startY = touch.clientY;
            handlers.start?.({ originalEvent: e });
        },
        touchmove(e) {
            handlers.move?.({ originalEvent: e });
        },
        touchend(e) {
            const touch = e.changedTouches[0]!;
            handlers.end?.({ originalEvent: e });
            const dx = touch.clientX - startX;
            const dy = touch.clientY - startY;
            if (Math.abs(dy) < DIRECTION_RATIO * Math.abs(dx)) {
                if (dx < -MIN_DISTANCE) handlers.left?.();
                if (dx > MIN_DISTANCE) handlers.right?.();
            }
            if (Math.abs(dx) < DIRECTION_RATIO * Math.abs(dy)) {
                if (dy < -MIN_DISTANCE) handlers.up?.();
                if (dy > MIN_DISTANCE) handlers.down?.();
            }
        }
    };
}

/** Écouteurs posés au montage, comme Vuetify : `false` ou une valeur absente ne réagit à aucun geste. */
export const vTouch: ObjectDirective<HTMLElement, TouchHandlers | false | undefined> = {
    mounted(el, { value }) {
        const listeners = createListeners(value || {});
        listenersOf.set(el, listeners);
        EVENTS.forEach((name) => el.addEventListener(name, listeners[name], { passive: true }));
    },
    unmounted(el) {
        const listeners = listenersOf.get(el);
        if (!listeners) return;
        EVENTS.forEach((name) => el.removeEventListener(name, listeners[name]));
        listenersOf.delete(el);
    }
};

// --- Vitesse du doigt -------------------------------------------------------------------------------------------------

/** Durée prise en compte avant le lâcher (ms). */
const HORIZON = 100;
/** Mesures gardées par doigt. */
const HISTORY = 20;

interface Sample {
    t: number;
    d: number;
}

function kineticEnergyToVelocity(work: number): number {
    return (work < 0 ? -1 : 1) * Math.sqrt(Math.abs(work)) * 1.41421356237;
}

/** Vitesse (px/s) à partir des mesures, de la plus récente à la plus ancienne (`VelocityTracker` d'Android). */
export function calculateImpulseVelocity(samples: Sample[]): number {
    if (samples.length < 2) return 0;
    if (samples.length === 2) {
        const [last, first] = samples as [Sample, Sample];
        return last.t === first.t ? 0 : (last.d - first.d) / (last.t - first.t);
    }
    let work = 0;
    for (let i = samples.length - 1; i > 0; i--) {
        const older = samples[i]!;
        const newer = samples[i - 1]!;
        if (older.t === newer.t) continue;
        const previous = kineticEnergyToVelocity(work);
        const current = (older.d - newer.d) / (older.t - newer.t);
        work += (current - previous) * Math.abs(current);
        if (i === samples.length - 1) work *= 0.5;
    }
    return kineticEnergyToVelocity(work) * 1000;
}

export type TouchDirection = 'left' | 'right' | 'up' | 'down';

export function useVelocity() {
    const touches = new Map<number, [time: number, touch: Touch][]>();
    function addMovement(e: TouchEvent): void {
        Array.from(e.changedTouches).forEach((touch) => {
            const samples = touches.get(touch.identifier) ?? [];
            samples.push([e.timeStamp, touch]);
            if (samples.length > HISTORY) samples.shift();
            touches.set(touch.identifier, samples);
        });
    }
    function endTouch(e: TouchEvent): void {
        Array.from(e.changedTouches).forEach((touch) => touches.delete(touch.identifier));
    }
    function getVelocity(id: number): { x: number; y: number; direction: TouchDirection } {
        const samples = [...(touches.get(id) ?? [])].reverse();
        const newest = samples[0]?.[0] ?? 0;
        const recent = samples.filter(([time]) => newest - time <= HORIZON);
        const x = calculateImpulseVelocity(recent.map(([t, touch]) => ({ t, d: touch.clientX })));
        const y = calculateImpulseVelocity(recent.map(([t, touch]) => ({ t, d: touch.clientY })));
        const direction = Math.abs(x) > Math.abs(y) ? (x >= 0 ? 'right' : 'left') : y >= 0 ? 'down' : 'up';
        return { x, y, direction };
    }
    return { addMovement, endTouch, getVelocity };
}
