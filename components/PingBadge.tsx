// components/PingBadge.tsx
import { PING_GOOD, PING_OK } from "@/lib/config";

interface PingBadgeProps {
  rtt: number | null;
  fps?: number | null;
  showFps?: boolean;
  relay?: boolean; // conexão passando pelo servidor TURN
  className?: string;
}

function level(rtt: number | null) {
  if (rtt == null) {
    return { dot: "bg-zinc-500", label: "medindo…" };
  }
  if (rtt < PING_GOOD) {
    return { dot: "bg-emerald-500 shadow-[0_0_8px] shadow-emerald-500", label: "Conexão boa" };
  }
  if (rtt < PING_OK) {
    return { dot: "bg-amber-400 shadow-[0_0_8px] shadow-amber-400", label: "Conexão média" };
  }
  return {
    dot: "bg-red-500 shadow-[0_0_8px] shadow-red-500 animate-pulse",
    label: "Conexão ruim",
  };
}

function RelayIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-3.5 shrink-0 text-[#a78bfa]"
    >
      <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
    </svg>
  );
}

export default function PingBadge({
  rtt,
  fps,
  showFps = false,
  relay = false,
  className = "",
}: PingBadgeProps) {
  const l = level(rtt);

  const title =
    rtt == null
      ? "Medindo conexão"
      : `${l.label}: ${rtt} ms${relay ? " · passando pelo servidor TURN" : " · conexão direta"}`;

  return (
    <div
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2 py-1 text-xs font-semibold tabular-nums backdrop-blur-sm ${className}`}
    >
      <span className={`size-2 shrink-0 rounded-full ${l.dot}`} />
      <span className={rtt == null ? "text-zinc-400" : "text-zinc-100"}>
        {rtt == null ? "…" : `${rtt} ms`}
      </span>
      {relay && rtt != null && <RelayIcon />}
      {showFps && fps != null && fps > 0 && <span className="text-zinc-400">· {fps} fps</span>}
    </div>
  );
}