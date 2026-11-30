// app/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import CallRoom from "@/components/CallRoom";
import Home from "@/components/Home";
import { DEFAULT_QUALITY, QUALITY_ORDER, STORAGE_KEYS, type QualityKey } from "@/lib/config";
import { useStoredState } from "@/lib/hooks";
import { Room, type RoomOptions } from "@/lib/room";

function asQuality(value: string): QualityKey {
  return (QUALITY_ORDER as string[]).includes(value) ? (value as QualityKey) : DEFAULT_QUALITY;
}

export default function Page() {
  const [name, setName] = useStoredState(STORAGE_KEYS.name, "");
  const [storedQuality, setStoredQuality] = useStoredState(STORAGE_KEYS.quality, DEFAULT_QUALITY);
  const quality = asQuality(storedQuality);

  const [initialCode, setInitialCode] = useState<string | null>(null);
  const [room, setRoom] = useState<Room | null>(null);

  // Lê ?sala=xxxx do link (só no navegador)
  useEffect(() => {
    setInitialCode(new URLSearchParams(window.location.search).get("sala") ?? "");
  }, []);

  const start = useCallback((options: RoomOptions) => {
    const r = new Room(options);
    setRoom(r);
    window.history.replaceState(null, "", `?sala=${options.code}`);
    void r.start();
  }, []);

  const leave = useCallback(() => {
    room?.leave();
    setRoom(null);
    setInitialCode("");
    window.history.replaceState(null, "", window.location.pathname);
  }, [room]);

  const changeQuality = useCallback((q: QualityKey) => setStoredQuality(q), [setStoredQuality]);

  // Evita piscar conteúdo antes de ler o link
  if (initialCode === null) {
    return <main className="min-h-dvh bg-[#1e1f22]" />;
  }

  if (room) {
    return <CallRoom room={room} onLeave={leave} onQualityChange={changeQuality} />;
  }

  return (
    <Home
      name={name}
      onNameChange={setName}
      quality={quality}
      onQualityChange={changeQuality}
      initialCode={initialCode}
      onStart={start}
    />
  );
}