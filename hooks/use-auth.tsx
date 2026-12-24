"use client";

import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { User } from "firebase/auth";
import { onAuthStateChanged, signOut as firebaseSignOut } from "firebase/auth";
import { getFirebaseClientAuth } from "@/services/firebase-client";
import { adoptGuestData, ensurePreferences } from "@/services/local-store";
import {
  getLocalUserId,
  isGuestId,
  SERVER_USER_ID,
  setLocalUserId,
  startGuestWorkspace,
  subscribeToLocalUserId
} from "@/services/identity";

type AuthContextValue = {
  user: User | null;
  /** False until the browser has told us whose local workspace to show. */
  ready: boolean;
  localUserId: string;
  isGuest: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const firebaseAuth = getFirebaseClientAuth();

async function openWorkspaceFor(user: User) {
  const previous = getLocalUserId();
  if (previous === user.uid) return;
  // Another account's rows stay with that account; only guest data moves.
  if (isGuestId(previous)) await adoptGuestData(previous, user.uid);
  setLocalUserId(user.uid);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const localUserId = useSyncExternalStore(subscribeToLocalUserId, getLocalUserId, () => SERVER_USER_ID);
  const ready = localUserId !== SERVER_USER_ID;

  useEffect(() => {
    if (!ready) return;
    ensurePreferences(localUserId).catch((error) => console.error("Could not create default preferences", error));
  }, [localUserId, ready]);

  useEffect(() => {
    if (!firebaseAuth) return;
    return onAuthStateChanged(firebaseAuth, (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        openWorkspaceFor(nextUser).catch((error) => console.error("Could not move guest data into the account", error));
      }
    });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      ready,
      localUserId,
      isGuest: !user,
      signOut: async () => {
        if (!firebaseAuth) return;
        // Leave the account's workspace first so its data is not on screen, or adopted by the next sign-in.
        const previous = getLocalUserId();
        startGuestWorkspace();
        try {
          await firebaseSignOut(firebaseAuth);
        } catch (error) {
          setLocalUserId(previous);
          throw error;
        }
      }
    }),
    [localUserId, ready, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
