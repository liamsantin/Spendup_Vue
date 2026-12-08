/**
 * Index de recherche des fichiers, gardé seulement sur l'appareil (lot 4, décision D2) : IndexedDB, jamais
 * `localStorage`, jamais envoyé. Démo, tests ou navigation privée stricte : repli en mémoire (le temps de l'onglet).
 */
import type { DocumentKind } from '@/features/ocr/classify';
import { isDemoSession } from '@/features/demo/session';

const DB_NAME = 'spendup-file-index';
const DB_VERSION = 1;
const STORE_NAME = 'entries';

export interface FileIndexRecord {
    /** Clé : `<utilisateur>:<fichier>` (deux comptes sur un même appareil ne se voient pas). */
    id: string;
    userPublicId: string;
    publicId: string;
    /** Fichier du dossier du foyer (élagage par dossier). */
    family: boolean;
    /** Type reconnu ; toujours `null` pour un fichier du Coffre (le type est dans `payload`, chiffré). */
    kind: DocumentKind | null;
    /** Texte du document ; pour un fichier du Coffre, `{ kind, text }` chiffré (`sealed`). */
    payload: string;
    sealed: boolean;
    /** Une page (scan, photo) n'a pas été lue : le texte est partiel ou vide. */
    unread: boolean;
    indexedAt: string;
}

const memory = new Map<string, FileIndexRecord>();

function hasIndexedDb(): boolean {
    // Démo : rien n'est écrit sur l'appareil.
    if (isDemoSession()) return false;
    return typeof indexedDB !== 'undefined' && indexedDB != null;
}

function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('IndexedDB indisponible.'));
        request.onblocked = () => reject(new Error('IndexedDB bloquée.'));
    });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await openDb();
    return new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const request = work(tx.objectStore(STORE_NAME));
        tx.oncomplete = () => {
            db.close();
            resolve(request.result);
        };
        tx.onerror = tx.onabort = () => {
            db.close();
            reject(tx.error ?? new Error('Transaction IndexedDB en échec.'));
        };
    });
}

export function fileIndexKey(userPublicId: string, publicId: string): string {
    return `${userPublicId}:${publicId}`;
}

/** Entrées de l'utilisateur. */
export async function loadIndexRecords(userPublicId: string): Promise<FileIndexRecord[]> {
    if (!hasIndexedDb()) return [...memory.values()].filter((record) => record.userPublicId === userPublicId);
    try {
        const all = await run('readonly', (store) => store.getAll() as IDBRequest<FileIndexRecord[]>);
        return all.filter((record) => record.userPublicId === userPublicId);
    } catch {
        return [];
    }
}

export async function saveIndexRecord(record: FileIndexRecord): Promise<void> {
    if (!hasIndexedDb()) {
        memory.set(record.id, record);
        return;
    }
    await run('readwrite', (store) => store.put(record));
}

export async function deleteIndexRecords(ids: readonly string[]): Promise<void> {
    if (!ids.length) return;
    if (!hasIndexedDb()) {
        ids.forEach((id) => memory.delete(id));
        return;
    }
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        ids.forEach((id) => store.delete(id));
        tx.oncomplete = () => {
            db.close();
            resolve();
        };
        tx.onerror = tx.onabort = () => {
            db.close();
            reject(tx.error ?? new Error('Transaction IndexedDB en échec.'));
        };
    });
}

/** Efface tout l'index de l'appareil, tous comptes confondus (mémoire comprise). */
export async function clearIndexRecords(): Promise<void> {
    memory.clear();
    if (!hasIndexedDb()) return;
    await run('readwrite', (store) => store.clear()).catch(() => undefined);
}
