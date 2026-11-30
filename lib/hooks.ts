// lib/hooks.ts
"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { SPEAKING_THRESHOLD } from "./config";
import { loadLocal, saveLocal } from "./media";
import type { Room } from "./room";

/* ---------- Re-renderiza quando a sala muda ---------- */
export function useRoom(room: Room): number {
  return useSyncExternalStore(room.subscribe, room.getVersion, room.getVersion);
}

/* ---------- Saber se já está no navegador (evita erro de hidratação) ---------- */
const noop = () => () => {};

export function useIsClient(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

/* ---------- Detecta se alguém está falando ---------- */
export function useSpeaking(
  ctx: AudioContext | null,
  stream: MediaStream | null,
  active = true,
): boolean {
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (!ctx || !stream || !active || stream.getAudioTracks().length === 0) {
      setSpeaking(false);
      return;
    }

    let source: MediaStreamAudioSourceNode;
    try {
      source = ctx.createMediaStreamSource(stream);
    } catch {
      return;
    }

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const buffer = new Uint8Array(analyser.fftSize);

    const timer = window.setInterval(() => {
      analyser.getByteTimeDomainData(buffer);
      let sum = 0;
      for (const v of buffer) {
        const x = (v - 128) / 128;
        sum += x * x;
      }
      const volume = Math.sqrt(sum / buffer.length);
      setSpeaking(volume > SPEAKING_THRESHOLD);
    }, 120);

    return () => {
      window.clearInterval(timer);
      try {
        source.disconnect();
      } catch {
        /* já desconectado */
      }
      setSpeaking(false);
    };
  }, [ctx, stream, active]);

  return speaking;
}

/* ---------- Fecha um aviso depois de alguns segundos ---------- */
export function useAutoDismiss(id: number | null | undefined, onDismiss: () => void, ms = 4000) {
  useEffect(() => {
    if (id == null) return;
    const t = window.setTimeout(onDismiss, ms);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ms]);
}

/* ---------- Estado salvo no navegador ---------- */
export function useStoredState(key: string, fallback: string): [string, (v: string) => void] {
  const [value, setValue] = useState(fallback);

  // Carrega depois de montar, pra não dar diferença entre servidor e navegador
  useEffect(() => {
    setValue(loadLocal(key, fallback));
  }, [key, fallback]);

  const update = useCallback(
    (v: string) => {
      setValue(v);
      saveLocal(key, v);
    },
    [key],
  );

  return [value, update];
}

/* ---------- Copiar texto com feedback ---------- */
export function useCopy(ms = 1800): [boolean, (text: string) => Promise<void>] {
  const [copied, setCopied] = useState(false);

  const copy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), ms);
      } catch {
        setCopied(false);
      }
    },
    [ms],
  );

  return [copied, copy];
}