export interface DripwriterSettings {
  text: string;
  wpm: number;
  speedVariance: number;
  typoRate: number;
  detourRate: number;
  breakFrequencySeconds: number;
  breakMinSeconds: number;
  breakMaxSeconds: number;
}

export interface TypingStatus {
  running: boolean;
  detail: string;
}

export type DripwriterMessage =
  | { type: "START_DRIP"; payload: DripwriterSettings }
  | { type: "RUN_DIAGNOSTICS" }
  | { type: "STOP_DRIP" }
  | { type: "GET_STATUS" };

export interface DripwriterResponse {
  ok: boolean;
  status: TypingStatus;
  error?: string;
}

export const DEFAULT_SETTINGS: DripwriterSettings = {
  text: "",
  wpm: 55,
  speedVariance: 35,
  typoRate: 8,
  detourRate: 4,
  breakFrequencySeconds: 45,
  breakMinSeconds: 5,
  breakMaxSeconds: 10
};
