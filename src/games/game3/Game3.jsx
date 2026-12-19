import { SLOT_CHOOSER_BACKGROUND_SRC } from "../../config/gameAssets.js";
import GameShell from "../../components/gameShell/GameShell.jsx";
import Header from "../../components/header/Header.jsx";
import StartupLoader from "../../components/startupLoader/StartupLoader.jsx";
import { useGame3 } from "../../hooks/useGame3.js";
import "./Game3.css";

export default function Game3({ slotId, onBack }) {
  const { assetsReady, controller } = useGame3(slotId);

  if (!assetsReady) return <StartupLoader backgroundSrc={SLOT_CHOOSER_BACKGROUND_SRC} ready={false} leaving={false} />;

  return (
    <>
      <Header
        doublingActive={controller.derived.isVisualDoubling}
        infoActive={controller.state.showPaytable}
        infoDisabled={controller.derived.isBusy}
        menuOpen={controller.state.showGameMenu}
        onInfo={controller.actions.loadPaytable}
        onMenuOpen={() => controller.actions.setShowGameMenu(true)}
        onBackToSlots={onBack}
        onSoundToggle={controller.actions.toggleSound}
        onViewToggle={controller.actions.toggleVisualMode}
        soundEnabled={controller.state.soundEnabled}
        viewSwitchDisabled={controller.derived.viewSwitchDisabled}
        visualMode={controller.state.visualMode}
      />
      <GameShell controller={controller} onBackToSlots={onBack} />
    </>
  );
}
