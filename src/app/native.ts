import { Capacitor, registerPlugin } from "@capacitor/core";

export type NativeThread = {
  id: number;
  address: string;
  name: string;
  photo?: string;
  snippet: string;
  time: number;
  mine: boolean;
  hasImage: boolean;
  unread: number;
};

export type NativeMessage = {
  id: string;
  body: string;
  time: number;
  mine: boolean;
  unread?: boolean;
  image?: string;
};

export type NativeContact = {
  id: string;
  name: string;
  phone: string;
  photo?: string;
};

export type PermissionMap = { sms?: string; contacts?: string };

interface RealSmsPlugin {
  checkPermissions(): Promise<PermissionMap>;
  requestPermissions(): Promise<PermissionMap>;
  getThreads(): Promise<{ threads: NativeThread[] }>;
  getMessages(options: { threadId: number }): Promise<{ messages: NativeMessage[] }>;
  sendSms(options: { address: string; body: string }): Promise<void>;
  getContacts(): Promise<{ contacts: NativeContact[] }>;
}

// Native bridge implemented in android/app/src/main/java/com/bestsms/app/RealSmsPlugin.java.
export const RealSms = registerPlugin<RealSmsPlugin>("RealSms");

export const isNative = () =>
  Capacitor.isNativePlatform() ||
  (typeof window !== "undefined" && "androidBridge" in window);

// Local metadata for real device threads (groups, pins, archive, drafts, read
// markers) and messages sent from this app (the system only stores sent SMS
// written by the default SMS app, which this demo is not).
export type ThreadMeta = {
  groups?: string[];
  pin?: boolean;
  archive?: boolean;
  draft?: string;
  seen?: number;
};
export type MetaMap = Record<string, ThreadMeta>;
export type LocalSent = { id: string; body: string; at: number };

const metaKey = "bestsms-native-meta";
const sentKey = "bestsms-native-sent";

export function readMeta(): MetaMap {
  try {
    const data = JSON.parse(localStorage.getItem(metaKey) || "{}");
    return data && typeof data === "object" ? (data as MetaMap) : {};
  } catch {
    return {};
  }
}

export function writeMeta(meta: MetaMap) {
  try {
    localStorage.setItem(metaKey, JSON.stringify(meta));
  } catch {
    // Storage full or unavailable — metadata stays in memory only.
  }
}

export function readSent(): Record<string, LocalSent[]> {
  try {
    const data = JSON.parse(localStorage.getItem(sentKey) || "{}");
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

export function addSent(address: string, item: LocalSent) {
  const all = readSent();
  all[address] = [...(all[address] ?? []), item];
  try {
    localStorage.setItem(sentKey, JSON.stringify(all));
  } catch {
    // Ignore quota errors.
  }
}
