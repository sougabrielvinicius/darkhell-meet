// components/InvitePanel.tsx
"use client";

import { useEffect } from "react";
import { useCopy } from "@/lib/hooks";
import { buildInviteLink, qrCodeUrl } from "@/lib/media";
import { CheckIcon, CloseIcon, CopyIcon, LinkIcon } from "./Icons";

interface InvitePanelProps {
  code: string;
  open: boolean;
  onClose: () => void;
}

export default function InvitePanel({ code, open, onClose }: InvitePanelProps) {
  const [linkCopied, copyLink] = useCopy();
  const [codeCopied, copyCode] = useCopy();
  const link = buildInviteLink(code);

  // Fecha com Esc
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Convidar para a reunião"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm rounded-2xl bg-[#141419] p-6 shadow-xl shadow-black/50 ring-1 ring-white/5"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="absolute right-3 top-3 rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-white/5 hover:text-white"
        >
          <CloseIcon className="size-5" />
        </button>

        <h2 className="font-(family-name:--font-unbounded) text-lg font-bold text-white">
          Convidar pessoas
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Mande o link, o código ou peça pra escanear o QR code.
        </p>

        <p className="mt-5 text-xs font-bold uppercase tracking-wide text-zinc-400">Código da sala</p>
        <button
          type="button"
          onClick={() => copyCode(code)}
          title="Copiar código"
          className="group mt-2 flex w-full items-center justify-center gap-3 rounded-lg bg-[#1d1d24] py-3 transition-colors hover:bg-[#26262f]"
        >
          <span className="font-mono text-3xl font-extrabold tracking-[0.25em] text-white">
            {code}
          </span>
          {codeCopied ? (
            <CheckIcon className="size-5 text-emerald-400" />
          ) : (
            <CopyIcon className="size-5 text-zinc-500 transition-colors group-hover:text-zinc-300" />
          )}
        </button>

        <div className="mt-5 flex justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrCodeUrl(link, 200)}
            alt={`QR code da sala ${code}`}
            width={200}
            height={200}
            className="rounded-lg bg-white p-1"
          />
        </div>

        <button
          type="button"
          onClick={() => copyLink(link)}
          className={`mt-5 flex w-full items-center justify-center gap-2 rounded-md px-4 py-3 font-(family-name:--font-unbounded) text-sm font-semibold text-white transition-colors ${
            linkCopied ? "bg-emerald-600" : "bg-[#7c3aed] hover:bg-[#6d28d9]"
          }`}
        >
          {linkCopied ? <CheckIcon className="size-4" /> : <LinkIcon className="size-4" />}
          {linkCopied ? "Link copiado!" : "Copiar link do convite"}
        </button>
      </div>
    </div>
  );
}