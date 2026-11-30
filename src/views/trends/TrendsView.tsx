import { useState } from "react";
import type { PhotoEntry, TapeMarker } from "../../types";
import { useStore } from "../../store/StoreProvider";
import SegmentedControl from "../../components/SegmentedControl";
import WeightPanel from "./WeightPanel";
import ForecastCard from "./ForecastCard";
import InsightsPanel from "./InsightsPanel";
import LevelPanel from "./LevelPanel";
import DosePanel from "./DosePanel";
import BodyPanel from "./BodyPanel";
import BodySnapshot from "./BodySnapshot";
import TapeGoalCard from "./TapeGoalCard";
import VitalsPanel from "./VitalsPanel";
import PhotosCard from "./PhotosCard";
import ActivityPanel from "./ActivityPanel";
import EffectsPanel from "./EffectsPanel";
import CyclePanel from "./CyclePanel";
import TrainingFuelCard from "./TrainingFuelCard";

export type TrendPanelKey = "weight" | "cycles" | "insights" | "level" | "body" | "vitals" | "activity" | "effects";

const PANELS = [
  { key: "weight", label: "Weight" },
  { key: "cycles", label: "Shot cycles" },
  { key: "insights", label: "Insights" },
  { key: "level", label: "Medication" },
  { key: "body", label: "Body" },
  { key: "vitals", label: "Vitals" },
  { key: "activity", label: "Moves" },
  { key: "effects", label: "Feels" },
] as const;

interface Props {
  initialPanel?: TrendPanelKey;
  onAddPhoto: () => void;
  onEditPhoto: (photo: PhotoEntry) => void;
  /** open the tape-marker sheet — with a marker to edit it, without to add one */
  onEditMarker: (marker?: TapeMarker) => void;
  showToast: (message: string) => void;
}

export default function TrendsView({ initialPanel = "weight", onAddPhoto, onEditPhoto, onEditMarker, showToast }: Props) {
  const { data } = useStore();
  const [panel, setPanel] = useState<TrendPanelKey>(initialPanel);

  // The Vitals tab earns its spot with the first labs entry — logging it stays in the + menu.
  const panels = PANELS.filter((p) => p.key !== "vitals" || data.vitals.length > 0);
  const active: TrendPanelKey = panels.some((p) => p.key === panel) ? panel : "weight";

  return (
    <div className="view">
      <SegmentedControl
        ariaLabel="Trend charts"
        options={panels.map((p) => ({ key: p.key as TrendPanelKey, label: p.label }))}
        value={active}
        onChange={setPanel}
      />
      {active === "weight" && (
        <>
          <WeightPanel data={data} />
          <ForecastCard data={data} />
        </>
      )}
      {active === "insights" && <InsightsPanel data={data} />}
      {active === "cycles" && <CyclePanel data={data} />}
      {active === "level" && (
        <>
          <LevelPanel data={data} />
          <DosePanel data={data} />
        </>
      )}
      {active === "body" && (
        <>
          <BodySnapshot data={data} />
          <TapeGoalCard data={data} onEditMarker={onEditMarker} />
          <BodyPanel data={data} />
          <PhotosCard data={data} onAddPhoto={onAddPhoto} onEditPhoto={onEditPhoto} />
        </>
      )}
      {active === "vitals" && <VitalsPanel data={data} />}
      {active === "activity" && <><TrainingFuelCard data={data} /><ActivityPanel data={data} showToast={showToast} /></>}
      {active === "effects" && <EffectsPanel data={data} />}
    </div>
  );
}
