// lib/room.ts
import type Peer from "peerjs";
import type { DataConnection, MediaConnection } from "peerjs";
import {
  CAMERA_PROFILE,
  ICE_SERVERS,
  IDLE_PROFILE,
  MAX_PEOPLE,
  PEER_PREFIX,
  QUALITY_MODES,
  type QualityKey,
  type SendProfile,
} from "./config";
import { canShareScreen, createPlaceholderTrack, type PlaceholderTrack } from "./media";

/* ---------- Tipos ---------- */
export type RoomStatus = "connecting" | "ready" | "not-found" | "id-taken" | "full" | "error";

export interface Participant {
  id: string;
  name: string;
  mic: boolean;
  cam: boolean;
  screen: boolean;
  stream: MediaStream | null; // áudio + câmera
  screenStream: MediaStream | null; // só a tela
  rtt: number | null; // ping em ms
  fps: number | null; // quadros/s chegando
  relay: boolean; // conexão passando pelo servidor TURN
}

interface PeerEntry extends Participant {
  conn: DataConnection | null;
  call: MediaConnection | null;
  trackKey: string; // evita recriar os streams à toa
  initiator: boolean; // fui eu que liguei pra essa pessoa?
  lastSeen: number; // último sinal de vida recebido
  mediaBadSince: number; // desde quando o áudio/vídeo não está conectado
  retries: number;
  gaveUp: boolean;
}

export interface SelfState {
  name: string;
  mic: boolean;
  cam: boolean;
  screen: boolean;
  micAvailable: boolean;
}

export interface RoomNotice {
  id: number;
  text: string;
}

export interface RoomOptions {
  code: string;
  isHost: boolean;
  name: string;
  quality: QualityKey;
}

type Message =
  | { type: "state"; name: string; mic: boolean; cam: boolean; screen: boolean }
  | { type: "peers"; ids: string[] }
  | { type: "full" }
  | { type: "hb" };

type StatsEntry = RTCStats & {
  selectedCandidatePairId?: string;
  state?: string;
  currentRoundTripTime?: number;
  kind?: string;
  framesPerSecond?: number;
  localCandidateId?: string;
  remoteCandidateId?: string;
  candidateType?: string;
};

// Posição de cada vídeo na conexão (sempre nessa ordem)
const CAM_SLOT = 0;
const SCREEN_SLOT = 1;

// Câmera mais leve enquanto a tela também está sendo enviada
const CAMERA_WITH_SCREEN_PROFILE: SendProfile = {
  fps: 24,
  bitrate: 800_000,
  pref: "balanced",
};

// Saúde da conexão
const HEARTBEAT_EVERY_TICKS = 2; // manda sinal de vida a cada 2s
const PEER_TIMEOUT_MS = 10_000; // sem sinal por 10s = saiu
const CONNECT_TIMEOUT_MS = 15_000; // conexão que nunca abriu
const MEDIA_TIMEOUT_MS = 12_000; // áudio/vídeo travado
const MAX_MEDIA_RETRIES = 3;
const JOIN_TIMEOUT_MS = 20_000; // tempo máximo pra entrar na sala
const TURN_FETCH_TIMEOUT_MS = 5_000; // tempo máximo pra buscar o TURN

// Transceivers de vídeo na ordem em que foram negociados
function videoTransceivers(pc: RTCPeerConnection): RTCRtpTransceiver[] {
  return pc.getTransceivers().filter((t) => t.receiver.track?.kind === "video");
}

/* ---------- Sala ---------- */
export class Room {
  readonly code: string;
  readonly isHost: boolean;
  readonly hostId: string;

  quality: QualityKey;
  status: RoomStatus = "connecting";
  errorMessage = "";
  notice: RoomNotice | null = null;
  self: SelfState;
  usingTurn = false; // o servidor TURN está disponível nesta sessão

  audioContext: AudioContext | null = null;
  micStream: MediaStream | null = null;
  preview: MediaStream | null = null; // sua câmera
  screenPreview: MediaStream | null = null; // sua tela

  private peer: Peer | null = null;
  private peers = new Map<string, PeerEntry>();
  private listeners = new Set<() => void>();
  private version = 0;

  private outStream: MediaStream | null = null;
  private audioTrack: MediaStreamTrack | null = null;
  private destination: MediaStreamAudioDestinationNode | null = null;
  private micGain: GainNode | null = null;

  private camPlaceholder: PlaceholderTrack | null = null;
  private screenPlaceholder: PlaceholderTrack | null = null;
  private camSlotTrack: MediaStreamTrack | null = null;
  private screenSlotTrack: MediaStreamTrack | null = null;

  private camTrack: MediaStreamTrack | null = null;
  private screenStream: MediaStream | null = null;
  private screenAudioSource: MediaStreamAudioSourceNode | null = null;

  private timer: number | null = null;
  private joinTimer: number | null = null;
  private tick = 0;
  private joinedHost = false;
  private closed = false;
  private tunedCalls = new WeakSet<MediaConnection>();

  constructor({ code, isHost, name, quality }: RoomOptions) {
    this.code = code;
    this.isHost = isHost;
    this.hostId = PEER_PREFIX + code;
    this.quality = quality;
    this.self = { name, mic: false, cam: false, screen: false, micAvailable: false };
  }

  /* ---------- Integração com React ---------- */
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getVersion = () => this.version;

  private emit() {
    this.version++;
    this.listeners.forEach((fn) => fn());
  }

  get participants(): Participant[] {
    return [...this.peers.values()].map(
      ({
        conn: _conn,
        call: _call,
        trackKey: _key,
        initiator: _init,
        lastSeen: _seen,
        mediaBadSince: _bad,
        retries: _retries,
        gaveUp: _gaveUp,
        ...p
      }) => p,
    );
  }

  /* ---------- Início ---------- */
  async start() {
    try {
      await this.setupMedia();
    } catch {
      this.fail("Não foi possível iniciar o áudio neste navegador.");
      return;
    }

    // Se não entrar em 20s, mostra erro em vez de ficar carregando pra sempre
    this.joinTimer = window.setTimeout(() => {
      if (this.closed || this.status !== "connecting") return;
      this.fail(
        this.isHost
          ? "Não foi possível criar a sala. Confira sua internet e tente de novo."
          : "Não foi possível conectar à sala. A rede de alguém pode estar bloqueando a conexão. Tentem de novo em instantes.",
      );
      this.teardown();
    }, JOIN_TIMEOUT_MS);

    // Servidores STUN + TURN (se a função do Netlify responder)
    const iceServers = await this.loadIceServers();
    if (this.closed) return;

    // Importa o PeerJS só no navegador (evita erro no build do Next)
    const { default: PeerCtor } = await import("peerjs");
    if (this.closed) return;

    const options = { config: { iceServers } };
    const peer = this.isHost ? new PeerCtor(this.hostId, options) : new PeerCtor(options);
    this.peer = peer;

    peer.on("open", () => {
      if (this.isHost) {
        this.status = "ready";
        this.emit();
      } else {
        this.connectTo(this.hostId);
      }
    });

    peer.on("connection", (conn) => this.handleConn(conn));

    // Chegou ligação (nova ou refeita): atende e descarta a antiga
    peer.on("call", (call) => {
      const old = this.peers.get(call.peer)?.call;
      call.answer(this.outStream!);
      this.handleCall(call);
      if (old && old !== call) old.close();
    });

    peer.on("disconnected", () => {
      if (!this.closed && !peer.destroyed) peer.reconnect();
    });

    peer.on("error", (err) => {
      const type = String(err.type);
      if (type === "peer-unavailable") {
        const id = String(err.message).split(" ").pop() ?? "";
        if (id === this.hostId && !this.joinedHost) {
          this.status = "not-found";
          this.emit();
        }
        this.remove(id);
        return;
      }
      if (type === "unavailable-id") {
        this.status = "id-taken";
        this.emit();
        return;
      }
      if (type === "network" || type === "server-error" || type === "socket-error") {
        this.showNotice("Problema de conexão com o servidor. Tentando de novo…");
        return;
      }
      console.warn("[room]", type, err);
    });

    // Relógio da sala: ping, sinal de vida e checagem de conexões travadas
    this.timer = window.setInterval(() => {
      this.tick++;
      if (this.tick % HEARTBEAT_EVERY_TICKS === 0) this.sendHeartbeat();
      this.checkHealth();
      void this.pollStats();
    }, 1000);
  }

  // Busca as credenciais temporárias do TURN na função do Netlify
  private async loadIceServers(): Promise<RTCIceServer[]> {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), TURN_FETCH_TIMEOUT_MS);
    try {
      const res = await fetch("/api/turn", { cache: "no-store", signal: controller.signal });
      if (res.ok) {
        const data = (await res.json()) as { iceServers?: RTCIceServer[] };
        if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
          this.usingTurn = true;
          return [...ICE_SERVERS, ...data.iceServers];
        }
      }
    } catch {
      /* sem TURN (ex.: rodando local), segue só com STUN */
    } finally {
      window.clearTimeout(timeout);
    }
    return ICE_SERVERS;
  }

  private async setupMedia() {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioContext = new Ctx();
    await this.audioContext.resume().catch(() => {});

    // Tudo que você manda de áudio (mic + som da tela) passa por esse "mixer"
    this.destination = this.audioContext.createMediaStreamDestination();
    this.micGain = this.audioContext.createGain();
    this.micGain.connect(this.destination);
    this.audioTrack = this.destination.stream.getAudioTracks()[0];

    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      this.audioContext.createMediaStreamSource(this.micStream).connect(this.micGain);
      this.self.mic = true;
      this.self.micAvailable = true;
    } catch {
      this.micGain.gain.value = 0;
      this.showNotice("Microfone não liberado. Você entrou só ouvindo.");
    }

    // Dois "espaços" de vídeo, começando com imagem preta
    this.camPlaceholder = createPlaceholderTrack();
    this.screenPlaceholder = createPlaceholderTrack();
    this.camSlotTrack = this.camPlaceholder.track;
    this.screenSlotTrack = this.screenPlaceholder.track;
    this.preview = new MediaStream([this.camSlotTrack]);
    this.rebuildOutStream();
  }

  // Sempre na ordem: áudio, câmera, tela
  private rebuildOutStream() {
    this.outStream = new MediaStream([this.audioTrack!, this.camSlotTrack!, this.screenSlotTrack!]);
  }

  /* ---------- Conexões ---------- */
  private entry(id: string): PeerEntry {
    let e = this.peers.get(id);
    if (!e) {
      e = {
        id,
        name: "Conectando…",
        mic: false,
        cam: false,
        screen: false,
        stream: null,
        screenStream: null,
        rtt: null,
        fps: null,
        relay: false,
        conn: null,
        call: null,
        trackKey: "",
        initiator: false,
        lastSeen: Date.now(),
        mediaBadSince: 0,
        retries: 0,
        gaveUp: false,
      };
      this.peers.set(id, e);
    }
    return e;
  }

  private connectTo(id: string) {
    if (!this.peer || this.closed || id === this.peer.id) return;
    if (this.peers.get(id)?.conn) return;
    const e = this.entry(id);
    e.initiator = true;
    const conn = this.peer.connect(id, { reliable: true });
    this.handleConn(conn);
    const call = this.peer.call(id, this.outStream!);
    this.handleCall(call);
  }

  private handleConn(conn: DataConnection) {
    const e = this.entry(conn.peer);
    e.conn = conn;

    conn.on("open", () => {
      // Sala cheia: o anfitrião recusa
      if (this.isHost && this.peers.size > MAX_PEOPLE - 1) {
        conn.send({ type: "full" } satisfies Message);
        window.setTimeout(() => this.remove(conn.peer, true), 500);
        return;
      }

      const current = this.peers.get(conn.peer);
      if (current) current.lastSeen = Date.now();

      if (conn.peer === this.hostId) {
        this.joinedHost = true;
        this.status = "ready";
      }

      // O anfitrião passa a lista de quem já está na sala pro novato
      if (this.isHost) {
        conn.send({ type: "peers", ids: this.connectedIds(conn.peer) } satisfies Message);
      }

      conn.send(this.stateMessage());
      this.emit();
    });

    conn.on("data", (data) => this.onMessage(conn.peer, data as Message));

    // Só remove se essa ainda for a conexão atual da pessoa
    const onClose = () => {
      if (this.peers.get(conn.peer)?.conn === conn) this.remove(conn.peer);
    };
    conn.on("close", onClose);
    conn.on("error", onClose);
  }

  private handleCall(call: MediaConnection) {
    const e = this.entry(call.peer);
    e.call = call;
    e.trackKey = "";
    e.mediaBadSince = 0;

    call.on("stream", () => {
      this.refreshRemoteStreams(call.peer);
      this.tuneCall(call);
    });
    call.on("close", () => this.onCallClosed(call));
    call.on("error", () => this.onCallClosed(call));

    call.peerConnection?.addEventListener("track", () => this.refreshRemoteStreams(call.peer));

    this.tuneCall(call);
  }

  private onCallClosed(call: MediaConnection) {
    const e = this.peers.get(call.peer);
    if (!e || e.call !== call) return; // ligação antiga, já foi trocada

    e.call = null;
    e.stream = null;
    e.screenStream = null;
    e.trackKey = "";
    e.rtt = null;
    e.fps = null;
    e.relay = false;

    // Se os dados ainda estão abertos, quem ligou refaz a chamada no checkHealth
    if (!e.conn?.open) this.remove(e.id);
    else this.emit();
  }

  // Separa o que chega: [áudio + câmera] e [tela]
  private refreshRemoteStreams(id: string) {
    const e = this.peers.get(id);
    const pc = e?.call?.peerConnection;
    if (!e || !pc) return;

    const audio = pc.getTransceivers().find((t) => t.receiver.track?.kind === "audio")?.receiver.track;
    const videos = videoTransceivers(pc).map((t) => t.receiver.track);
    const cam = videos[CAM_SLOT];
    const screen = videos[SCREEN_SLOT];

    const key = [audio?.id, cam?.id, screen?.id].join("|");
    if (key === e.trackKey) return;
    e.trackKey = key;

    const main = [audio, cam].filter((t): t is MediaStreamTrack => !!t);
    e.stream = main.length ? new MediaStream(main) : null;
    e.screenStream = screen ? new MediaStream([screen]) : null;
    this.emit();
  }

  private onMessage(from: string, msg: Message) {
    if (!msg || typeof msg !== "object") return;

    const e = this.peers.get(from);
    if (e) e.lastSeen = Date.now(); // qualquer mensagem conta como sinal de vida

    if (msg.type === "hb") return;

    if (msg.type === "state") {
      if (!e) return;
      e.name = String(msg.name || "Sem nome").slice(0, 32);
      e.mic = !!msg.mic;
      e.cam = !!msg.cam;
      e.screen = !!msg.screen;
      this.emit();
    } else if (msg.type === "peers" && Array.isArray(msg.ids)) {
      msg.ids.forEach((id) => this.connectTo(id));
    } else if (msg.type === "full") {
      this.status = "full";
      this.teardown();
      this.emit();
    }
  }

  private connectedIds(exclude: string): string[] {
    return [...this.peers.values()]
      .filter((e) => e.id !== exclude && e.conn?.open)
      .map((e) => e.id);
  }

  private remove(id: string, silent = false) {
    const e = this.peers.get(id);
    if (!e) return;
    this.peers.delete(id);
    if (e.call) {
      const call = e.call;
      e.call = null;
      call.close();
    }
    if (e.conn) {
      const conn = e.conn;
      e.conn = null;
      conn.close();
    }

    // Se a pessoa já voltou com o mesmo nome, não avisa que "saiu"
    const rejoined = [...this.peers.values()].some((p) => p.name === e.name);

    if (!this.closed && !silent && !rejoined && e.name !== "Conectando…") {
      this.showNotice(`${e.name} saiu da reunião.`);
    }
    if (!this.closed && id === this.hostId && !this.isHost) {
      this.showNotice("Quem criou a sala saiu. Vocês continuam conectados, mas ninguém novo consegue entrar.");
    }
    this.emit();
  }

  /* ---------- Saúde da conexão ---------- */
  private sendHeartbeat() {
    const msg: Message = { type: "hb" };
    for (const e of this.peers.values()) {
      if (e.conn?.open) {
        try {
          e.conn.send(msg);
        } catch {
          /* conexão fechando */
        }
      }
    }
  }

  private checkHealth() {
    if (this.closed) return;
    const now = Date.now();

    for (const e of [...this.peers.values()]) {
      const open = !!e.conn?.open;

      // Nunca conectou ou parou de dar sinal: remove
      if (!open && now - e.lastSeen > CONNECT_TIMEOUT_MS) {
        this.remove(e.id);
        continue;
      }
      if (open && now - e.lastSeen > PEER_TIMEOUT_MS) {
        this.remove(e.id);
        continue;
      }
      if (!open) continue;

      // Áudio/vídeo: acompanha se está conectado
      const state = e.call?.peerConnection?.connectionState;
      if (state === "connected") {
        e.mediaBadSince = 0;
        e.retries = 0;
        e.gaveUp = false;
        continue;
      }
      if (!e.mediaBadSince) e.mediaBadSince = now;

      // Só quem iniciou a ligação refaz (evita os dois ligarem ao mesmo tempo)
      if (!e.initiator) continue;

      const failed = !e.call || state === "failed" || state === "closed";
      const stuck = now - e.mediaBadSince > MEDIA_TIMEOUT_MS;
      if (failed || stuck) this.recall(e);
    }
  }

  private recall(e: PeerEntry) {
    if (!this.peer || this.closed) return;

    if (e.retries >= MAX_MEDIA_RETRIES) {
      if (!e.gaveUp) {
        e.gaveUp = true;
        this.showNotice(`Não foi possível conectar o áudio e vídeo com ${e.name}. Tentem sair e entrar de novo.`);
      }
      return;
    }

    e.retries++;
    const old = e.call;
    e.call = null;
    old?.close();

    e.stream = null;
    e.screenStream = null;
    e.trackKey = "";
    e.rtt = null;
    e.fps = null;
    e.relay = false;
    e.mediaBadSince = Date.now();

    const call = this.peer.call(e.id, this.outStream!);
    this.handleCall(call);
    this.emit();
  }

  private stateMessage(): Message {
    const { name, mic, cam, screen } = this.self;
    return { type: "state", name, mic, cam, screen };
  }

  private broadcast() {
    const msg = this.stateMessage();
    for (const e of this.peers.values()) {
      if (e.conn?.open) e.conn.send(msg);
    }
  }

  /* ---------- Microfone ---------- */
  toggleMic() {
    if (!this.self.micAvailable || !this.micGain) return;
    this.self.mic = !this.self.mic;
    this.micGain.gain.value = this.self.mic ? 1 : 0;
    this.micStream?.getAudioTracks().forEach((t) => (t.enabled = this.self.mic));
    this.broadcast();
    this.emit();
  }

  /* ---------- Câmera ---------- */
  async toggleCamera() {
    if (this.self.cam) this.stopCamera();
    else await this.startCamera();
  }

  async startCamera() {
    if (this.self.cam) return;
    let track: MediaStreamTrack;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
          facingMode: "user",
        },
      });
      track = stream.getVideoTracks()[0];
    } catch {
      this.showNotice("Não foi possível acessar a câmera.");
      return;
    }

    track.onended = () => this.stopCamera();
    this.camTrack = track;
    this.self.cam = true;
    this.setSlotTrack(CAM_SLOT, track);
    this.preview = new MediaStream([track]);
    this.afterMediaChange();
  }

  stopCamera() {
    if (!this.self.cam) return;
    this.self.cam = false;
    this.setSlotTrack(CAM_SLOT, this.camPlaceholder!.track);
    this.preview = new MediaStream([this.camPlaceholder!.track]);
    this.camTrack?.stop();
    this.camTrack = null;
    this.afterMediaChange();
  }

  /* ---------- Tela ---------- */
  async toggleScreen() {
    if (this.self.screen) this.stopScreen();
    else await this.startScreen();
  }

  async startScreen(quality: QualityKey = this.quality) {
    if (!canShareScreen()) {
      this.showNotice("Este dispositivo não consegue compartilhar a tela. Use o PC.");
      return;
    }

    this.quality = quality;
    const mode = QUALITY_MODES[quality];
    const video: MediaTrackConstraints = { frameRate: { ideal: mode.fps, max: mode.fps } };
    if (mode.width && mode.height) {
      video.width = { max: mode.width };
      video.height = { max: mode.height };
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video, audio: true });
    } catch {
      return; // usuário cancelou
    }

    if (this.self.screen) this.stopScreen();

    const track = stream.getVideoTracks()[0];
    if ("contentHint" in track) track.contentHint = mode.hint;
    track.onended = () => this.stopScreen();

    // Som da aba/sistema vai junto com o seu microfone
    const audio = stream.getAudioTracks()[0];
    if (audio && this.audioContext && this.destination) {
      this.screenAudioSource = this.audioContext.createMediaStreamSource(new MediaStream([audio]));
      this.screenAudioSource.connect(this.destination);
    }

    this.screenStream = stream;
    this.self.screen = true;
    this.setSlotTrack(SCREEN_SLOT, track);
    this.screenPreview = new MediaStream([track]);
    this.afterMediaChange();
  }

  stopScreen() {
    if (!this.self.screen) return;
    this.self.screen = false;
    this.screenAudioSource?.disconnect();
    this.screenAudioSource = null;
    this.setSlotTrack(SCREEN_SLOT, this.screenPlaceholder!.track);
    this.screenPreview = null;
    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.screenStream = null;
    this.afterMediaChange();
  }

  /* ---------- Qualidade ---------- */
  async setQuality(quality: QualityKey) {
    this.quality = quality;
    const track = this.screenStream?.getVideoTracks()[0];
    if (this.self.screen && track) {
      const mode = QUALITY_MODES[quality];
      const c: MediaTrackConstraints = { frameRate: { ideal: mode.fps, max: mode.fps } };
      if (mode.width && mode.height) {
        c.width = { max: mode.width };
        c.height = { max: mode.height };
      }
      await track.applyConstraints(c).catch(() => {});
      if ("contentHint" in track) track.contentHint = mode.hint;
    }
    this.tuneAll();
    this.emit();
  }

  /* ---------- Troca de vídeo sem reconectar ---------- */
  private setSlotTrack(slot: number, track: MediaStreamTrack) {
    if (slot === CAM_SLOT) this.camSlotTrack = track;
    else this.screenSlotTrack = track;
    this.rebuildOutStream();

    for (const e of this.peers.values()) {
      const pc = e.call?.peerConnection;
      if (!pc) continue;
      const sender = videoTransceivers(pc)[slot]?.sender;
      sender?.replaceTrack(track).catch(() => {});
    }
  }

  private afterMediaChange() {
    this.tuneAll();
    this.broadcast();
    this.emit();
  }

  /* ---------- Ajuste de bitrate/FPS por vídeo ---------- */
  private profileFor(slot: number): SendProfile {
    if (slot === SCREEN_SLOT) {
      return this.self.screen ? QUALITY_MODES[this.quality] : IDLE_PROFILE;
    }
    if (!this.self.cam) return IDLE_PROFILE;
    return this.self.screen ? CAMERA_WITH_SCREEN_PROFILE : CAMERA_PROFILE;
  }

  private tuneAll() {
    for (const e of this.peers.values()) {
      if (e.call) this.tuneCall(e.call);
    }
  }

  private tuneCall(call: MediaConnection) {
    const pc = call.peerConnection;
    if (!pc) return;

    const apply = async () => {
      const transceivers = videoTransceivers(pc);
      for (let slot = 0; slot < transceivers.length; slot++) {
        const sender = transceivers[slot].sender;
        if (!sender.track) continue;
        const profile = this.profileFor(slot);
        const params = sender.getParameters() as RTCRtpSendParameters & {
          degradationPreference?: string;
        };
        if (!params.encodings || params.encodings.length === 0) continue;
        params.encodings[0].maxBitrate = profile.bitrate;
        params.encodings[0].maxFramerate = profile.fps;
        params.degradationPreference = profile.pref;
        try {
          await sender.setParameters(params);
        } catch {
          delete params.degradationPreference;
          try {
            await sender.setParameters(params);
          } catch {
            /* navegador não aceitou, segue com o padrão */
          }
        }
      }
    };

    if (pc.connectionState === "connected") void apply();

    if (!this.tunedCalls.has(call)) {
      this.tunedCalls.add(call);
      pc.addEventListener("connectionstatechange", () => {
        if (pc.connectionState === "connected") void apply();
      });
    }
  }

  /* ---------- Ping, FPS e tipo de conexão ---------- */
  private async pollStats() {
    let changed = false;

    for (const e of this.peers.values()) {
      const pc = e.call?.peerConnection;
      if (!pc) continue;
      try {
        const report = await pc.getStats();
        let pairId: string | undefined;
        let fallback: StatsEntry | null = null;
        let fps: number | null = null;

        report.forEach((r: StatsEntry) => {
          if (r.type === "transport" && r.selectedCandidatePairId) pairId = r.selectedCandidatePairId;
          if (r.type === "candidate-pair" && r.state === "succeeded" && r.currentRoundTripTime != null) {
            fallback = r;
          }
          // Mostra o vídeo mais fluido que está chegando (geralmente a tela)
          if (r.type === "inbound-rtp" && r.kind === "video" && r.framesPerSecond != null) {
            fps = Math.max(fps ?? 0, Math.round(r.framesPerSecond));
          }
        });

        const pair = ((pairId && report.get(pairId)) || fallback) as StatsEntry | null;
        const rtt = pair?.currentRoundTripTime != null ? Math.round(pair.currentRoundTripTime * 1000) : null;

        // Se algum lado do caminho escolhido é "relay", está passando pelo TURN
        let relay = false;
        if (pair) {
          const local = pair.localCandidateId
            ? (report.get(pair.localCandidateId) as StatsEntry | undefined)
            : undefined;
          const remote = pair.remoteCandidateId
            ? (report.get(pair.remoteCandidateId) as StatsEntry | undefined)
            : undefined;
          relay = local?.candidateType === "relay" || remote?.candidateType === "relay";
        }

        if (rtt !== e.rtt || fps !== e.fps || relay !== e.relay) {
          e.rtt = rtt;
          e.fps = fps;
          e.relay = relay;
          changed = true;
        }
      } catch {
        /* conexão fechando */
      }
    }

    if (changed) this.emit();
  }

  /* ---------- Avisos ---------- */
  showNotice(text: string) {
    this.notice = { id: Date.now(), text };
    this.emit();
  }

  clearNotice() {
    this.notice = null;
    this.emit();
  }

  private fail(message: string) {
    this.status = "error";
    this.errorMessage = message;
    this.emit();
  }

  /* ---------- Sair ---------- */
  private teardown() {
    const entries = [...this.peers.values()];
    this.peers.clear();
    entries.forEach((e) => {
      e.call?.close();
      e.conn?.close();
    });
    this.peer?.destroy();
    this.peer = null;
  }

  leave() {
    if (this.closed) return;
    this.closed = true;

    if (this.timer) window.clearInterval(this.timer);
    if (this.joinTimer) window.clearTimeout(this.joinTimer);
    this.teardown();

    this.camTrack?.stop();
    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.camPlaceholder?.dispose();
    this.screenPlaceholder?.dispose();
    this.audioContext?.close().catch(() => {});

    this.emit();
  }
}