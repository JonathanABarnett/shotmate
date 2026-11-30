import type { ActivityEntry, EffectEntry, MeasurementEntry, PastFullEntry, PhotoEntry, Shot, TapeMarker, VitalsEntry, WeightEntry, WinEntry } from "../../types";

export interface EntrySheetProps {
  onClose: () => void;
  /** report a success message for the toast; pass an undo to offer one-tap restore */
  onDone: (message: string, undo?: () => void) => void;
}

export type ActiveSheet =
  | null
  | { kind: "menu" }
  | { kind: "daily"; day?: number }
  | { kind: "shot"; existing?: Shot }
  | { kind: "weight"; existing?: WeightEntry }
  | { kind: "calories" }
  | { kind: "effect"; existing?: EffectEntry }
  | { kind: "measure"; existing?: MeasurementEntry }
  | { kind: "photo"; existing?: PhotoEntry }
  | { kind: "win"; existing?: WinEntry }
  | { kind: "pastFull"; existing?: PastFullEntry }
  | { kind: "tapeMarker"; existing?: TapeMarker }
  | { kind: "activity"; existing?: ActivityEntry; c25kDraft?: boolean }
  | { kind: "vitals"; existing?: VitalsEntry };
