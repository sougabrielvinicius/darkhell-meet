// components/Controls.tsx
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { QualityKey } from "@/lib/config";
import { QUALITY_MODES } from "@/lib/config";
import { useIsClient } from "@/lib/hooks";
import { canShareScreen, canUseCamera } from "@/lib/media";
import type { Room } from "@/lib/room";
import {
  MicIcon,
  MicOffIcon,
  PhoneOffIcon,
  ScreenIcon,
  ScreenOffIcon,
  SettingsIcon,
  UserPlusIcon,
  VideoIcon,
  VideoOffIcon,
} from "./Icons";
import QualityPicker from "./QualityPicker";

interface ControlsProps {
  room: Room;
  onInvite: () => void;
  onLeave: () => void;
  onQualityChange: (q: QualityKey) => void;
}

function RoundButton({
  onClick,
  label,
  children,
  tone = "default",
  disabled = false,
  className = "",
}: {
  onClick: () => void;
  label: string;
  children: ReactNode;
  tone?: "default" | "off" | "active" | "danger";
  disabled?: boolean;
  className?: string;
}) {
  const tones = {
    default: "bg-[#1d1d24] text-zinc-100 hover:bg-[#26262f]",
    off: "bg-[#f23f43]/15 text-[#f23f43] hover:bg-[#f23f43]/25",
    active: "bg-[#7c3aed] text-white hover:bg-[#6d28d9]",
    danger: "bg-[#f23f43] text-white hover:bg-[#da373c]",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`flex size-12 items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${tones[tone]} ${className}`}
    >
      {children}
    </button>
  );
}

export default function Controls({ room, onInvite, onLeave, onQualityChange }: ControlsProps) {
  const { mic, cam, screen, micAvailable } = room.self;
  const isClient = useIsClient();
  const shareSupported = isClient && canShareScreen();
  const cameraSupported = isClient && canUseCamera();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Fecha o menu de qualidade clicando fora
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [menuOpen]);

  const chooseQuality = (q: QualityKey) => {
    onQualityChange(q);
    void room.setQuality(q);
    setMenuOpen(false);
  };

  return (
    <div className="flex items-center justify-center gap-2 sm:gap-3">
      {/* Microfone */}
      <RoundButton
        onClick={() => room.toggleMic()}
        label={!micAvailable ? "Microfone indisponível" : mic ? "Silenciar" : "Ativar microfone"}
        tone={mic ? "default" : "off"}
        disabled={!micAvailable}
      >
        {mic ? <MicIcon className="size-5" /> : <MicOffIcon className="size-5" />}
      </RoundButton>

      {/* Câmera */}
      <RoundButton
        onClick={() => void room.toggleCamera()}
        label={cam ? "Desligar câmera" : "Ligar câmera"}
        tone={cam ? "default" : "off"}
        disabled={!cameraSupported}
      >
        {cam ? <VideoIcon className="size-5" /> : <VideoOffIcon className="size-5" />}
      </RoundButton>

      {/* Tela + menu de qualidade */}
      {shareSupported && (
        <div ref={menuRef} className="relative flex items-center">
          <RoundButton
            onClick={() => void room.toggleScreen()}
            label={screen ? "Parar de compartilhar" : "Compartilhar tela"}
            tone={screen ? "active" : "default"}
            className="rounded-r-md"
          >
            {screen ? <ScreenOffIcon className="size-5" /> : <ScreenIcon className="size-5" />}
          </RoundButton>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Qualidade da tela"
            title={`Qualidade: ${QUALITY_MODES[room.quality].label}`}
            className={`-ml-1 flex h-12 w-7 items-center justify-center rounded-r-full border-l border-black/30 transition-colors ${
              screen
                ? "bg-[#6d28d9] text-white hover:bg-[#5b21b6]"
                : "bg-[#1d1d24] text-zinc-300 hover:bg-[#26262f]"
            }`}
          >
            <SettingsIcon className="size-4" />
          </button>

          {menuOpen && (
            <div className="absolute bottom-full left-1/2 mb-3 w-56 -translate-x-1/2 rounded-lg bg-[#1d1d24] p-2 shadow-xl shadow-black/50 ring-1 ring-white/10">
              <p className="px-2 pb-2 pt-1 text-xs font-bold uppercase tracking-wide text-zinc-400">
                Qualidade da tela
              </p>
              <QualityPicker variant="list" value={room.quality} onChange={chooseQuality} />
            </div>
          )}
        </div>
      )}

      {/* Convidar */}
      <RoundButton onClick={onInvite} label="Convidar pessoas">
        <UserPlusIcon className="size-5" />
      </RoundButton>

      {/* Sair */}
      <RoundButton onClick={onLeave} label="Sair da reunião" tone="danger" className="w-16">
        <PhoneOffIcon className="size-5" />
      </RoundButton>
    </div>
  );
}