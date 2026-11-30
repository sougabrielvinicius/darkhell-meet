// components/Tile.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { useSpeaking } from "@/lib/hooks";
import { avatarColor } from "@/lib/media";
import { MaximizeIcon, MicOffIcon, ScreenIcon, VolumeIcon } from "./Icons";
import LogoMark from "./LogoMark";
import PingBadge from "./PingBadge";

interface TileProps {
  ctx: AudioContext | null;
  name: string;
  mic: boolean;
  cam: boolean;
  stream: MediaStream | null; // pessoa: áudio + câmera | tela: só a tela
  speakingStream: MediaStream | null; // de onde medir a fala
  variant?: "person" | "screen";
  rtt?: number | null;
  fps?: number | null;
  relay?: boolean; // conexão passando pelo servidor TURN
  isSelf?: boolean;
  className?: string;
}

export default function Tile({
  ctx,
  name,
  mic,
  cam,
  stream,
  speakingStream,
  variant = "person",
  rtt = null,
  fps = null,
  relay = false,
  isSelf = false,
  className = "",
}: TileProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const isScreen = variant === "screen";
  const videoOn = isScreen || cam;
  const muted = isSelf || isScreen; // o som de quem é de fora sai só pelo quadrado da pessoa
  const speaking = useSpeaking(ctx, isScreen ? null : speakingStream, mic) && mic && !isScreen;

  // Liga o stream no <video>
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.srcObject !== stream) video.srcObject = stream;
    if (stream) {
      video.play().then(
        () => setAudioBlocked(false),
        () => !muted && setAudioBlocked(true),
      );
    }
  }, [stream, muted]);

  const unlockAudio = () => {
    videoRef.current?.play().then(() => setAudioBlocked(false), () => {});
  };

  const toggleFullscreen = () => {
    const el = boxRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  const label = isScreen ? (isSelf ? "Sua tela" : `Tela de ${name}`) : name;

  return (
    <div
      ref={boxRef}
      className={`@container group relative flex aspect-video min-h-0 w-full items-center justify-center overflow-hidden rounded-xl bg-[#141419] transition-shadow ${
        speaking ? "ring-[3px] ring-emerald-500" : "ring-1 ring-white/5"
      } ${className}`}
    >
      {/* Vídeo: sempre montado (é por ele que sai a voz de quem é de fora) */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className={`absolute inset-0 size-full bg-black object-contain ${
          isSelf && !isScreen ? "-scale-x-100" : ""
        } ${videoOn ? "opacity-100" : "opacity-0"}`}
      />

      {/* Avatar com a logo quando a câmera está desligada */}
      {!videoOn && (
        <div
          role="img"
          aria-label={name}
          className={`relative flex size-12 items-center justify-center rounded-full @[16rem]:size-20 @[28rem]:size-24 ${
            speaking ? "ring-4 ring-emerald-500 ring-offset-4 ring-offset-[#141419]" : ""
          }`}
          style={{ backgroundColor: avatarColor(name) }}
        >
          <LogoMark className="h-auto w-[60%] text-white" />
        </div>
      )}

      {/* Topo: selo de tela + ping */}
      <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-2">
        {isScreen ? (
          <span className="inline-flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
            <ScreenIcon className="size-3" /> Ao vivo
          </span>
        ) : (
          <span />
        )}
        {!isSelf && <PingBadge rtt={rtt} fps={fps} showFps={isScreen} relay={relay} />}
      </div>

      {/* Rodapé: nome + mic */}
      <div className="absolute bottom-2 left-2 flex max-w-[calc(100%-4rem)] items-center gap-1.5 rounded-md bg-black/60 px-2 py-1 text-xs font-medium text-white backdrop-blur-sm @[16rem]:text-sm">
        {isScreen && <ScreenIcon className="size-4 shrink-0 text-[#a78bfa]" />}
        {!isScreen && !mic && <MicOffIcon className="size-4 shrink-0 text-red-500" />}
        <span className="truncate">
          {label}
          {isSelf && !isScreen && <span className="text-zinc-400"> (você)</span>}
        </span>
      </div>

      {/* Tela cheia */}
      {videoOn && (
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label="Tela cheia"
          className="absolute bottom-2 right-2 rounded-md bg-black/60 p-1.5 text-white opacity-100 backdrop-blur-sm transition-opacity hover:bg-black/80 sm:opacity-0 sm:group-hover:opacity-100"
        >
          <MaximizeIcon className="size-4" />
        </button>
      )}

      {/* Navegador bloqueou o som */}
      {audioBlocked && (
        <button
          type="button"
          onClick={unlockAudio}
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-sm font-semibold text-white"
        >
          <VolumeIcon className="size-8" />
          Clique pra ouvir {name}
        </button>
      )}
    </div>
  );
}