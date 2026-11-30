// components/Home.tsx
"use client";

import { useState, type FormEvent } from "react";
import { APP_NAME_BOTTOM, APP_NAME_TOP, ROOM_CODE_LENGTH, type QualityKey } from "@/lib/config";
import { useIsClient } from "@/lib/hooks";
import { canShareScreen, isValidCode, normalizeCode, randomCode } from "@/lib/media";
import type { RoomOptions } from "@/lib/room";
import { ArrowRightIcon } from "./Icons";
import QualityPicker from "./QualityPicker";

interface HomeProps {
  name: string;
  onNameChange: (name: string) => void;
  quality: QualityKey;
  onQualityChange: (q: QualityKey) => void;
  initialCode: string;
  onStart: (options: RoomOptions) => void;
}

export default function Home({
  name,
  onNameChange,
  quality,
  onQualityChange,
  initialCode,
  onStart,
}: HomeProps) {
  const isClient = useIsClient();
  const [code, setCode] = useState(normalizeCode(initialCode));
  const [error, setError] = useState("");
  const invited = isValidCode(initialCode);

  const cleanName = name.trim().slice(0, 32);

  const requireName = () => {
    if (!cleanName) {
      setError("Escolha um nome de usuário primeiro.");
      document.getElementById("username")?.focus();
      return false;
    }
    return true;
  };

  const create = () => {
    if (!requireName()) return;
    setError("");
    onStart({ code: randomCode(), isHost: true, name: cleanName, quality });
  };

  const join = (e?: FormEvent) => {
    e?.preventDefault();
    if (!requireName()) return;
    if (!isValidCode(code)) {
      setError(`O código tem ${ROOM_CODE_LENGTH} caracteres.`);
      return;
    }
    setError("");
    onStart({ code: normalizeCode(code), isHost: false, name: cleanName, quality });
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#0b0b0e] p-4 text-zinc-100">
      <div className="w-full max-w-md rounded-2xl bg-[#141419] p-6 shadow-xl shadow-black/50 ring-1 ring-white/5 sm:p-8">
        {/* Logo + título */}
        <div className="flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Dark Hell" className="size-24 mix-blend-screen sm:size-28" />
          <h1 className="mt-4 leading-none">
            <span className="block font-(family-name:--font-unbounded) text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {APP_NAME_TOP}
            </span>
            <span className="mt-2 block text-xl font-bold uppercase tracking-[0.3em] text-[#a78bfa]">
              {APP_NAME_BOTTOM}
            </span>
          </h1>
        </div>

        {invited && (
          <div className="mt-6 rounded-lg bg-[#1d1d24] px-4 py-3 text-center text-sm text-zinc-300 ring-1 ring-[#7c3aed]/40">
            Você foi convidado pra sala{" "}
            <span className="font-mono font-bold tracking-widest text-white">
              {normalizeCode(initialCode)}
            </span>
          </div>
        )}

        {/* Nome */}
        <label
          htmlFor="username"
          className="mt-6 block text-xs font-bold uppercase tracking-wide text-zinc-400"
        >
          Nome de usuário <span className="text-[#f23f43]">*</span>
        </label>
        <input
          id="username"
          value={name}
          onChange={(e) => {
            onNameChange(e.target.value.slice(0, 32));
            if (error) setError("");
          }}
          placeholder="Como vão te ver na chamada"
          autoComplete="nickname"
          maxLength={32}
          className="mt-2 w-full rounded-md bg-[#1d1d24] px-3 py-2.5 text-base text-white outline-none ring-1 ring-transparent transition placeholder:text-zinc-500 focus:ring-[#7c3aed]"
        />

        {/* Qualidade */}
        <p className="mt-5 text-xs font-bold uppercase tracking-wide text-zinc-400">
          Qualidade da tela
        </p>
        <div className="mt-2">
          <QualityPicker value={quality} onChange={onQualityChange} />
        </div>
        {isClient && !canShareScreen() && (
          <p className="mt-2 text-xs text-zinc-500">
            Nesse aparelho dá pra entrar com voz e vídeo. Compartilhar a tela só pelo PC.
          </p>
        )}

        {/* Criar */}
        {!invited && (
          <button
            type="button"
            onClick={create}
            className="mt-6 w-full rounded-md bg-[#7c3aed] px-4 py-3 font-(family-name:--font-unbounded) text-sm font-semibold text-white transition-colors hover:bg-[#6d28d9] active:scale-[0.99]"
          >
            Criar reunião
          </button>
        )}

        {/* Divisor */}
        {!invited && (
          <div className="my-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            <span className="h-px flex-1 bg-white/10" />
            ou entre com um código
            <span className="h-px flex-1 bg-white/10" />
          </div>
        )}

        {/* Entrar */}
        <form onSubmit={join} className={`flex gap-2 ${invited ? "mt-6" : ""}`}>
          <input
            value={code}
            onChange={(e) => {
              setCode(normalizeCode(e.target.value));
              if (error) setError("");
            }}
            placeholder="código"
            aria-label="Código da sala"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={ROOM_CODE_LENGTH}
            className="min-w-0 flex-1 rounded-md bg-[#1d1d24] px-3 py-2.5 font-mono text-lg tracking-[0.2em] text-white outline-none ring-1 ring-transparent transition placeholder:font-sans placeholder:text-base placeholder:tracking-normal placeholder:text-zinc-500 focus:ring-[#7c3aed]"
          />
          <button
            type="submit"
            className={`flex items-center gap-2 rounded-md px-5 font-(family-name:--font-unbounded) text-sm font-semibold text-white transition-colors ${
              invited ? "bg-[#7c3aed] hover:bg-[#6d28d9]" : "bg-[#1d1d24] hover:bg-[#26262f]"
            }`}
          >
            Entrar
            <ArrowRightIcon className="size-4" />
          </button>
        </form>

        {invited && (
          <button
            type="button"
            onClick={create}
            className="mt-4 w-full text-center text-sm text-zinc-400 hover:text-white hover:underline"
          >
            Prefiro criar uma reunião nova
          </button>
        )}

        {error && <p className="mt-4 text-center text-sm font-medium text-[#f23f43]">{error}</p>}
      </div>
    </main>
  );
}