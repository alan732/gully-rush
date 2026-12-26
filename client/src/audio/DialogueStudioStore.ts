import type { AudioEventId } from '@gully-rush/shared';

export interface CustomVoiceClipRecord {
  id: string;
  name: string;
  event: AudioEventId;
  enabled: boolean;
  durationSec: number;
  sizeBytes: number;
  mimeType: string;
  createdAt: number;
  audioData: ArrayBuffer;
  sharedApproved: boolean; // always false locally unless server-approved pack
}

export const DIALOGUE_STUDIO_LIMITS = {
  MAX_DURATION_SEC: 6.0,
  MAX_FILE_BYTES: 5 * 1024 * 1024,
  ALLOWED_MIMES: new Set(['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/mpeg', 'audio/mp3']),
  ALLOWED_EXTS: ['.wav', '.mp3'],
};

const DB_NAME = 'gully_rush_dialogue_studio';
const DB_VERSION = 1;
const STORE_NAME = 'custom_clips';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class DialogueStudioStore {
  async listAll(): Promise<CustomVoiceClipRecord[]> {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => resolve((req.result as CustomVoiceClipRecord[]) ?? []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async save(record: CustomVoiceClipRecord): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async remove(id: string): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async clearAll(): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async validateAndImportFile(
    file: File,
    event: AudioEventId,
    ctx: AudioContext
  ): Promise<{ ok: true; record: CustomVoiceClipRecord } | { ok: false; error: string }> {
    const lowerName = file.name.toLowerCase();
    const hasExt = DIALOGUE_STUDIO_LIMITS.ALLOWED_EXTS.some((ext) => lowerName.endsWith(ext));
    const mimeOk = !file.type || DIALOGUE_STUDIO_LIMITS.ALLOWED_MIMES.has(file.type.toLowerCase());
    if (!hasExt || !mimeOk) {
      return { ok: false, error: 'Upload failed. Only WAV and MP3 audio files are supported.' };
    }
    if (file.size === 0 || file.size > DIALOGUE_STUDIO_LIMITS.MAX_FILE_BYTES) {
      return { ok: false, error: 'Upload failed. File size must be between 1 KB and 5 MB.' };
    }

    const rawBuffer = await file.arrayBuffer();
    // Verify basic magic header (RIFF for WAV, ID3 or 0xFFEx/Fx for MP3)
    const header = new Uint8Array(rawBuffer.slice(0, 4));
    const isWav = header[0] === 0x52 && header[1] === 0x49 && header[2] === 0x46 && header[3] === 0x46;
    const isMp3 =
      (header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33) ||
      (header[0] === 0xff && (header[1] & 0xe0) === 0xe0);
    if (!isWav && !isMp3) {
      return { ok: false, error: 'Upload failed. File content is not a valid WAV or MP3 recording.' };
    }

    let decoded: AudioBuffer;
    try {
      decoded = await ctx.decodeAudioData(rawBuffer.slice(0));
    } catch {
      return { ok: false, error: 'Upload failed. Browser could not decode this audio recording.' };
    }

    if (decoded.duration > DIALOGUE_STUDIO_LIMITS.MAX_DURATION_SEC) {
      return {
        ok: false,
        error: `Clip is ${decoded.duration.toFixed(1)} s long. Maximum allowed duration is 6.0 s.`,
      };
    }

    const baseName = file.name.replace(/\.(wav|mp3)$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 32) || 'Custom Clip';
    const record: CustomVoiceClipRecord = {
      id: `custom_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      name: baseName,
      event,
      enabled: true,
      durationSec: Number(decoded.duration.toFixed(2)),
      sizeBytes: file.size,
      mimeType: isWav ? 'audio/wav' : 'audio/mpeg',
      createdAt: Date.now(),
      audioData: rawBuffer,
      sharedApproved: false,
    };

    await this.save(record);
    return { ok: true, record };
  }
}
