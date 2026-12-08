/**
 * Recherche dans le contenu des fichiers (lot 4, phase 7, décision D2) : le texte lu sur l'appareil est gardé
 * seulement sur l'appareil, par compte. Il suit le fichier : effacé avec lui, compris dans l'export de compte,
 * chiffré par le Coffre quand le fichier l'est (illisible, donc introuvable, Coffre fermé). Jamais envoyé.
 */
import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { loadReadableFile } from '@/features/files/content';
import type { FileDto } from '@/features/files/types';
import { foldSearchText } from '@/utils/helpers/text-search';
import type { DocumentKind } from '@/features/ocr/classify';
import type { AnalyzeOptions, FileAnalysis } from '@/features/files/content-index/analyze';
import {
    clearIndexRecords,
    deleteIndexRecords,
    fileIndexKey,
    loadIndexRecords,
    saveIndexRecord,
    type FileIndexRecord
} from '@/features/files/content-index/index-db';

/** Entrée lisible de l'index. */
export interface FileIndexEntry {
    kind: DocumentKind | null;
    text: string;
    unread: boolean;
    family: boolean;
}

/** Entrée en mémoire, avec son texte déjà replié pour la recherche (calculé une fois). */
type MemoryEntry = FileIndexEntry & { folded: string };

function withFolded(entry: FileIndexEntry): MemoryEntry {
    return { ...entry, folded: foldSearchText(entry.text) };
}

export type IndexingProgress = { done: number; total: number };

function loadAnalyzer() {
    return import('@/features/files/content-index/analyze');
}

export const useFileContentIndexStore = defineStore('fileContentIndex', () => {
    const entries = shallowRef(new Map<string, MemoryEntry>());
    /** Entrées du Coffre gardées mais illisibles ici (Coffre fermé) : déjà indexées, pas à relire. */
    const locked = shallowRef(new Set<string>());
    const loadedFor = ref<string | null>(null);
    const progress = ref<IndexingProgress | null>(null);
    let controller: AbortController | null = null;

    function userId(): string | null {
        return useAuthStore().user?.userPublicId ?? null;
    }

    async function openRecord(record: FileIndexRecord): Promise<FileIndexEntry | null> {
        if (!record.sealed) return { kind: record.kind, text: record.payload, unread: record.unread, family: record.family };
        const plain = await useVaultStore().openLocalText(record.publicId, record.payload);
        if (plain == null) return null;
        try {
            const { kind, text } = JSON.parse(plain) as { kind: DocumentKind | null; text: string };
            return { kind, text, unread: record.unread, family: record.family };
        } catch {
            return null;
        }
    }

    /** Charge l'index du compte ; `force` le relit (Coffre ouvert entre-temps). */
    async function load(force = false): Promise<void> {
        const user = userId();
        if (!user || (loadedFor.value === user && !force)) return;
        const next = new Map<string, MemoryEntry>();
        const closed = new Set<string>();
        for (const record of await loadIndexRecords(user)) {
            const entry = await openRecord(record);
            if (entry) next.set(record.publicId, withFolded(entry));
            else closed.add(record.publicId);
        }
        entries.value = next;
        locked.value = closed;
        loadedFor.value = user;
    }

    function isIndexed(publicId: string): boolean {
        return entries.value.has(publicId) || locked.value.has(publicId);
    }

    function entryOf(publicId: string): FileIndexEntry | null {
        return entries.value.get(publicId) ?? null;
    }

    /** Texte replié du document pour `matchesFileSearch`, ou `null` s'il n'est pas indexé ici. */
    function foldedTextOf(publicId: string): string | null {
        return entries.value.get(publicId)?.folded || null;
    }

    /**
     * Garde l'analyse d'un fichier. Fichier du Coffre : texte et type chiffrés ensemble ; Coffre fermé, rien n'est
     * gardé.
     * @returns Vrai si l'entrée est gardée.
     */
    async function put(file: FileDto, analysis: FileAnalysis): Promise<boolean> {
        const user = userId();
        if (!user) return false;
        const entry: FileIndexEntry = {
            kind: analysis.guess?.kind ?? null,
            text: analysis.text,
            unread: analysis.unread,
            family: file.isFamily === true
        };
        let payload = entry.text;
        if (file.encrypted) {
            const sealed = await useVaultStore().sealLocalText(file.publicId, JSON.stringify({ kind: entry.kind, text: entry.text }));
            if (sealed == null) return false;
            payload = sealed;
        }
        await saveIndexRecord({
            id: fileIndexKey(user, file.publicId),
            userPublicId: user,
            publicId: file.publicId,
            family: entry.family,
            kind: file.encrypted ? null : entry.kind,
            payload,
            sealed: file.encrypted === true,
            unread: entry.unread,
            indexedAt: new Date().toISOString()
        });
        const next = new Map(entries.value);
        next.set(file.publicId, withFolded(entry));
        entries.value = next;
        if (locked.value.has(file.publicId)) {
            const closed = new Set(locked.value);
            closed.delete(file.publicId);
            locked.value = closed;
        }
        return true;
    }

    /** Analyse un contenu lisible et garde le résultat. */
    async function analyze(file: FileDto, blob: Blob, options: AnalyzeOptions): Promise<FileAnalysis> {
        const { analyzeFile } = await loadAnalyzer();
        const analysis = await analyzeFile(blob, options);
        await put(file, analysis);
        return analysis;
    }

    function forgetLocal(publicIds: readonly string[]) {
        const next = new Map(entries.value);
        const closed = new Set(locked.value);
        publicIds.forEach((publicId) => {
            next.delete(publicId);
            closed.delete(publicId);
        });
        entries.value = next;
        locked.value = closed;
    }

    /** Efface l'entrée d'un fichier supprimé. */
    async function remove(publicId: string): Promise<void> {
        const user = userId();
        forgetLocal([publicId]);
        if (user) await deleteIndexRecords([fileIndexKey(user, publicId)]);
    }

    /**
     * Efface les entrées des fichiers disparus d'un dossier (supprimés ailleurs). À n'appeler qu'avec la liste
     * complète du dossier.
     * @param known Identifiants des fichiers actifs du dossier.
     * @param family Dossier du foyer ou fichiers personnels.
     */
    async function prune(known: ReadonlySet<string>, family: boolean): Promise<void> {
        const user = userId();
        if (!user) return;
        const gone = (await loadIndexRecords(user)).filter((record) => record.family === family && !known.has(record.publicId));
        if (!gone.length) return;
        forgetLocal(gone.map((record) => record.publicId));
        await deleteIndexRecords(gone.map((record) => record.id));
    }

    /** Scan ou photo indexé sans texte : à lire par OCR. */
    function isUnread(publicId: string): boolean {
        return entries.value.get(publicId)?.unread === true;
    }

    /**
     * Prépare la recherche dans les fichiers pas encore lus : un à un, couche texte seulement (pas d'OCR), annulable.
     * Un fichier illisible ici (Coffre fermé, contenu sur un autre poste) est passé.
     * @returns Nombre de fichiers ajoutés à l'index.
     */
    async function indexMissing(files: readonly FileDto[], locale: string): Promise<number> {
        if (progress.value) return 0;
        await load();
        return run(
            files.filter((file) => !isIndexed(file.publicId)),
            { locale, ocr: false }
        );
    }

    /**
     * Lit par OCR les scans et photos déjà indexés sans texte, un à un et annulable (moteur chargé une fois). Plus
     * lent que la couche texte : seulement sur demande.
     * @returns Nombre de fichiers relus.
     */
    async function readUnread(files: readonly FileDto[], locale: string): Promise<number> {
        if (progress.value) return 0;
        await load();
        return run(
            files.filter((file) => isUnread(file.publicId)),
            { locale, ocr: true }
        );
    }

    async function run(todo: readonly FileDto[], options: Omit<AnalyzeOptions, 'signal'>): Promise<number> {
        const current = (controller = new AbortController());
        progress.value = { done: 0, total: todo.length };
        let added = 0;
        let done = 0;
        try {
            for (const file of todo) {
                if (current.signal.aborted) break;
                try {
                    const blob = await loadReadableFile(file.publicId, { keep: false });
                    if (current.signal.aborted) break;
                    await analyze(file, blob, { ...options, signal: current.signal });
                    added += 1;
                } catch {
                    // fichier passé : il sera repris au prochain passage
                }
                done += 1;
                progress.value = { done, total: todo.length };
            }
        } finally {
            if (controller === current) controller = null;
            progress.value = null;
        }
        return added;
    }

    function cancelIndexing() {
        controller?.abort();
    }

    /** Entrées lisibles, pour l'export de compte. */
    async function readableEntries(): Promise<({ publicId: string } & FileIndexEntry)[]> {
        await load(true);
        return [...entries.value].map(([publicId, { kind, text, unread, family }]) => ({ publicId, kind, text, unread, family }));
    }

    /** Efface tout l'index de l'appareil. */
    async function clear(): Promise<void> {
        cancelIndexing();
        entries.value = new Map();
        locked.value = new Set();
        loadedFor.value = null;
        await clearIndexRecords();
    }

    return {
        entries,
        progress,
        load,
        isIndexed,
        entryOf,
        foldedTextOf,
        put,
        analyze,
        remove,
        prune,
        isUnread,
        indexMissing,
        readUnread,
        cancelIndexing,
        readableEntries,
        clear
    };
});
