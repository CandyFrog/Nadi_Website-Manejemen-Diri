"use client";

import { useEffect, useRef, useState } from "react";
import { getCookieUser } from "@/lib/utils";

const GLOBAL_KEYS = new Set(["theme"]);
const LOCAL_ONLY_KEYS = new Set(["theme", "friends"]);

export function getStorageKey(key: string) {
  if (GLOBAL_KEYS.has(key)) return `nadi:${key}`;
  const u = getCookieUser();
  const scope = (u?.email || u?.name || "local").trim().toLowerCase();
  return `nadi:${scope}:${key}`;
}

/**
 * State yang otomatis tersimpan di localStorage (terisolasi per akun)
 * dan disinkronkan ke cloud (`/api/store`) bila database aktif.
 */
export function useStore<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  const skipCloudWrite = useRef(false);
  const initialRef = useRef(initial);

  useEffect(() => {
    let active = true;
    const storageKey = getStorageKey(key);
    let localVal = initialRef.current;
    let hasLocal = false;

    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        localVal = JSON.parse(raw) as T;
        hasLocal = true;
        skipCloudWrite.current = true;
        setValue(localVal);
      }
    } catch {
      /* abaikan data rusak */
    }
    setReady(true);

    if (LOCAL_ONLY_KEYS.has(key)) return;

    fetch(`/api/store?key=${encodeURIComponent(key)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((res: { cloud?: boolean; found?: boolean; value?: T } | null) => {
        if (!active || !res?.cloud) return;
        if (res.found && res.value !== undefined) {
          skipCloudWrite.current = true;
          setValue(res.value);
          try {
            localStorage.setItem(storageKey, JSON.stringify(res.value));
          } catch {
            /* ignore */
          }
        } else if (hasLocal) {
          fetch("/api/store", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ key, value: localVal }),
          }).catch(() => {});
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [key]);

  useEffect(() => {
    if (!ready) return;
    const storageKey = getStorageKey(key);
    try {
      localStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      /* storage penuh / diblokir */
    }

    if (skipCloudWrite.current) {
      skipCloudWrite.current = false;
      return;
    }

    if (LOCAL_ONLY_KEYS.has(key)) return;

    const timer = setTimeout(() => {
      fetch("/api/store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, value }),
      }).catch(() => {});
    }, 300);

    return () => clearTimeout(timer);
  }, [key, value, ready]);

  return [value, setValue, ready] as const;
}
