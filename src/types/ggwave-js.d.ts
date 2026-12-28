declare module 'ggwave-js' {
  export interface GGWaveParameters {
    payloadLength: number;
    sampleRateInp: number;
    sampleRateOut: number;
    sampleRate: number;
    samplesPerFrame: number;
    soundMarkerThreshold: number;
    sampleFormatInp: number;
    sampleFormatOut: number;
    operatingMode: number;
  }

  export const GGWAVE_OPERATING_MODE_RX: number;
  export const GGWAVE_OPERATING_MODE_TX: number;
  export const GGWAVE_OPERATING_MODE_RX_AND_TX: number;
  export const GGWAVE_OPERATING_MODE_TX_ONLY_TONES: number;
  export const GGWAVE_OPERATING_MODE_USE_DSS: number;

  export const ProtocolId: Readonly<{
    GGWAVE_PROTOCOL_AUDIBLE_NORMAL: number;
    GGWAVE_PROTOCOL_AUDIBLE_FAST: number;
    GGWAVE_PROTOCOL_AUDIBLE_FASTEST: number;
    GGWAVE_PROTOCOL_ULTRASOUND_NORMAL: number;
    GGWAVE_PROTOCOL_ULTRASOUND_FAST: number;
    GGWAVE_PROTOCOL_ULTRASOUND_FASTEST: number;
    GGWAVE_PROTOCOL_DT_NORMAL: number;
    GGWAVE_PROTOCOL_DT_FAST: number;
    GGWAVE_PROTOCOL_DT_FASTEST: number;
    GGWAVE_PROTOCOL_MT_NORMAL: number;
    GGWAVE_PROTOCOL_MT_FAST: number;
    GGWAVE_PROTOCOL_MT_FASTEST: number;
  }>;

  export class GGWave {
    constructor(params: GGWaveParameters);
    initTx(data: string | Uint8Array, protocolId: number, volume: number): boolean;
    encode(): Float32Array | null;
    decode(waveform: Float32Array): void;
    rxTakeData(): Uint8Array | null;
  }

  export function getDefaultParameters(): GGWaveParameters;
}
