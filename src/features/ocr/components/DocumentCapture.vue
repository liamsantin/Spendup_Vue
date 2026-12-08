<script setup lang="ts">
/**
 * Prise de vue guidée (lot 4, phase 8) : caméra avec les bords du document repérés en direct, ou photo choisie ; les
 * coins proposés se déplacent, la page est redressée, plusieurs pages s'ajoutent. Le résultat (photo pour une page,
 * PDF au-delà) est rendu au parent comme un fichier choisi. Tout reste dans l'onglet : rien n'est envoyé ni gardé.
 */
defineOptions({ name: 'DocumentCapture' });

import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import { DETECT_LONG_SIDE, detectInImage, fullQuad, type Point, type Quad } from '@/features/ocr/capture/edges';
import { capturedDocument, type JpegPage } from '@/features/ocr/capture/pdf';
import { warpQuad, type RgbaImage } from '@/features/ocr/capture/warp';
import { drawRgba, encodeJpeg, rgbaOf, rgbaOfFile } from '@/features/ocr/capture/canvas';

const props = defineProps<{ disabled?: boolean }>();
const emit = defineEmits<{ pick: [file: File] }>();

const { t } = useI18n();

/** Intervalle du repérage en direct (ms) : assez vif pour suivre la main, assez lent pour l'appareil. */
const LIVE_DETECT_MS = 400;

interface CapturedPage {
    page: JpegPage;
    url: string;
}

const open = ref(false);
const video = ref<HTMLVideoElement | null>(null);
const preview = ref<HTMLCanvasElement | null>(null);
const overlay = ref<SVGSVGElement | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const stream = shallowRef<MediaStream | null>(null);
const cameraFailed = ref(false);
const videoSize = ref({ width: 0, height: 0 });
const liveQuad = ref<Quad | null>(null);
const shot = shallowRef<RgbaImage | null>(null);
const quad = ref<Quad | null>(null);
const pages = ref<CapturedPage[]>([]);
const busy = ref(false);
const failure = ref('');
const dragging = ref<number | null>(null);
let timer: ReturnType<typeof setInterval> | null = null;

const cameraAvailable = computed(() => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia);
const points = (corners: Quad) => corners.map((p) => `${p.x},${p.y}`).join(' ');
const handleRadius = computed(() => (shot.value ? Math.max(shot.value.width, shot.value.height) / 60 : 0));

function stopCamera() {
    if (timer) clearInterval(timer);
    timer = null;
    stream.value?.getTracks().forEach((track) => track.stop());
    stream.value = null;
    liveQuad.value = null;
}

async function startCamera() {
    if (!cameraAvailable.value || stream.value) return;
    cameraFailed.value = false;
    try {
        stream.value = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } },
            audio: false
        });
        await nextTick();
        if (!video.value || !open.value) return stopCamera();
        video.value.srcObject = stream.value;
        await video.value.play().catch(() => undefined);
        timer = setInterval(detectLive, LIVE_DETECT_MS);
    } catch {
        stopCamera();
        cameraFailed.value = true;
    }
}

function detectLive() {
    const el = video.value;
    if (!el || !el.videoWidth || shot.value) return;
    videoSize.value = { width: el.videoWidth, height: el.videoHeight };
    const frame = rgbaOf(el, el.videoWidth, el.videoHeight, DETECT_LONG_SIDE);
    const found = detectInImage(frame);
    const factor = el.videoWidth / frame.width;
    liveQuad.value = found && (found.map((p) => ({ x: p.x * factor, y: p.y * factor })) as Quad);
}

async function useImage(image: RgbaImage) {
    const corners = detectInImage(image) ?? fullQuad(image.width, image.height);
    shot.value = image;
    quad.value = corners;
    await nextTick();
    if (preview.value) drawRgba(preview.value, image);
}

async function takePhoto() {
    const el = video.value;
    if (!el?.videoWidth) return;
    await useImage(rgbaOf(el, el.videoWidth, el.videoHeight));
}

async function onFilePicked(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    failure.value = '';
    try {
        await useImage(await rgbaOfFile(file));
    } catch {
        failure.value = t('ocr.capture.unreadable');
    }
}

function retake() {
    shot.value = null;
    quad.value = null;
}

function imagePoint(event: PointerEvent): Point | null {
    const svg = overlay.value;
    const image = shot.value;
    if (!svg || !image) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = ((event.clientX - rect.left) / rect.width) * image.width;
    const y = ((event.clientY - rect.top) / rect.height) * image.height;
    return { x: Math.min(image.width, Math.max(0, x)), y: Math.min(image.height, Math.max(0, y)) };
}

function startDrag(index: number, event: PointerEvent) {
    dragging.value = index;
    (event.target as Element).setPointerCapture?.(event.pointerId);
}

function drag(event: PointerEvent) {
    if (dragging.value === null || !quad.value) return;
    const point = imagePoint(event);
    if (!point) return;
    const next = [...quad.value] as Quad;
    next[dragging.value] = point;
    quad.value = next;
}

/** Déplacement au clavier d'un coin (flèches), pour qui n'utilise pas la souris. */
function nudge(index: number, event: KeyboardEvent) {
    const step = (shot.value ? Math.max(shot.value.width, shot.value.height) : 0) / 100;
    const moves: Record<string, Point> = {
        ArrowLeft: { x: -step, y: 0 },
        ArrowRight: { x: step, y: 0 },
        ArrowUp: { x: 0, y: -step },
        ArrowDown: { x: 0, y: step }
    };
    const move = moves[event.key];
    if (!move || !quad.value || !shot.value) return;
    event.preventDefault();
    const next = [...quad.value] as Quad;
    const p = next[index];
    next[index] = { x: Math.min(shot.value.width, Math.max(0, p.x + move.x)), y: Math.min(shot.value.height, Math.max(0, p.y + move.y)) };
    quad.value = next;
}

async function addPage() {
    if (!shot.value || !quad.value) return;
    busy.value = true;
    failure.value = '';
    try {
        const page = await encodeJpeg(warpQuad(shot.value, quad.value));
        pages.value = [
            ...pages.value,
            { page, url: URL.createObjectURL(new Blob([page.jpeg as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' })) }
        ];
        retake();
    } catch {
        failure.value = t('ocr.capture.cropFailed');
    } finally {
        busy.value = false;
    }
}

function removePage(index: number) {
    URL.revokeObjectURL(pages.value[index].url);
    pages.value = pages.value.filter((_, i) => i !== index);
}

function finish() {
    if (!pages.value.length) return;
    const file = capturedDocument(
        pages.value.map((item) => item.page),
        t('ocr.capture.fileName')
    );
    emit('pick', file);
    open.value = false;
}

function reset() {
    stopCamera();
    pages.value.forEach((item) => URL.revokeObjectURL(item.url));
    pages.value = [];
    retake();
    failure.value = '';
    cameraFailed.value = false;
}

watch(open, (value) => {
    if (value) void startCamera();
    else reset();
});

watch(shot, (value) => {
    // La caméra se met en pause pendant le recadrage (mémoire, batterie) et reprend pour la page suivante.
    if (value) stopCamera();
    else if (open.value) void startCamera();
});

onBeforeUnmount(reset);
</script>

<template>
    <button type="button" class="su-link" :disabled="props.disabled" :title="t('ocr.capture.hint')" @click="open = true">
        {{ t('ocr.capture.open') }}
    </button>
    <AppModalBase v-model="open" :title="t('ocr.capture.title')" :max-width="820" scrollable mobile-layout="fullscreen">
        <p class="document-capture__muted">{{ t('ocr.capture.privacy') }}</p>
        <p v-if="failure" class="document-capture__error" role="alert">{{ failure }}</p>

        <div v-if="shot && quad" class="document-capture__frame">
            <canvas ref="preview" class="document-capture__media" />
            <svg
                ref="overlay"
                class="document-capture__overlay"
                :viewBox="`0 0 ${shot.width} ${shot.height}`"
                preserveAspectRatio="none"
                @pointermove="drag"
                @pointerup="dragging = null"
                @pointercancel="dragging = null"
            >
                <polygon :points="points(quad)" class="document-capture__quad" />
                <circle
                    v-for="(corner, index) in quad"
                    :key="index"
                    :cx="corner.x"
                    :cy="corner.y"
                    :r="handleRadius"
                    class="document-capture__handle"
                    tabindex="0"
                    role="slider"
                    :aria-label="t('ocr.capture.corner', { n: index + 1 })"
                    @pointerdown="startDrag(index, $event)"
                    @keydown="nudge(index, $event)"
                />
            </svg>
        </div>
        <div v-else-if="stream" class="document-capture__frame">
            <video ref="video" class="document-capture__media" autoplay muted playsinline />
            <svg
                v-if="liveQuad && videoSize.width"
                class="document-capture__overlay document-capture__overlay--live"
                :viewBox="`0 0 ${videoSize.width} ${videoSize.height}`"
                preserveAspectRatio="none"
            >
                <polygon :points="points(liveQuad)" class="document-capture__quad" />
            </svg>
        </div>
        <p v-else class="document-capture__muted">
            {{ cameraFailed || !cameraAvailable ? t('ocr.capture.noCamera') : t('ocr.capture.starting') }}
        </p>

        <p v-if="shot" class="document-capture__muted">{{ t('ocr.capture.adjust') }}</p>
        <p v-else-if="stream" class="document-capture__muted">{{ liveQuad ? t('ocr.capture.found') : t('ocr.capture.aim') }}</p>

        <div class="document-capture__actions">
            <template v-if="shot">
                <button type="button" class="su-btn su-btn--ink" :disabled="busy" @click="addPage">{{ t('ocr.capture.addPage') }}</button>
                <button type="button" class="su-btn su-btn--ghost" :disabled="busy" @click="retake">{{ t('ocr.capture.retake') }}</button>
            </template>
            <template v-else>
                <button v-if="stream" type="button" class="su-btn su-btn--ink" @click="takePhoto">{{ t('ocr.capture.take') }}</button>
                <button type="button" class="su-btn su-btn--ghost" @click="fileInput?.click()">{{ t('ocr.capture.choose') }}</button>
            </template>
            <input
                ref="fileInput"
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                :aria-label="t('ocr.capture.choose')"
                @change="onFilePicked"
            />
        </div>

        <ul v-if="pages.length" class="document-capture__pages">
            <li v-for="(item, index) in pages" :key="item.url" class="document-capture__page">
                <img :src="item.url" :alt="t('ocr.capture.page', { n: index + 1 })" />
                <button type="button" class="su-link" @click="removePage(index)">{{ t('ocr.capture.remove') }}</button>
            </li>
        </ul>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('ocr.capture.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="!pages.length || busy" @click="finish">
                {{ t('ocr.capture.finish', { n: pages.length }) }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped lang="scss">
.document-capture__frame {
    position: relative;
    margin-bottom: 12px;
    background: #000;
    line-height: 0;
}

.document-capture__media {
    display: block;
    width: 100%;
    height: auto;
    max-height: 60vh;
    object-fit: contain;
}

.document-capture__overlay {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    touch-action: none;
}

.document-capture__overlay--live {
    pointer-events: none;
}

.document-capture__quad {
    fill: color-mix(in srgb, var(--blue) 15%, transparent);
    stroke: var(--blue);
    stroke-width: 2px;
    vector-effect: non-scaling-stroke;
}

.document-capture__handle {
    fill: #fff;
    stroke: var(--blue);
    stroke-width: 2px;
    vector-effect: non-scaling-stroke;
    cursor: grab;
}

.document-capture__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
}

.document-capture__pages {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    padding: 0;
    margin: 0;
    list-style: none;
}

.document-capture__page {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;

    img {
        width: 96px;
        height: auto;
        border: 1px solid var(--line);
    }
}

.document-capture__muted {
    color: var(--gray);
    margin: 0 0 12px;
}

.document-capture__error {
    color: var(--danger);
    margin: 0 0 12px;
}
</style>
