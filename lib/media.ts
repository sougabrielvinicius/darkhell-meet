// lib/media.ts
import { ROOM_CODE_CHARS, ROOM_CODE_LENGTH } from "./config";

/* ---------- Código e convite ---------- */
export function randomCode(): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

export function normalizeCode(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, ROOM_CODE_LENGTH);
}

export function isValidCode(value: string): boolean {
  return normalizeCode(value).length === ROOM_CODE_LENGTH;
}

export function buildInviteLink(code: string): string {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}${window.location.pathname}?sala=${code}`;
}

export function qrCodeUrl(text: string, size = 200): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=8&data=${encodeURIComponent(text)}`;
}

/* ---------- Armazenamento local (protegido contra erro) ---------- */
export function loadLocal(key: string, fallback = ""): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveLocal(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* navegador bloqueou, sem problema */
  }
}

/* ---------- Suporte do navegador ---------- */
export function canShareScreen(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices &&
    typeof navigator.mediaDevices.getDisplayMedia === "function"
  );
}

export function canUseCamera(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === "function"
  );
}

/* ---------- Vídeo preto de reserva ---------- */
export interface PlaceholderTrack {
  track: MediaStreamTrack;
  dispose: () => void;
}

export function createPlaceholderTrack(): PlaceholderTrack {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 180;
  const ctx = canvas.getContext("2d")!;

  const draw = () => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };
  draw();

  // Alguns navegadores só enviam quadro quando o canvas é redesenhado
  const timer = window.setInterval(draw, 1000);
  const track = canvas.captureStream(1).getVideoTracks()[0];

  return {
    track,
    dispose: () => {
      window.clearInterval(timer);
      track.stop();
    },
  };
}

/* ---------- Iniciais pro avatar ---------- */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/* ---------- Cor do avatar a partir do nome ---------- */
const AVATAR_COLORS = ["#7c3aed", "#9333ea", "#c026d3", "#3ba55c", "#faa61a", "#ed4245", "#1abc9c"];

export function avatarColor(name: string): string {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}