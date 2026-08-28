import { openDB, type DBSchema } from "idb";
import type { BoothSession, SlotPhoto } from "./types";

const DB_NAME = "jepretyuk-drafts";
const STORE_NAME = "sessions";
const CURRENT_KEY = "current";
const TTL_MS = 24 * 60 * 60 * 1000;

type StoredSlot = Omit<SlotPhoto, "dataUrl"> & {
  blob: Blob;
};

type StoredSession = Omit<BoothSession, "slots"> & {
  slots: Array<StoredSlot | null>;
};

type DraftDatabase = DBSchema & {
  sessions: {
    key: string;
    value: StoredSession;
  };
};

const getDatabase = () =>
  openDB<DraftDatabase>(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    },
  });

export const dataUrlToBlob = async (dataUrl: string) => {
  const response = await fetch(dataUrl);
  return response.blob();
};

export const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Blob read failed"));
    reader.readAsDataURL(blob);
  });

export const saveDraftSession = async (session: BoothSession) => {
  const db = await getDatabase();
  const slots = await Promise.all(
    session.slots.slice(0, 4).map(async (slot) => {
      if (!slot) {
        return null;
      }

      return {
        ...slot,
        blob: await dataUrlToBlob(slot.dataUrl),
      };
    }),
  );

  const stored: StoredSession = {
    ...session,
    slots,
    updatedAt: Date.now(),
  };

  await db.put(STORE_NAME, stored, CURRENT_KEY);
};

export const loadDraftSession = async (): Promise<BoothSession | null> => {
  const db = await getDatabase();
  const stored = await db.get(STORE_NAME, CURRENT_KEY);
  if (!stored) {
    return null;
  }

  if (Date.now() - stored.updatedAt > TTL_MS) {
    await db.delete(STORE_NAME, CURRENT_KEY);
    return null;
  }

  const slots = await Promise.all(
    stored.slots.map(async (slot) => {
      if (!slot) {
        return null;
      }

      return {
        ...slot,
        dataUrl: await blobToDataUrl(slot.blob),
      };
    }),
  );

  return {
    layoutId: stored.layoutId,
    themeId: stored.themeId,
    globalFilterId: stored.globalFilterId,
    usePerSlotFilters: stored.usePerSlotFilters,
    slots,
    arEffectId: stored.arEffectId ?? null,
    updatedAt: stored.updatedAt,
  };
};

export const clearDraftSession = async () => {
  const db = await getDatabase();
  await db.delete(STORE_NAME, CURRENT_KEY);
};
