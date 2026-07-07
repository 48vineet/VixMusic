"use client";

import { useEffect, useState } from "react";
import { useLoginModal } from "@/components/auth/login-modal-context";

/**
 * Returns whether the user is logged in.
 * Also exposes `requireAuth(cb)` — if logged in, runs cb immediately;
 * otherwise opens the login modal and runs cb after the next page reload
 * (since the modal reloads the page on success, the store will re-check).
 */
export function useAuthGuard() {
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const { open } = useLoginModal();

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data: { user: { name: string } | null }) => setIsLoggedIn(!!data.user))
      .catch(() => setIsLoggedIn(false));
  }, []);

  function requireAuth(cb: () => void) {
    if (isLoggedIn) {
      cb();
    } else {
      open();
    }
  }

  return { isLoggedIn, requireAuth };
}
