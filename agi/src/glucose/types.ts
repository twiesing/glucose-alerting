export type Trend =
  | "stark steigend"
  | "steigend"
  | "stabil"
  | "fallend"
  | "stark fallend";

export interface Reading {
  when: Date;
  mgdl: number;
}

export interface History {
  readings: Reading[];
  trend: Trend;
}
