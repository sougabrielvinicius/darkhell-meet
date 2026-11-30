// components/PingBadge.tsx
import { PING_GOOD, PING_OK } from "@/lib/config";

interface PingBadgeProps {
  rtt: number | null;
  fps?: number | null;
  showFps?: boolean;
  className?: string;
}

function level(rtt: number | null) {
  if (rtt == null) {
    return { dot: "bg-zinc-500", text: "text-zinc-400", label: "medindo…" };
  }
  if (rtt < PING_GOOD) {
    return {
      dot: "bg-emerald-500 shadow-[0_0_8px] shadow-emerald-500",
      text: "text-emerald-400",
      label: "Conexão boa",
    };
  }
  if (rtt < PING_OK) {
    return {
      dot: "bg-amber-400 shadow-[0_0_8px] shadow-amber-400",
      text: "text-amber-300",
      label: "Conexão média",
    };
  }
  return {
    dot: "bg-red-500 shadow-[0_0_8px] shadow-red-500 animate-pulse",
    text: "text-red-400",
    label: "Conexão ruim",
  };
}

export default function PingBadge({ rtt, fps, showFps = false, className = "" }: PingBadgeProps) {
  const l = level(rtt);

  return (
    <div
      title={rtt == null ? "Medindo conexão" : `${l.label}: ${rtt} ms`}
      className={`inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2 py-1 text-xs font-semibold tabular-nums backdrop-blur-sm ${className}`}
    >
      <span className={`size-2 shrink-0 rounded-full ${l.dot}`} />
      <span className={rtt == null ? "text-zinc-400" : "text-zinc-100"}>
        {rtt == null ? "…" : `${rtt} ms`}
      </span>
      {showFps && fps != null && fps > 0 && (
        <span className="text-zinc-400">· {fps} fps</span>
      )}
    </div>
  );
}