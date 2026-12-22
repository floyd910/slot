import { useEffect, useState } from "react";
import GameShell from "../components/gameShell/GameShell.jsx";
import Header from "../components/header/Header.jsx";
import { toGameColorVariables } from "../config/gameColors.js";
import { useSharedGame } from "../hooks/useSharedGame.js";
import { PORTRAIT_TABLET_QUERY } from "../hooks/useResponsiveGameLayout.js";
import "./game3/Game3.css";

const COMPACT_HEADER_QUERY = "(min-width: 640px) and (max-width: 1024px) and (orientation: landscape), " +
  "(max-width: 1024px) and (max-height: 500px) and (orientation: landscape), " +
  "(min-width: 1025px) and (max-width: 1366px) and (orientation: landscape) and (pointer: coarse)";

export default function SharedGame({ game, onBack }) {
  const { controller } = useSharedGame(game);
  const [compactHeader, setCompactHeader] = useState(() => window.matchMedia(COMPACT_HEADER_QUERY).matches);
  const [portraitTablet, setPortraitTablet] = useState(() => window.matchMedia(PORTRAIT_TABLET_QUERY).matches);
  const [headerJackpotTarget, setHeaderJackpotTarget] = useState(null);
  useEffect(() => {
    const query = window.matchMedia(COMPACT_HEADER_QUERY);
    const sync = () => setCompactHeader(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    const query = window.matchMedia(PORTRAIT_TABLET_QUERY);
    const sync = () => setPortraitTablet(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  return (
    <div
      className={`configured-game game--${game.id}`}
      data-game-id={game.id}
      style={toGameColorVariables(game.colors)}
    >
      <div style={{ visibility: controller.state.status !== "guest" && controller.state.startupLoaderVisible ? "hidden" : "visible" }}>
        <Header
        compactHeader={compactHeader}
        iconOnlyControls={compactHeader || portraitTablet}
        jackpotTargetRef={setHeaderJackpotTarget}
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
      </div>
      <GameShell controller={controller} game={game} onBackToSlots={onBack}
        compactHeader={compactHeader} portraitTablet={portraitTablet} headerJackpotTarget={headerJackpotTarget} />
    </div>
  );
}
