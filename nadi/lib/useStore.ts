"use client";

import { useEffect, useRef, useState } from "react";
import { createSupabaseBrowser } from "@/lib/supabase/client";
import { scheduleStatsSync } from "@/lib/supabase/syncStats";

const STATS_KEYS = new Set(["logs", "study", "tasks", "tryouts", "social_privacy"]);
const LOCAL_ONLY_KEYS = new Set(["friends", "theme"]);

/**
 * State yang otomatis tersimpan di localStorage DAN tersinkronisasi real-time
 * ke Supabase (`user_data`) ketika user login.
 */
export function useStore<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  const skipCloudWrite = useRef(false);
  const initialRef = useRef(initial);

  useEffect(() => {
    let active = true;
    let localVal = initialRef.current;

    try {
      const raw = localStorage.getItem(`nadi:${key}`);
      if (raw) {
        localVal = JSON.parse(raw) as T;
        skipCloudWrite.current = true;
        setValue(localVal);
      }
    } catch {
      /* abaikan data rusak */
    }
    setReady(true);

    if (LOCAL_ONLY_KEYS.has(key)) return;
    const supabase = createSupabaseBrowser();
    if (!supabase) return;

    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!active || !user) return;

      const { data: row } = await supabase
        .from("user_data")
        .select("value")
        .eq("user_id", user.id)
        .eq("key", key)
        .maybeSingle();

      if (!active) return;

      if (row && row.value !== undefined) {
        skipCloudWrite.current = true;
        setValue(row.value as T);
        try {
          localStorage.setItem(`nadi:${key}`, JSON.stringify(row.value));
        } catch {
          /* ignore */
        }
      } else {
        // Jika cloud masih kosong dan lokal punya data, unggah ke cloud
        const hasLocal = localStorage.getItem(`nadi:${key}`) !== null;
        if (hasLocal) {
          await supabase.from("user_data").upsert(
            { user_id: user.id, key, value: localVal as unknown, updated_at: new Date().toISOString() },
            { onConflict: "user_id,key" },
          );
        }
      }

      channel = supabase
        .channel(`nadi-ud-${key}-${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "user_data",
            filter: `user_id=eq.${user.id}`,
          },
          (payload) => {
            const next = payload.new as { key?: string; value?: T } | undefined;
            if (next && next.key === key && next.value !== undefined) {
              skipCloudWrite.current = true;
              setValue(next.value);
              try {
                localStorage.setItem(`nadi:${key}`, JSON.stringify(next.value));
              } catch {
                /* ignore */
              }
            }
          },
        )
        .subscribe();
    })();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [key]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(`nadi:${key}`, JSON.stringify(value));
    } catch {
      /* storage penuh / diblokir */
    }

    if (skipCloudWrite.current) {
      skipCloudWrite.current = false;
      return;
    }

    if (STATS_KEYS.has(key)) {
      scheduleStatsSync();
    }

    if (LOCAL_ONLY_KEYS.has(key)) return;
    const supabase = createSupabaseBrowser();
    if (!supabase) return;

    const timer = setTimeout(async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      await supabase.from("user_data").upsert(
        { user_id: user.id, key, value: value as unknown, updated_at: new Date().toISOString() },
        { onConflict: "user_id,key" },
      );
    }, 300);

    return () => clearTimeout(timer);
  }, [key, value, ready]);

  return [value, setValue, ready] as const;
}
