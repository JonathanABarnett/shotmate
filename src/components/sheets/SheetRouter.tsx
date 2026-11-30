import type { EntryKind } from "../entryKinds";
import LogMenuSheet from "./LogMenuSheet";
import LogShotSheet from "./LogShotSheet";
import LogWeightSheet from "./LogWeightSheet";
import LogCaloriesSheet from "./LogCaloriesSheet";
import LogEffectSheet from "./LogEffectSheet";
import LogMeasureSheet from "./LogMeasureSheet";
import LogPhotoSheet from "./LogPhotoSheet";
import LogWinSheet from "./LogWinSheet";
import LogPastFullSheet from "./LogPastFullSheet";
import TapeMarkerSheet from "./TapeMarkerSheet";
import LogActivitySheet from "./LogActivitySheet";
import LogVitalsSheet from "./LogVitalsSheet";
import LogDailySheet from "./LogDailySheet";
import type { ActiveSheet } from "./types";

interface Props {
  sheet: ActiveSheet;
  onClose: () => void;
  onOpen: (kind: EntryKind) => void;
  onDone: (message: string, undo?: () => void) => void;
}

/** Renders whichever sheet is active — keeps App free of sheet wiring. */
export default function SheetRouter({ sheet, onClose, onOpen, onDone }: Props) {
  if (!sheet) return null;
  switch (sheet.kind) {
    case "daily":
      return <LogDailySheet onClose={onClose} onDone={onDone} day={sheet.day} />;
    case "menu":
      return <LogMenuSheet onClose={onClose} onPick={onOpen} />;
    case "shot":
      return <LogShotSheet onClose={onClose} onDone={onDone} existing={sheet.existing} />;
    case "weight":
      return <LogWeightSheet onClose={onClose} onDone={onDone} existing={sheet.existing} />;
    case "calories":
      return <LogCaloriesSheet onClose={onClose} onDone={onDone} />;
    case "effect":
      return <LogEffectSheet onClose={onClose} onDone={onDone} existing={sheet.existing} />;
    case "measure":
      return <LogMeasureSheet onClose={onClose} onDone={onDone} existing={sheet.existing} />;
    case "photo":
      return <LogPhotoSheet onClose={onClose} onDone={onDone} existing={sheet.existing} />;
    case "win":
      return <LogWinSheet onClose={onClose} onDone={onDone} existing={sheet.existing} />;
    case "pastFull":
      return <LogPastFullSheet onClose={onClose} onDone={onDone} existing={sheet.existing} />;
    case "tapeMarker":
      return <TapeMarkerSheet onClose={onClose} onDone={onDone} existing={sheet.existing} />;
    case "activity":
      return <LogActivitySheet onClose={onClose} onDone={onDone} existing={sheet.existing} c25kDraft={sheet.c25kDraft} />;
    case "vitals":
      return <LogVitalsSheet onClose={onClose} onDone={onDone} existing={sheet.existing} />;
  }
}
