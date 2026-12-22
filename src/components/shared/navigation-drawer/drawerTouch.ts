import { computed, onBeforeUnmount, onMounted, onScopeDispose, shallowRef, watchEffect, type Ref } from 'vue';
import { clamp, useToggleScope } from '@/components/shared/kit/observers';
import { useVelocity, type TouchDirection } from '@/components/shared/kit/touch';

/**
 * Tiroir de navigation tiré au doigt depuis le bord de l'écran (sortie de Vuetify, phase 6) : reprise de `useTouch` de
 * `VNavigationDrawer` (Vuetify 3.12.8, licence MIT).
 */
type Side = 'left' | 'right' | 'top' | 'bottom';

/** Largeur de la zone sensible au bord de l'écran. */
const TOUCH_ZONE = 25;
const OPENING: Record<Side, TouchDirection> = { left: 'right', right: 'left', top: 'down', bottom: 'up' };

export function useDrawerTouch({
    el,
    isActive,
    isTemporary,
    width,
    touchless,
    position
}: {
    el: Readonly<Ref<HTMLElement | undefined>>;
    isActive: Ref<boolean>;
    isTemporary: Readonly<Ref<boolean>>;
    width: Readonly<Ref<number>>;
    touchless: Readonly<Ref<boolean>>;
    position: Readonly<Ref<string>>;
}) {
    const side = computed(() => position.value as Side);
    const isHorizontal = computed(() => side.value === 'left' || side.value === 'right');
    const { addMovement, endTouch, getVelocity } = useVelocity();
    let maybeDragging = false;
    let start: [x: number, y: number] = [0, 0];
    const isDragging = shallowRef(false);
    const dragProgress = shallowRef(0);
    const offset = shallowRef(0);

    /** Distance entre le doigt et le bord d'où sort le tiroir. */
    function distanceFromEdge(touch: Touch): number {
        const { clientWidth, clientHeight } = document.documentElement;
        return { left: touch.clientX, right: clientWidth - touch.clientX, top: touch.clientY, bottom: clientHeight - touch.clientY }[
            side.value
        ];
    }
    const getOffset = (touch: Touch, active: boolean): number => distanceFromEdge(touch) - (active ? width.value : 0);
    const getProgress = (touch: Touch): number => (distanceFromEdge(touch) - offset.value) / width.value;

    function onTouchstart(e: TouchEvent): void {
        if (touchless.value) return;
        const touch = e.changedTouches[0]!;
        const distance = distanceFromEdge(touch);
        const inElement = isActive.value && distance < width.value;
        if (distance < TOUCH_ZONE || inElement || (isActive.value && isTemporary.value)) {
            start = [touch.clientX, touch.clientY];
            offset.value = getOffset(touch, isActive.value);
            dragProgress.value = clamp(getProgress(touch));
            maybeDragging = offset.value > -20 && offset.value < 80;
            endTouch(e);
            addMovement(e);
        }
    }

    function onTouchmove(e: TouchEvent): void {
        const touch = e.changedTouches[0]!;
        if (maybeDragging) {
            if (!e.cancelable) {
                maybeDragging = false;
                return;
            }
            const dx = Math.abs(touch.clientX - start[0]);
            const dy = Math.abs(touch.clientY - start[1]);
            const [along, across] = isHorizontal.value ? [dx, dy] : [dy, dx];
            if (along > across && along > 3) {
                isDragging.value = true;
                maybeDragging = false;
            } else if (across > 3) {
                maybeDragging = false;
            }
        }
        if (!isDragging.value) return;
        e.preventDefault();
        addMovement(e);
        const progress = getProgress(touch);
        dragProgress.value = clamp(progress);
        if (progress > 1) offset.value = getOffset(touch, true);
        else if (progress < 0) offset.value = getOffset(touch, false);
    }

    function onTouchend(e: TouchEvent): void {
        maybeDragging = false;
        if (!isDragging.value) return;
        addMovement(e);
        isDragging.value = false;
        const velocity = getVelocity(e.changedTouches[0]!.identifier);
        const vx = Math.abs(velocity.x);
        const vy = Math.abs(velocity.y);
        const isFlick = isHorizontal.value ? vx > vy && vx > 400 : vy > vx && vy > 3;
        isActive.value = isFlick ? velocity.direction === OPENING[side.value] : dragProgress.value > 0.5;
    }

    onMounted(() => {
        window.addEventListener('touchstart', onTouchstart, { passive: true });
        window.addEventListener('touchmove', onTouchmove, { passive: false });
        window.addEventListener('touchend', onTouchend, { passive: true });
    });
    onBeforeUnmount(() => {
        window.removeEventListener('touchstart', onTouchstart);
        window.removeEventListener('touchmove', onTouchmove);
        window.removeEventListener('touchend', onTouchend);
    });

    // Pendant le geste, le tiroir suit le doigt ; ses styles d'origine reviennent ensuite.
    useToggleScope(isDragging, () => {
        const transform = el.value?.style.transform ?? null;
        const transition = el.value?.style.transition ?? null;
        watchEffect(() => {
            const shown = dragProgress.value * width.value;
            const isBefore = side.value === 'left' || side.value === 'top';
            const translate = isBefore ? `calc(-100% + ${shown}px)` : `calc(100% - ${shown}px)`;
            el.value?.style.setProperty('transform', `translate${isHorizontal.value ? 'X' : 'Y'}(${translate})`);
            el.value?.style.setProperty('transition', 'none');
        });
        onScopeDispose(() => {
            el.value?.style.setProperty('transform', transform);
            el.value?.style.setProperty('transition', transition);
        });
    });
    return { isDragging, dragProgress };
}
