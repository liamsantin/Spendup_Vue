import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RgbaImage } from '@/features/ocr/capture/warp';

const canvas = vi.hoisted(() => ({ image: null as RgbaImage | null, encoded: 0 }));

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key) })
}));
vi.mock('@/features/ocr/capture/canvas', () => ({
    rgbaOfFile: async () => canvas.image,
    rgbaOf: () => canvas.image,
    drawRgba: () => undefined,
    encodeJpeg: async (image: RgbaImage) => ({
        jpeg: new Uint8Array([0xff, 0xd8, ++canvas.encoded, 0xff, 0xd9]),
        width: image.width,
        height: image.height
    })
}));

import DocumentCapture from '@/features/ocr/components/DocumentCapture.vue';

/** Photo 400 × 300 : fond sombre, feuille claire de (80, 40) à (320, 260). */
function photoWithPage(): RgbaImage {
    const width = 400;
    const height = 300;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const value = x >= 80 && x < 320 && y >= 40 && y < 260 ? 235 : 50;
            data.set([value, value, value, 255], (y * width + x) * 4);
        }
    return { width, height, data };
}

const stubs = { AppModalBase: { template: '<div><slot /><slot name="footer" :close="() => {}" /></div>' } };

async function choosePhoto(wrapper: ReturnType<typeof mount>) {
    const input = wrapper.find('input[type="file"]');
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })], configurable: true });
    await input.trigger('change');
    await flushPromises();
}

describe('prise de vue guidée : composant (lot 4, phase 8)', () => {
    beforeEach(() => {
        canvas.image = photoWithPage();
        canvas.encoded = 0;
    });

    it('sans caméra : photo choisie, coins repérés sur la feuille, une page rendue en JPEG', async () => {
        const wrapper = mount(DocumentCapture, { global: { stubs } });
        await wrapper.find('button.su-link').trigger('click');
        await flushPromises();
        expect(wrapper.text()).toContain('ocr.capture.noCamera');

        await choosePhoto(wrapper);
        const handles = wrapper.findAll('circle');
        expect(handles).toHaveLength(4);
        const corners = handles.map((h) => [Number(h.attributes('cx')), Number(h.attributes('cy'))]);
        expect(corners[0][0]).toBeGreaterThan(70);
        expect(corners[0][0]).toBeLessThan(90);
        expect(corners[2][1]).toBeGreaterThan(250);

        const finish = () => wrapper.findAll('button').find((b) => b.text().startsWith('ocr.capture.finish'))!;
        expect(finish().attributes('disabled')).toBeDefined();
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'ocr.capture.addPage')!
            .trigger('click');
        await flushPromises();
        expect(wrapper.findAll('.document-capture__page')).toHaveLength(1);
        expect(wrapper.find('circle').exists()).toBe(false);

        await finish().trigger('click');
        const [[file]] = wrapper.emitted('pick') as [[File]];
        expect(file.name).toBe('ocr.capture.fileName.jpg');
        expect(file.type).toBe('image/jpeg');
        wrapper.unmount();
    });

    it('plusieurs pages : un PDF ; une page retirée n’y est plus ; coin déplacé au clavier', async () => {
        const wrapper = mount(DocumentCapture, { global: { stubs } });
        await wrapper.find('button.su-link').trigger('click');
        await flushPromises();
        const addPage = async () => {
            await choosePhoto(wrapper);
            await wrapper
                .findAll('button')
                .find((b) => b.text() === 'ocr.capture.addPage')!
                .trigger('click');
            await flushPromises();
        };
        await addPage();
        await addPage();
        await addPage();
        await wrapper.findAll('.document-capture__page button')[1].trigger('click');
        expect(wrapper.findAll('.document-capture__page')).toHaveLength(2);

        await choosePhoto(wrapper);
        const before = Number(wrapper.find('circle').attributes('cx'));
        await wrapper.find('circle').trigger('keydown', { key: 'ArrowRight' });
        expect(Number(wrapper.find('circle').attributes('cx'))).toBeCloseTo(before + 4, 5);
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'ocr.capture.retake')!
            .trigger('click');

        await wrapper
            .findAll('button')
            .find((b) => b.text().startsWith('ocr.capture.finish'))!
            .trigger('click');
        const [[file]] = wrapper.emitted('pick') as [[File]];
        expect(file.name).toBe('ocr.capture.fileName.pdf');
        const text = new TextDecoder('latin1').decode(new Uint8Array(await file.arrayBuffer()));
        expect(text).toContain('/Count 2');
        wrapper.unmount();
    });

    it('photo illisible : message, aucun coin', async () => {
        canvas.image = null;
        const wrapper = mount(DocumentCapture, { global: { stubs } });
        await wrapper.find('button.su-link').trigger('click');
        await choosePhoto(wrapper);
        // rgbaOfFile rend null : detectInImage échoue, la photo est refusée.
        expect(wrapper.find('[role="alert"]').text()).toBe('ocr.capture.unreadable');
        expect(wrapper.find('circle').exists()).toBe(false);
        wrapper.unmount();
    });
});
