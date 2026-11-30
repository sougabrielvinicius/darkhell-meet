// components/QualityPicker.tsx
"use client";

import { QUALITY_MODES, QUALITY_ORDER, type QualityKey } from "@/lib/config";
import { CheckIcon } from "./Icons";

interface QualityPickerProps {
  value: QualityKey;
  onChange: (value: QualityKey) => void;
  variant?: "segmented" | "list";
  disabled?: boolean;
}

export default function QualityPicker({
  value,
  onChange,
  variant = "segmented",
  disabled = false,
}: QualityPickerProps) {
  if (variant === "list") {
    return (
      <div className="flex flex-col gap-1" role="radiogroup" aria-label="Qualidade da tela">
        {QUALITY_ORDER.map((key) => {
          const mode = QUALITY_MODES[key];
          const active = key === value;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(key)}
              className={`flex items-center justify-between gap-6 rounded-md px-3 py-2 text-left transition-colors disabled:opacity-40 ${
                active ? "bg-[#7c3aed] text-white" : "text-zinc-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              <span>
                <span className="block text-sm font-semibold">{mode.label}</span>
                <span className={`block text-xs ${active ? "text-white/80" : "text-zinc-500"}`}>
                  {mode.desc}
                </span>
              </span>
              {active && <CheckIcon className="size-4" />}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="grid grid-cols-3 gap-1 rounded-lg bg-[#0b0b0e] p-1"
      role="radiogroup"
      aria-label="Qualidade da tela"
    >
      {QUALITY_ORDER.map((key) => {
        const mode = QUALITY_MODES[key];
        const active = key === value;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(key)}
            className={`rounded-md px-2 py-2 text-center leading-tight transition-colors disabled:opacity-40 ${
              active
                ? "bg-[#1d1d24] text-white ring-1 ring-[#7c3aed]/70"
                : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
            }`}
          >
            <span className="block text-sm font-semibold">{mode.label}</span>
            <span className="block text-[11px] opacity-75">{mode.desc}</span>
          </button>
        );
      })}
    </div>
  );
}