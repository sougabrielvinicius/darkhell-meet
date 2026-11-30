// components/CallRoom.tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { APP_NAME_BOTTOM, APP_NAME_TOP, MAX_PEOPLE, type QualityKey } from "@/lib/config";
import { useAutoDismiss, useRoom } from "@/lib/hooks";
import type { Room } from "@/lib/room";
import Controls from "./Controls";
import { CloseIcon, UsersIcon } from "./Icons";
import InvitePanel from "./InvitePanel";
import Tile from "./Tile";

interface CallRoomProps {
  room: Room;
  onLeave: () => void;
  onQualityChange: (q: QualityKey) => void;
}

interface TileData {
  key: string;
  variant: "person" | "screen";
  name: string;
  mic: boolean;
  cam: boolean;
  stream: MediaStream | null;
  speakingStream: MediaStream | null;
  rtt: number | null;
  fps: number | null;
  relay: boolean;
  isSelf: boolean;
}

const STATUS_SCREENS: Record<string, { title: string; text: string }> = {
  "not-found": {
    title: "Sala não encontrada",
    text: "Confere o código ou peça um link novo pra quem criou a reunião.",
  },
  full: {
    title: "Sala cheia",
    text: `Essa reunião já tem ${MAX_PEOPLE} pessoas, que é o máximo.`,
  },
  "id-taken": {
    title: "Código em uso",
    text: "Esse código já está sendo usado. Volte e crie a reunião de novo.",
  },
};

export default function CallRoom({ room, onLeave, onQualityChange }: CallRoomProps) {
  useRoom(room);

  const [inviteOpen, setInviteOpen] = useState(false);
  const autoOpened = useRef(false);
  const participants = room.participants;

  // Quem criou a sala vê o convite assim que ela fica pronta
  useEffect(() => {
    if (room.isHost && room.status === "ready" && !autoOpened.current) {
      autoOpened.current = true;
      setInviteOpen(true);
    }
  }, [room.isHost, room.status]);

  // Sai certinho se fechar a aba
  useEffect(() => {
    const onHide = () => room.leave();
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [room]);

  const clearNotice = useCallback(() => room.clearNotice(), [room]);
  useAutoDismiss(room.notice?.id, clearNotice);

  /* ---------- Telas de status ---------- */
  if (room.status === "connecting" || room.status in STATUS_SCREENS || room.status === "error") {
    const info =
      room.status === "error"
        ? { title: "Algo deu errado", text: room.errorMessage }
        : STATUS_SCREENS[room.status];

    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#0b0b0e] p-4 text-zinc-100">
        <div className="w-full max-w-sm rounded-2xl bg-[#141419] p-8 text-center shadow-xl shadow-black/50 ring-1 ring-white/5">
          {room.status === "connecting" ? (
            <>
              <div className="mx-auto size-10 animate-spin rounded-full border-4 border-[#7c3aed] border-t-transparent" />
              <p className="mt-5 font-semibold">Conectando à sala…</p>
              <p className="mt-1 text-sm text-zinc-400">
                Código <span className="font-mono text-zinc-200">{room.code}</span>
              </p>
              <button
                type="button"
                onClick={onLeave}
                className="mt-6 text-sm font-medium text-zinc-400 hover:text-white hover:underline"
              >
                Cancelar
              </button>
            </>
          ) : (
            <>
              <h2 className="font-(family-name:--font-unbounded) text-lg font-bold text-white">
                {info.title}
              </h2>
              <p className="mt-2 text-sm text-zinc-400">{info.text}</p>
              <button
                type="button"
                onClick={onLeave}
                className="mt-6 w-full rounded-md bg-[#7c3aed] px-4 py-2.5 font-(family-name:--font-unbounded) text-sm font-semibold text-white transition-colors hover:bg-[#6d28d9]"
              >
                Voltar
              </button>
            </>
          )}
        </div>
      </main>
    );
  }

  /* ---------- Quadrados das pessoas ---------- */
  const personTiles: TileData[] = [
    {
      key: "self",
      variant: "person",
      name: room.self.name,
      mic: room.self.mic,
      cam: room.self.cam,
      stream: room.preview,
      speakingStream: room.micStream,
      rtt: null,
      fps: null,
      relay: false,
      isSelf: true,
    },
    ...participants.map(
      (p): TileData => ({
        key: p.id,
        variant: "person",
        name: p.name,
        mic: p.mic,
        cam: p.cam,
        stream: p.stream,
        speakingStream: p.stream,
        rtt: p.rtt,
        fps: p.fps,
        relay: p.relay,
        isSelf: false,
      }),
    ),
  ];

  /* ---------- Quadrados das telas compartilhadas ---------- */
  const screenTiles: TileData[] = [
    ...participants
      .filter((p) => p.screen && p.screenStream)
      .map(
        (p): TileData => ({
          key: `${p.id}-screen`,
          variant: "screen",
          name: p.name,
          mic: false,
          cam: false,
          stream: p.screenStream,
          speakingStream: null,
          rtt: p.rtt,
          fps: p.fps,
          relay: p.relay,
          isSelf: false,
        }),
      ),
    ...(room.self.screen && room.screenPreview
      ? [
          {
            key: "self-screen",
            variant: "screen",
            name: room.self.name,
            mic: false,
            cam: false,
            stream: room.screenPreview,
            speakingStream: null,
            rtt: null,
            fps: null,
            relay: false,
            isSelf: true,
          } satisfies TileData,
        ]
      : []),
  ];

  // A primeira tela (de quem é de fora, se tiver) vai pro destaque
  const spotlight = screenTiles[0] ?? null;
  const strip = spotlight
    ? [...personTiles, ...screenTiles.filter((t) => t.key !== spotlight.key)]
    : personTiles;

  const renderTile = (t: TileData) => (
    <Tile
      key={t.key}
      ctx={room.audioContext}
      variant={t.variant}
      name={t.name}
      mic={t.mic}
      cam={t.cam}
      stream={t.stream}
      speakingStream={t.speakingStream}
      rtt={t.rtt}
      fps={t.fps}
      relay={t.relay}
      isSelf={t.isSelf}
    />
  );

  // Grade normal: limita a largura pra caber na altura da tela
  const cols = personTiles.length === 1 ? 1 : 2;
  const rows = Math.ceil(personTiles.length / cols);
  const gridMaxWidth = `calc((100dvh - 11rem) / ${rows} * 16 / 9 * ${cols})`;

  return (
    <main className="flex h-dvh flex-col bg-[#0b0b0e] text-zinc-100">
      {/* Topo */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/5 bg-[#141419] px-4">
        <div className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="size-8 shrink-0 mix-blend-screen" />
          <div className="leading-none">
            <p className="font-(family-name:--font-unbounded) text-sm font-bold tracking-tight text-white">
              {APP_NAME_TOP}
            </p>
            <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.25em] text-[#a78bfa]">
              {APP_NAME_BOTTOM}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            title="Ver convite"
            className="rounded-md bg-[#1d1d24] px-2.5 py-1.5 font-mono text-sm font-bold tracking-widest text-zinc-200 transition-colors hover:bg-[#26262f]"
          >
            {room.code}
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#1d1d24] px-2.5 py-1.5 text-sm font-semibold text-zinc-300">
            <UsersIcon className="size-4" />
            {personTiles.length}
          </span>
        </div>
      </header>

      {/* Meio */}
      <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-auto p-3 sm:p-4">
        {spotlight ? (
          <>
            <div className="w-full" style={{ maxWidth: "calc((100dvh - 19rem) * 16 / 9)" }}>
              {renderTile(spotlight)}
            </div>
            <div className="flex w-full shrink-0 justify-center gap-3 overflow-x-auto pb-1">
              {strip.map((t) => (
                <div key={t.key} className="w-36 shrink-0 sm:w-52">
                  {renderTile(t)}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div
            className={`grid w-full gap-3 ${cols === 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}
            style={{ maxWidth: gridMaxWidth }}
          >
            {personTiles.map((t) => renderTile(t))}
          </div>
        )}

        {participants.length === 0 && (
          <p className="text-sm text-zinc-400">
            Aguardando alguém entrar…{" "}
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="font-semibold text-[#a78bfa] hover:underline"
            >
              Convidar
            </button>
          </p>
        )}
      </section>

      {/* Baixo */}
      <footer className="shrink-0 border-t border-white/5 bg-[#141419] px-3 py-3">
        <Controls
          room={room}
          onInvite={() => setInviteOpen(true)}
          onLeave={onLeave}
          onQualityChange={onQualityChange}
        />
      </footer>

      {/* Aviso rápido */}
      {room.notice && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4">
          <div className="pointer-events-auto flex max-w-md items-center gap-3 rounded-lg bg-[#1d1d24] px-4 py-2.5 text-sm text-zinc-100 shadow-xl shadow-black/50 ring-1 ring-white/10">
            <span>{room.notice.text}</span>
            <button
              type="button"
              onClick={clearNotice}
              aria-label="Fechar aviso"
              className="text-zinc-500 hover:text-white"
            >
              <CloseIcon className="size-4" />
            </button>
          </div>
        </div>
      )}

      <InvitePanel code={room.code} open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </main>
  );
}