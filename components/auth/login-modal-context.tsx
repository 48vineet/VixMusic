"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

interface LoginModalContextValue {
  isOpen: boolean;
  /** null = still loading, true/false = resolved */
  isLoggedIn: boolean | null;
  open: () => void;
  close: () => void;
  /** Run cb if logged in, otherwise open the login modal */
  requireAuth: (cb: () => void) => void;
  /** Called by LoginModal on successful auth — no reload needed */
  markLoggedIn: () => void;
}

const LoginModalContext = createContext<LoginModalContextValue>({
  isOpen: false,
  isLoggedIn: null,
  open: () => {},
  close: () => {},
  requireAuth: () => {},
  markLoggedIn: () => {},
});

export function LoginModalProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);

  // Fetch auth state ONCE for the whole app
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data: { user: { name: string } | null }) => setIsLoggedIn(!!data.user))
      .catch(() => setIsLoggedIn(false));
  }, []);

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const markLoggedIn = useCallback(() => setIsLoggedIn(true), []);

  const requireAuth = useCallback(
    (cb: () => void) => {
      // Sign-in is optional — allow playback and app features without blocking
      cb();
    },
    [],
  );

  return (
    <LoginModalContext.Provider value={{ isOpen, isLoggedIn, open, close, requireAuth, markLoggedIn }}>
      {children}
    </LoginModalContext.Provider>
  );
}

export function useLoginModal() {
  return useContext(LoginModalContext);
}
