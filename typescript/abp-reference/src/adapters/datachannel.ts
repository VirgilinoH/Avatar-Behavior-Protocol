/**
 * ABP Reference — adapters/datachannel.ts
 * Transporte ABP sobre o data channel do LiveKit (WebRTC), sem depender do SDK: basta um objeto
 * com `publishData` e os eventos `dataReceived` / `disconnected` do `Room`.
 *
 * Assinaturas conferidas no código de livekit-client 2.26.3 e @livekit/rtc-node 1.2.4:
 * `dataReceived(payload, participant?, kind?, topic?, ...)` e `participantDisconnected(participant)`,
 * iguais nos dois. O destino muda de nome: `destinationIdentities` (livekit-client) e
 * `destination_identities` (rtc-node); enviamos os dois.
 *
 * O transporte é ligado a um único par (`peerIdentity`): o que vem de outros é descartado e o que
 * sai vai só para ele.
 *
 * Quando o par sai, o transporte fecha de vez: depois que ele voltar à sala, o app precisa criar
 * um transporte novo e chamar `runtime.connect` para retomar (control/resume).
 *
 * Limite: o pacote confiável do LiveKit é documentado como até 15 KiB; não há fragmentação aqui.
 */

import { AbpTransport } from "../core/transport.js";

const TOPIC = "abp";

type Peer = { identity?: string };
type DataListener = (payload: Uint8Array, participant?: Peer, kind?: unknown, topic?: string) => void;
type LeaveListener = (participant: Peer) => void;
type PublishOptions = {
  reliable: boolean;
  topic: string;
  destinationIdentities?: string[];
  destination_identities?: string[];
};

export interface DataRoomEvents {
  on(event: "dataReceived", listener: DataListener): unknown;
  on(event: "disconnected", listener: () => void): unknown;
  on(event: "participantDisconnected", listener: LeaveListener): unknown;
  off(event: "dataReceived", listener: DataListener): unknown;
  off(event: "disconnected", listener: () => void): unknown;
  off(event: "participantDisconnected", listener: LeaveListener): unknown;
}

export interface DataRoom extends DataRoomEvents {
  publishData(data: Uint8Array, opts: PublishOptions): unknown;
}

/** No LiveKit o `publishData` fica em `room.localParticipant`, não no `Room`. */
export function fromLiveKitRoom(
  room: DataRoomEvents & {
    localParticipant?: { publishData(data: Uint8Array, opts: PublishOptions): unknown };
  },
): DataRoom {
  return {
    publishData: (data, opts) => {
      if (!room.localParticipant) throw new Error("room not connected: no localParticipant");
      return room.localParticipant.publishData(data, opts);
    },
    on: room.on.bind(room),
    off: room.off.bind(room),
  };
}

export class DataChannelTransport implements AbpTransport {
  private _open = true;
  private messageHandlers: ((raw: string) => void)[] = [];
  private closeHandlers: (() => void)[] = [];
  private encoder = new TextEncoder();
  private decoder = new TextDecoder();
  private onError: (err: unknown) => void;

  private readonly handleData: DataListener = (payload, participant, _kind, topic) => {
    if (!this._open || topic !== TOPIC || participant?.identity !== this.peerIdentity) return;
    const raw = this.decoder.decode(payload);
    for (const h of this.messageHandlers) h(raw);
  };

  private readonly handleDisconnected = () => this.close();

  private readonly handleParticipantLeft: LeaveListener = (participant) => {
    if (participant.identity === this.peerIdentity) this.close();
  };

  constructor(
    private room: DataRoom,
    private readonly peerIdentity: string,
    opts: { onError?: (err: unknown) => void } = {},
  ) {
    this.onError = opts.onError ?? ((err) => console.warn("ABP data channel: falha ao publicar", err));
    room.on("dataReceived", this.handleData);
    room.on("disconnected", this.handleDisconnected);
    room.on("participantDisconnected", this.handleParticipantLeft);
  }

  get isOpen(): boolean {
    return this._open;
  }

  send(raw: string): void {
    if (!this._open) return;
    // publishData é assíncrono no SDK: falha (ex.: pacote grande demais) não pode ficar sem tratamento.
    try {
      const result = this.room.publishData(this.encoder.encode(raw), {
        reliable: true,
        topic: TOPIC,
        destinationIdentities: [this.peerIdentity],
        destination_identities: [this.peerIdentity],
      });
      Promise.resolve(result).catch(this.onError);
    } catch (err) {
      this.onError(err);
    }
  }

  /** Só desliga o ABP da sala; a sala continua conectada (ela também leva o áudio). */
  close(_code = 1000, _reason = ""): void {
    if (!this._open) return;
    this._open = false;
    this.room.off("dataReceived", this.handleData);
    this.room.off("disconnected", this.handleDisconnected);
    this.room.off("participantDisconnected", this.handleParticipantLeft);
    queueMicrotask(() => {
      for (const h of this.closeHandlers) h();
    });
  }

  onMessage(handler: (raw: string) => void): void {
    this.messageHandlers.push(handler);
  }

  onClose(handler: () => void): void {
    this.closeHandlers.push(handler);
  }
}
