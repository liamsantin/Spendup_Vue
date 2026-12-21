import type { Directive, DirectiveBinding } from 'vue';
// Feuille de l'onde de Vuetify, chargée comme le faisait sa directive (même place dans la cascade) ; une copie maison
// la remplacera au retrait de Vuetify (phase 7).
import 'vuetify/lib/directives/ripple/VRipple.css';

/**
 * Onde au clic (sortie de Vuetify, phase 3) : reprise de la directive `v-ripple` de Vuetify 3.12.8 (licence MIT),
 * mêmes éléments (`.v-ripple__container`, `.v-ripple__animation`), mêmes calculs et mêmes délais.
 *
 * Écart connu pendant la cohabitation : Vuetify marque l'événement d'un symbole privé pour qu'une seule onde parte
 * quand deux éléments à onde sont imbriqués ; un composant maison dans un composant de Vuetify (ou l'inverse) fait
 * donc partir les deux ondes. Aucun cas de ce genre dans l'application (relevé de la phase 3).
 */

interface RippleState {
    enabled?: boolean;
    centered?: boolean;
    circle?: boolean;
    class?: string;
    touched?: boolean;
    isTouch?: boolean;
    showTimer?: number;
    showTimerCommit?: (() => void) | null;
    keyDownHandler?: (e: KeyboardEvent) => void;
}

type RippleElement = HTMLElement & { _ripple?: RippleState };

export interface RippleDirectiveBinding extends Omit<DirectiveBinding, 'modifiers' | 'value'> {
    value?: boolean | { class?: string; keys?: string[] };
    modifiers: { center?: boolean; circle?: boolean; stop?: boolean };
}

const stopSymbol = Symbol('rippleStop');
const DELAY_RIPPLE = 80;

type RippleEvent = (MouseEvent | TouchEvent | KeyboardEvent) & { [stopSymbol]?: boolean };

function transform(el: HTMLElement, value: string): void {
    el.style.transform = value;
    el.style.webkitTransform = value;
}

function isTouchEvent(e: Event): e is TouchEvent {
    return e.constructor.name === 'TouchEvent';
}

function isKeyboardEvent(e: Event): e is KeyboardEvent {
    return e.constructor.name === 'KeyboardEvent';
}

/** `Box` et `getTargetBox` de Vuetify : rectangle corrigé du zoom CSS de la page. */
function pageFactor(): number {
    const pageScale = (document.body as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
    return 1 + (1 - pageScale) / pageScale;
}

function calculate(e: RippleEvent, el: RippleElement, value: { center?: boolean } = {}) {
    let localX = 0;
    let localY = 0;
    if (!isKeyboardEvent(e)) {
        const rect = el.getBoundingClientRect();
        const factor = pageFactor();
        const target = isTouchEvent(e) ? e.touches[e.touches.length - 1]! : (e as MouseEvent);
        localX = target.clientX * factor - rect.x * factor;
        localY = target.clientY * factor - rect.y * factor;
    }
    let radius = 0;
    let scale = 0.3;
    if (el._ripple?.circle) {
        scale = 0.15;
        radius = el.clientWidth / 2;
        radius = value.center ? radius : radius + Math.sqrt((localX - radius) ** 2 + (localY - radius) ** 2) / 4;
    } else {
        radius = Math.sqrt(el.clientWidth ** 2 + el.clientHeight ** 2) / 2;
    }
    const centerX = `${(el.clientWidth - radius * 2) / 2}px`;
    const centerY = `${(el.clientHeight - radius * 2) / 2}px`;
    const x = value.center ? centerX : `${localX - radius}px`;
    const y = value.center ? centerY : `${localY - radius}px`;
    return { radius, scale, x, y, centerX, centerY };
}

const ripples = {
    show(e: RippleEvent, el: RippleElement, value: { center?: boolean; class?: string } = {}) {
        if (!el?._ripple?.enabled) return;
        const container = document.createElement('span');
        const animation = document.createElement('span');
        container.appendChild(animation);
        container.className = 'v-ripple__container';
        if (value.class) container.className += ` ${value.class}`;
        const { radius, scale, x, y, centerX, centerY } = calculate(e, el, value);
        const size = `${radius * 2}px`;
        animation.className = 'v-ripple__animation';
        animation.style.width = size;
        animation.style.height = size;
        el.appendChild(container);
        const computed = window.getComputedStyle(el);
        if (computed && computed.position === 'static') {
            el.style.position = 'relative';
            el.dataset.previousPosition = 'static';
        }
        animation.classList.add('v-ripple__animation--enter');
        animation.classList.add('v-ripple__animation--visible');
        transform(animation, `translate(${x}, ${y}) scale3d(${scale},${scale},${scale})`);
        animation.dataset.activated = String(performance.now());
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                animation.classList.remove('v-ripple__animation--enter');
                animation.classList.add('v-ripple__animation--in');
                transform(animation, `translate(${centerX}, ${centerY}) scale3d(1,1,1)`);
            });
        });
    },

    hide(el: RippleElement | null) {
        if (!el?._ripple?.enabled) return;
        const list = el.getElementsByClassName('v-ripple__animation');
        if (list.length === 0) return;
        // `findLast` de Vuetify (la cible ES de l'application ne l'a pas) : dernière onde pas encore en retrait.
        const ripples = Array.from(list) as HTMLElement[];
        let animation: HTMLElement | undefined;
        for (let i = ripples.length - 1; i >= 0 && !animation; i--) if (!ripples[i]!.dataset.isHiding) animation = ripples[i];
        if (!animation) return;
        animation.dataset.isHiding = 'true';
        const diff = performance.now() - Number(animation.dataset.activated);
        const delay = Math.max(250 - diff, 0);
        setTimeout(() => {
            animation.classList.remove('v-ripple__animation--in');
            animation.classList.add('v-ripple__animation--out');
            setTimeout(() => {
                const remaining = el.getElementsByClassName('v-ripple__animation');
                if (remaining.length === 1 && el.dataset.previousPosition) {
                    el.style.position = el.dataset.previousPosition;
                    delete el.dataset.previousPosition;
                }
                if (animation.parentNode?.parentNode === el) el.removeChild(animation.parentNode);
            }, 300);
        }, delay);
    }
};

function isRippleEnabled(value: unknown): boolean {
    return typeof value === 'undefined' || !!value;
}

function rippleShow(e: RippleEvent): void {
    const value: { center?: boolean; class?: string } = {};
    const element = e.currentTarget as RippleElement | null;
    if (!element?._ripple || element._ripple.touched || e[stopSymbol]) return;
    e[stopSymbol] = true;
    if (isTouchEvent(e)) {
        element._ripple.touched = true;
        element._ripple.isTouch = true;
    } else if (element._ripple.isTouch) {
        return;
    }
    value.center = element._ripple.centered || isKeyboardEvent(e);
    if (element._ripple.class) value.class = element._ripple.class;
    if (isTouchEvent(e)) {
        if (element._ripple.showTimerCommit) return;
        element._ripple.showTimerCommit = () => {
            ripples.show(e, element, value);
        };
        element._ripple.showTimer = window.setTimeout(() => {
            if (element?._ripple?.showTimerCommit) {
                element._ripple.showTimerCommit();
                element._ripple.showTimerCommit = null;
            }
        }, DELAY_RIPPLE);
    } else {
        ripples.show(e, element, value);
    }
}

function rippleStop(e: RippleEvent): void {
    e[stopSymbol] = true;
}

function rippleHide(e: Event): void {
    const element = e.currentTarget as RippleElement | null;
    if (!element?._ripple) return;
    window.clearTimeout(element._ripple.showTimer);
    if (e.type === 'touchend' && element._ripple.showTimerCommit) {
        element._ripple.showTimerCommit();
        element._ripple.showTimerCommit = null;
        element._ripple.showTimer = window.setTimeout(() => {
            rippleHide(e);
        });
        return;
    }
    window.setTimeout(() => {
        if (element._ripple) element._ripple.touched = false;
    });
    ripples.hide(element);
}

function rippleCancelShow(e: Event): void {
    const element = e.currentTarget as RippleElement | null;
    if (!element?._ripple) return;
    if (element._ripple.showTimerCommit) element._ripple.showTimerCommit = null;
    window.clearTimeout(element._ripple.showTimer);
}

let keyboardRipple = false;

function keyboardRippleShow(e: KeyboardEvent, keys: string[]): void {
    if (!keyboardRipple && keys.includes(e.key)) {
        keyboardRipple = true;
        rippleShow(e);
    }
}

function keyboardRippleHide(e: Event): void {
    keyboardRipple = false;
    rippleHide(e);
}

function focusRippleHide(e: Event): void {
    if (keyboardRipple) {
        keyboardRipple = false;
        rippleHide(e);
    }
}

function removeListeners(el: RippleElement): void {
    el.removeEventListener('touchstart', rippleStop as EventListener);
    el.removeEventListener('mousedown', rippleStop as EventListener);
    el.removeEventListener('touchstart', rippleShow as EventListener);
    el.removeEventListener('touchend', rippleHide);
    el.removeEventListener('touchmove', rippleCancelShow);
    el.removeEventListener('touchcancel', rippleHide);
    el.removeEventListener('mousedown', rippleShow as EventListener);
    el.removeEventListener('mouseup', rippleHide);
    el.removeEventListener('mouseleave', rippleHide);
    if (el._ripple?.keyDownHandler) el.removeEventListener('keydown', el._ripple.keyDownHandler as EventListener);
    el.removeEventListener('keyup', keyboardRippleHide);
    el.removeEventListener('blur', focusRippleHide);
    el.removeEventListener('dragstart', rippleHide);
}

function updateRipple(el: RippleElement, binding: RippleDirectiveBinding, wasEnabled: boolean): void {
    const { value, modifiers } = binding;
    const enabled = isRippleEnabled(value);
    if (!enabled) ripples.hide(el);
    el._ripple = el._ripple ?? {};
    el._ripple.enabled = enabled;
    el._ripple.centered = modifiers.center;
    el._ripple.circle = modifiers.circle;
    const bindingValue = value !== null && typeof value === 'object' ? value : {};
    if (bindingValue.class) el._ripple.class = bindingValue.class;
    const allowedKeys = bindingValue.keys ?? ['Enter', 'Space'];
    el._ripple.keyDownHandler = (e: KeyboardEvent) => keyboardRippleShow(e, allowedKeys);
    if (enabled && !wasEnabled) {
        if (modifiers.stop) {
            el.addEventListener('touchstart', rippleStop as EventListener, { passive: true });
            el.addEventListener('mousedown', rippleStop as EventListener);
            return;
        }
        el.addEventListener('touchstart', rippleShow as EventListener, { passive: true });
        el.addEventListener('touchend', rippleHide, { passive: true });
        el.addEventListener('touchmove', rippleCancelShow, { passive: true });
        el.addEventListener('touchcancel', rippleHide);
        el.addEventListener('mousedown', rippleShow as EventListener);
        el.addEventListener('mouseup', rippleHide);
        el.addEventListener('mouseleave', rippleHide);
        el.addEventListener('keydown', el._ripple.keyDownHandler as EventListener);
        el.addEventListener('keyup', keyboardRippleHide);
        el.addEventListener('blur', focusRippleHide);
        el.addEventListener('dragstart', rippleHide, { passive: true });
    } else if (!enabled && wasEnabled) {
        removeListeners(el);
    }
}

export const vRipple: Directive<RippleElement, RippleDirectiveBinding['value']> = {
    mounted(el, binding) {
        updateRipple(el, binding as unknown as RippleDirectiveBinding, false);
    },
    unmounted(el) {
        removeListeners(el);
        delete el._ripple;
    },
    updated(el, binding) {
        if (binding.value === binding.oldValue) return;
        const wasEnabled = isRippleEnabled(binding.oldValue);
        updateRipple(el, binding as unknown as RippleDirectiveBinding, wasEnabled);
    }
};
