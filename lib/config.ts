// lib/config.ts

/* ---------- Identidade ---------- */
export const APP_NAME_TOP = "Dark Hell";
export const APP_NAME_BOTTOM = "Meet";
export const APP_TITLE = `${APP_NAME_TOP} ${APP_NAME_BOTTOM}`;

/* ---------- Conexão ---------- */
// Prefixo dos IDs no servidor gratuito do PeerJS (evita colidir com outros apps)
export const PEER_PREFIX = "darkhell-meet-";

// Tamanho do código da sala
export const ROOM_CODE_LENGTH = 6;

// Caracteres usados no código (sem 0/o, 1/l/i pra não confundir)
export const ROOM_CODE_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";

// Todo mundo se conecta com todo mundo, então mais de ~4 pessoas pesa no upload
export const MAX_PEOPLE = 15;

// Servidores STUN: descobrem o IP público pra conexão direta.
// Se a conexão falhar no 4G/5G, é aqui que entra um servidor TURN depois.
export const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

/* ---------- Qualidade de envio de vídeo ---------- */
export type DegradationPref =
  | "balanced"
  | "maintain-framerate"
  | "maintain-resolution";

export interface SendProfile {
  fps: number;
  bitrate: number; // bits por segundo, por pessoa assistindo
  pref: DegradationPref; // o que sacrificar quando a rede apertar
}

export type QualityKey = "fluido" | "equilibrado" | "nitido";

export interface QualityMode extends SendProfile {
  label: string;
  desc: string;
  width: number | null; // null = resolução máxima da tela
  height: number | null;
  hint: "motion" | "detail";
}

// Modos usados no compartilhamento de tela
export const QUALITY_MODES: Record<QualityKey, QualityMode> = {
  fluido: {
    label: "Fluido",
    desc: "60 fps · 720p",
    fps: 60,
    width: 1280,
    height: 720,
    hint: "motion",
    pref: "maintain-framerate",
    bitrate: 6_000_000,
  },
  equilibrado: {
    label: "Equilibrado",
    desc: "60 fps · 1080p",
    fps: 60,
    width: 1920,
    height: 1080,
    hint: "motion",
    pref: "balanced",
    bitrate: 10_000_000,
  },
  nitido: {
    label: "Nítido",
    desc: "30 fps · máx.",
    fps: 30,
    width: null,
    height: null,
    hint: "detail",
    pref: "maintain-resolution",
    bitrate: 8_000_000,
  },
};

export const QUALITY_ORDER: QualityKey[] = ["fluido", "equilibrado", "nitido"];
export const DEFAULT_QUALITY: QualityKey = "fluido";

// Perfil da câmera
export const CAMERA_PROFILE: SendProfile = {
  fps: 30,
  bitrate: 2_500_000,
  pref: "balanced",
};

// Quando não tem câmera nem tela ligada (só a imagem preta de reserva)
export const IDLE_PROFILE: SendProfile = {
  fps: 1,
  bitrate: 100_000,
  pref: "balanced",
};

/* ---------- Ping ---------- */
export const PING_GOOD = 120; // abaixo disso: verde
export const PING_OK = 200; // abaixo disso: amarelo, acima: vermelho

/* ---------- Detecção de fala ---------- */
export const SPEAKING_THRESHOLD = 0.04; // volume mínimo pra acender o anel verde

/* ---------- Armazenamento local ---------- */
export const STORAGE_KEYS = {
  name: "dhm-nome",
  quality: "dhm-qualidade",
} as const;