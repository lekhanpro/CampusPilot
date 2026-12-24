import { LOCAL_USER_STORAGE_KEY } from "@/lib/constants";
import { createId } from "@/lib/id";
import { isClient } from "@/lib/utils";

const GUEST_PREFIX = "guest";

/** Placeholder used while prerendering, before localStorage can be read. */
export const SERVER_USER_ID = "guest_server";

const listeners = new Set<() => void>();

export function isGuestId(userId: string) {
  return userId.startsWith(`${GUEST_PREFIX}_`);
}

export function getLocalUserId() {
  if (!isClient()) {
    return SERVER_USER_ID;
  }

  const cached = window.localStorage.getItem(LOCAL_USER_STORAGE_KEY);
  if (cached) {
    return cached;
  }

  const guestId = createId(GUEST_PREFIX);
  window.localStorage.setItem(LOCAL_USER_STORAGE_KEY, guestId);
  return guestId;
}

export function setLocalUserId(userId: string) {
  if (!isClient()) return;
  window.localStorage.setItem(LOCAL_USER_STORAGE_KEY, userId);
  listeners.forEach((listener) => listener());
}

/** Switches this browser to a new, empty guest workspace. */
export function startGuestWorkspace() {
  setLocalUserId(createId(GUEST_PREFIX));
}

/** Notifies on changes from this tab and, through the storage event, from other tabs. */
export function subscribeToLocalUserId(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
