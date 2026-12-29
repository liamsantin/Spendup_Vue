import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import type { FileDto } from '@/features/files/types';
import { sha256Hex } from '@/features/files/sync/sync-plan';

/** Copie locale d'un fichier du Coffre ouvert pour le foyer (bug n° 229) : son contenu en ligne a changé, elle doit suivre. */
const disk = vi.hoisted(() => ({ files: new Map<string, Uint8Array<ArrayBuffer>>(), index: '' }));
const changes = vi.hoisted(() => ({ items: [] as unknown[] }));
vi.mock('@/utils/helpers/platform-helpers', async (original) => ({ ...(await original<object>()), isTauri: () => true }));
vi.mock('@/features/auth', () => ({ useAuthStore: () => ({ ensureAccessToken: async () => 'jeton' }) }));
vi.mock('@/features/files/sync/local-store', async (original) => ({
    ...(await original<object>()),
    localStore: {
        bindSession: async () => 'compte',
        getRoot: async () => ({ path: 'C:/docs', configured: false, available: true }),
        readIndex: async () => disk.index,
        writeIndex: async (_account: string, text: string) => void (disk.index = text),
        list: async () => [...disk.files.keys()].map((name) => ({ name, size: 1, modifiedMs: 0 })),
        read: async (_account: string, name: string) => disk.files.get(name),
        write: async (_account: string, name: string, bytes: Uint8Array<ArrayBuffer>) => {
            disk.files.set(name, bytes);
            return { sha256: await sha256Hex(bytes), size: bytes.byteLength };
        },
        remove: async (_account: string, name: string) => void disk.files.delete(name),
        purgeTrash: async () => 0
    }
}));
vi.mock('@/features/files/api', () => ({
    filesApi: {
        changes: async () => ({ items: changes.items, deletedPublicIds: [], serverTime: '2026-12-28T10:00:00Z' }),
        usage: async () => ({ usedBytes: 0, quotaBytes: 1, remainingBytes: 1, isUnlimited: false })
    }
}));

import { useFileSyncStore } from '@/features/files/sync/sync-store';

const bytes = (text: string) => new TextEncoder().encode(text) as Uint8Array<ArrayBuffer>;
async function row(text: string, encrypted: boolean): Promise<FileDto> {
    return {
        publicId: 'bail',
        nameOriginal: 'bail.pdf',
        extension: 'pdf',
        encrypted,
        contentLocation: 'online',
        sha256Hash: await sha256Hex(bytes(text))
    } as FileDto;
}

describe('copie locale d’un fichier ouvert pour le foyer', () => {
    beforeEach(async () => {
        createTestPinia();
        disk.files.clear();
        disk.index = '';
        changes.items = [await row('scellé', true)];
        await useFileSyncStore().start();
        await useFileSyncStore().run();
        await useFileSyncStore().keepDownloaded(await row('scellé', true), new Blob([bytes('scellé')]));
        expect(await (await useFileSyncStore().readLocal('bail'))?.text()).toBe('scellé');
    });

    it('ouvert depuis ce poste : la copie en clair remplace la copie scellée', async () => {
        const sync = useFileSyncStore();
        await sync.replaceLocalCopy(await row('clair', false), new Blob([bytes('clair')]));
        expect(await (await sync.readLocal('bail'))?.text()).toBe('clair');
        expect([...disk.files.values()].map((content) => new TextDecoder().decode(content))).toEqual(['clair']);
    });

    it('ouvert depuis un autre appareil : la copie périmée est retirée, le fichier se télécharge à nouveau', async () => {
        const sync = useFileSyncStore();
        sync.upsertRemote(await row('clair', false));
        expect(await sync.readLocal('bail')).toBeNull();
        expect(disk.files.size).toBe(0);
    });
});
