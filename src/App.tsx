import { useEffect, useState } from "react";
import { companionLine } from "./lib/companion";
import type { Entry } from "./types";
import { useStore } from "./store/StoreProvider";
import { Toast, useToast } from "./hooks/useToast";
import { useTheme } from "./hooks/useTheme";
import { useLaunchAction } from "./hooks/useLaunchAction";
import { useAchievementToasts } from "./hooks/useAchievementToasts";
import { useSync } from "./sync/useSync";
import { useInstallPrompt } from "./hooks/useInstallPrompt";
import { deleteOrphanPhotoBlobs } from "./store/photoStore";
import { isDemoRequest } from "./store/persistence";
import TopBar from "./components/TopBar";
import Dock, { type Tab } from "./components/Dock";
import SheetRouter from "./components/sheets/SheetRouter";
import type { ActiveSheet } from "./components/sheets/types";
import OnboardingView from "./views/onboarding/OnboardingView";
import HomeView from "./views/home/HomeView";
import TrendsView, { type TrendPanelKey } from "./views/trends/TrendsView";
import HistoryView from "./views/history/HistoryView";
import HelpView from "./views/help/HelpView";
import SettingsView from "./views/settings/SettingsView";
import ReportView from "./views/report/ReportView";

function sheetForEntry(entry: Entry): ActiveSheet {
  switch (entry.kind) {
    case "daily":
      return { kind: "daily", day: entry.item.day };
    case "shot":
      return { kind: "shot", existing: entry.item };
    case "weight":
      return { kind: "weight", existing: entry.item };
    case "effect":
      return { kind: "effect", existing: entry.item };
    case "measure":
      return { kind: "measure", existing: entry.item };
    case "photo":
      return { kind: "photo", existing: entry.item };
    case "win":
      return { kind: "win", existing: entry.item };
    case "pastFull":
      return { kind: "pastFull", existing: entry.item };
    case "activity":
      return { kind: "activity", existing: entry.item };
    case "vitals":
      return { kind: "vitals", existing: entry.item };
  }
}

export default function App() {
  const { data, dispatch } = useStore();
  const { toast, showToast, dismissToast } = useToast();
  const [tab, setTab] = useState<Tab>("home");
  const [trendsPanel, setTrendsPanel] = useState<TrendPanelKey>("weight");
  const [inSettings, setInSettings] = useState(false);
  const [inReport, setInReport] = useState(false);
  const [sheet, setSheet] = useState<ActiveSheet>(null);
  useTheme(data.settings.theme ?? "auto");
  useAchievementToasts(data, showToast, dispatch);
  const sync = useSync(data, dispatch);
  const installPrompt = useInstallPrompt();

  // Home-screen shortcuts / notification taps: open straight into the right sheet.
  useLaunchAction((action) => {
    if (action === "checkin") {
      setSheet({ kind: "daily" });
    } else {
      setSheet({ kind: action });
    }
  });

  // The dock and gear are reachable from any scroll depth — a fresh view starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, inSettings, inReport]);

  // Photos deleted (and not undone) leave their pixels behind until the next launch.
  useEffect(() => {
    if (!isDemoRequest()) void deleteOrphanPhotoBlobs(data.photos.map((p) => p.id));
    // once per launch — deliberately not reacting to later photo changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!data.onboarded) return <OnboardingView installPrompt={installPrompt} sync={sync} />;
  if (inReport) return <ReportView onBack={() => setInReport(false)} />;

  const goTo = (nextTab: Tab) => {
    setInSettings(false);
    if (nextTab === "trends") setTrendsPanel("weight");
    setTab(nextTab);
  };
  const openTrends = (panel: TrendPanelKey = "weight") => {
    setTrendsPanel(panel);
    setInSettings(false);
    setTab("trends");
  };

  return (
    <div className="app">
      <TopBar name={data.settings.name} inSettings={inSettings} onToggleSettings={() => setInSettings((s) => !s)} line={companionLine(data)} />

      {inSettings ? (
        <SettingsView showToast={showToast} onOpenReport={() => setInReport(true)} sync={sync} />
      ) : (
        <>
          {tab === "home" && (
            <HomeView
              installPrompt={installPrompt}
              onLogShot={() => setSheet({ kind: "shot" })}
              onLogDaily={(day) => setSheet({ kind: "daily", day })}
              onLogActivity={() => setSheet({ kind: "activity", c25kDraft: true })}
              onSeeTrends={openTrends}
              onSeeHistory={() => goTo("history")}
              sync={sync}
              showToast={showToast}
              onAddPhoto={() => setSheet({ kind: "photo" })}
              onLogMeasure={() => setSheet({ kind: "measure" })}
              onLogCalories={() => setSheet({ kind: "calories" })}
              onOpenSettings={() => setInSettings(true)}
              onEdit={(entry) => setSheet(sheetForEntry(entry))}
            />
          )}
          {tab === "trends" && (
            <TrendsView
              key={trendsPanel}
              initialPanel={trendsPanel}
              onAddPhoto={() => setSheet({ kind: "photo" })}
              onEditPhoto={(photo) => setSheet({ kind: "photo", existing: photo })}
              onEditMarker={(marker) => setSheet({ kind: "tapeMarker", existing: marker })}
              showToast={showToast}
            />
          )}
          {tab === "history" && <HistoryView onEdit={(entry) => setSheet(sheetForEntry(entry))} />}
          {tab === "help" && <HelpView />}
        </>
      )}

      <Dock tab={tab} onTab={goTo} onAdd={() => setSheet({ kind: "menu" })} />
      <SheetRouter
        sheet={sheet}
        onClose={() => setSheet(null)}
        onOpen={(kind) => setSheet({ kind })}
        onDone={(message, undo) => showToast(message, undo ? { label: "Undo", onClick: undo } : undefined)}
      />
      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
