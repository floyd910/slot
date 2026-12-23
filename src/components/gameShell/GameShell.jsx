import PaytableClose from "../paytable/PaytableClose.jsx";
import { JACKPOT_WIN_IMAGE_SOURCES, resolveLocalizedAsset, SLOT_CHOOSER_BACKGROUND_SRC } from "../../config/gameAssets.js";
import { getStartupPresentation } from "../../viewModels/startupPresentation.js";
import "./GameShell.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import BottomBar from "../bottomBar/BottomBar.jsx";
import GameMenu from "../gameMenu/GameMenu.jsx";
import Paytable from "../paytable/Paytable.jsx";
import RuntimeState from "../runtimeState/RuntimeState.jsx";
import StartupLoader from "../startupLoader/StartupLoader.jsx";
import View2Paytable from "../view2Paytable/View2Paytable.jsx";
import { useLanguage } from "../../i18n.jsx";
import { buildStandardPaytableViewModel } from "../../viewModels/paytableViewModel.js";
import JackpotWin from "../jackpotWin/JackpotWin.jsx";
import Jackpots from "../jackpots/Jackpots.jsx";
import { useFrameJackpots } from "../../hooks/useFrameJackpots.js";
import FreeSpinsSummary from "../freeSpinsPrompt/FreeSpinsSummary.jsx";
import FreeSpinsPrompt from "../freeSpinsPrompt/FreeSpinsPrompt.jsx";
import GameContent from "../gameContent/GameContent.jsx";
import DrawTicket from "../drawTicket/DrawTicket.jsx";
import { DESKTOP_JACKPOT_QUERY, JACKPOT_LOGO_GAP, JACKPOTS_ABOVE_LOGO_QUERY, useResponsiveGameLayout } from "../../hooks/useResponsiveGameLayout.js";
import { getRuntimeStateStatus } from "../../utils/runtimeStatus.js";
import { preloadImage, preloadImages } from "../../utils/mediaPreload.js";

export default function GameShell({ controller, game, onBackToSlots, compactHeader, portraitTablet, headerJackpotTarget }) {
  const shellRef = useRef(null);

  useEffect(() => {
    void preloadImages(JACKPOT_WIN_IMAGE_SOURCES, { fetchPriority: "low" }).catch(() => {});
  }, []);
  const backgroundRef = useRef(null);
  const [backgroundPaintReady, setBackgroundPaintReady] = useState(false);
  const [backgroundLoadFailed, setBackgroundLoadFailed] = useState(false);
  const [backgroundAttempt, setBackgroundAttempt] = useState(0);
  const [loaderExitComplete, setLoaderExitComplete] = useState(false);
  const { actions, derived, state } = controller;
  const [activeWinLine, setActiveWinLine] = useState(null);
  useEffect(() => setActiveWinLine(null), [state.gridRevealKey]);
  const handleActiveWinGroupChange = (groupIndex, meta = {}) => {
    if (!meta.isScatter && meta.lineWin) setActiveWinLine(meta.lineWin);
  };
  const checkingSession = ["initial-loading", "bootstrap-loading"].includes(state.status) && !derived.isRoundRecoveryBlocked;
  const showInlineView2Paytable = state.showPaytable && state.visualMode;
  const gridMounted = Boolean(state.grid?.A?.length && state.grid?.B?.length && state.grid?.C?.length);
  const jackpotAmounts = useFrameJackpots(state.context, state.jackpotRefresh);
  const showJackpots = jackpotAmounts?.size > 0 && !state.showPaytable &&
    !derived.isVisualDoubling && !state.doubleState.active;
  const layoutReady = useResponsiveGameLayout(
    shellRef,
    `${state.visualMode ? "view2" : "view1"}:${derived.isVisualDoubling}:${showInlineView2Paytable}:${state.startupAssetsReady}:${showJackpots}:${compactHeader}:${gridMounted}:${state.combinations.length}:${checkingSession}`,
  );
  useLayoutEffect(() => {
    const shell = shellRef.current;
    const cards = shell?.querySelector(".chooser-jackpots--in-game");
    const logo = shell?.querySelector(".header_img");
    const area = logo?.parentElement;
    if (!area) return undefined;

    const placeCards = () => {
      const areaTop = area.getBoundingClientRect().top;
      logo.style.removeProperty("--jackpot-phone-logo-shift");
      const logoBounds = logo.getBoundingClientRect();
      const phone = window.matchMedia(JACKPOTS_ABOVE_LOGO_QUERY).matches;
      const layoutDrop = parseFloat(shell.style.getPropertyValue("--phone-layout-drop")) || 0;
      const logoGap = parseFloat(shell.style.getPropertyValue("--phone-logo-extra-gap")) || 0;
      const logoTop = logoBounds.top - layoutDrop - logoGap;
      const desktop = window.matchMedia(DESKTOP_JACKPOT_QUERY).matches;
      cards?.toggleAttribute("data-responsive-jackpots", !desktop);
      let rowTop = logoTop + logoBounds.height + JACKPOT_LOGO_GAP;
      let logoShift = 0;
      if (phone && cards) {
        const header = shell.parentElement?.querySelector("header");
        rowTop = Math.max(logoTop, header?.getBoundingClientRect().bottom ?? areaTop);
        logoShift = rowTop - logoTop + cards.offsetHeight + JACKPOT_LOGO_GAP;
        logo.style.setProperty("--jackpot-phone-logo-shift", logoShift + "px");
      }
      cards?.style.setProperty("--jackpot-row-top", rowTop - areaTop + "px");
      if (phone) {
        const logoCenter = logoTop + logoBounds.height / 2 + logoShift;
        area.style.setProperty("--phone-ticket-center", logoCenter - areaTop + "px");
      } else {
        area.style.removeProperty("--phone-ticket-center");
      }
    };

    placeCards();
    logo.addEventListener("load", placeCards);
    const resize = new ResizeObserver(placeCards);
    if (cards) resize.observe(cards);
    resize.observe(logo);
    resize.observe(area);
    const layout = new MutationObserver(placeCards);
    layout.observe(shell, { attributes: true, attributeFilter: ["style"] });

    return () => {
      resize.disconnect();
      layout.disconnect();
      logo.removeEventListener("load", placeCards);
      logo.style.removeProperty("--jackpot-phone-logo-shift");
      area.style.removeProperty("--phone-ticket-center");
    };
  }, [showJackpots, compactHeader, state.visualMode]);
  useLayoutEffect(() => {
    const shell = shellRef.current;
    const configuredGame = shell?.closest(".configured-game");
    const logo = shell?.querySelector(".header_img");
    if (!shell || !configuredGame || !logo) return undefined;

    let frame = 0;
    const fitLogoBetweenHeaderControls = () => {
      frame = 0;
      if (!compactHeader && window.innerWidth > 1024) {
        shell.style.removeProperty("--collision-logo-max-width");
        return;
      }

      const header = configuredGame.querySelector("header");
      const leftControls = header?.querySelector(".header-left");
      const rightControls = header?.querySelector(".header-btns");
      const centerX = window.innerWidth / 2;
      const safeGap = window.innerWidth <= 440 ? 6 : 10;
      const leftEdge = leftControls?.getBoundingClientRect().right ?? safeGap;
      const rightEdge = rightControls?.getBoundingClientRect().left ?? (window.innerWidth - safeGap);
      if (compactHeader) {
        if (window.matchMedia("(orientation: landscape) and (min-width: 850px) and (max-width: 960px) and (max-height: 500px)").matches) {
          const grid = shell.querySelector(".preloaded-grid-view--active .lottery-grid");
          const bounds = grid?.getBoundingClientRect();
          const gridCenter = bounds ? (bounds.left + bounds.right) / 2 : centerX;
          const width = Math.max(0, Math.min(gridCenter - leftEdge, rightEdge - gridCenter) * 2 - 2 * safeGap);
          shell.style.setProperty("--compact-logo-left", `${gridCenter - width / 2}px`);
          shell.style.setProperty("--compact-logo-width", `${width}px`);
          return;
        }
        const width = Math.max(0, rightEdge - leftEdge - 2 * safeGap);
        shell.style.setProperty("--compact-logo-left", `${leftEdge + safeGap}px`);
        shell.style.setProperty("--compact-logo-width", `${width}px`);
        return;
      }
      const availableHalfWidth = Math.max(
        0,
        Math.min(centerX - leftEdge - safeGap, rightEdge - centerX - safeGap),
      );
      const maxWidth = Math.max(300, Math.floor(availableHalfWidth * 2));
      shell.style.setProperty("--collision-logo-max-width", `${maxWidth}px`);
    };
    const scheduleFit = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(fitLogoBetweenHeaderControls);
    };

    const observer = new ResizeObserver(scheduleFit);
    const header = configuredGame.querySelector("header");
    [configuredGame, header, header?.querySelector(".header-left"), header?.querySelector(".header-btns")]
      .filter(Boolean)
      .forEach((element) => observer.observe(element));
    scheduleFit();
    window.addEventListener("resize", scheduleFit, { passive: true });

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", scheduleFit);
      shell.style.removeProperty("--collision-logo-max-width");
      shell.style.removeProperty("--compact-logo-left");
      shell.style.removeProperty("--compact-logo-width");
    };
  }, [compactHeader, state.visualMode, state.showGameMenu]);
  useLayoutEffect(() => {
    let active = true;
    const image = backgroundRef.current;
    if (!image) return undefined;

    const markFailed = () => {
      if (active) {
        setBackgroundPaintReady(false);
        setBackgroundLoadFailed(true);
      }
    };
    const markPaintReady = async () => {
      try {
        await image.decode?.();
      } catch {
        markFailed();
        return;
      }
      requestAnimationFrame(() => {
        if (active) setBackgroundPaintReady(true);
      });
    };

    setBackgroundPaintReady(false);
    setBackgroundLoadFailed(false);
    if (image.complete) {
      if (image.naturalWidth > 0) markPaintReady();
      else markFailed();
    } else {
      image.addEventListener("load", markPaintReady, { once: true });
      image.addEventListener("error", markFailed, { once: true });
    }

    return () => {
      active = false;
      image.removeEventListener("load", markPaintReady);
      image.removeEventListener("error", markFailed);
    };
  }, [game.assets.cover, backgroundAttempt]);
  const { isLanguageChanging, language, t } = useLanguage();
  const jackpotLanguage = /^(en|eng)([-_]|$)/i.test(state.context.locale ?? "") ? "en" : language;
  const currency = state.player?.currency || state.context.currency;
  const jackpotCards = showJackpots && (
    <Jackpots amounts={jackpotAmounts}
      currency={state.context.initSource === "demo-stand" ? "TJS" : currency}
      language={jackpotLanguage} inGame />
  );
  useEffect(() => {
    const alternateLanguage = language === "ru" ? "tg" : "ru";
    const timer = window.setTimeout(() => {
      preloadImage(resolveLocalizedAsset(game.assets.logo, alternateLanguage), {
        decode: false,
        fetchPriority: "low",
        rejectOnError: false,
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [game.assets.logo, language]);

  const {guest, showStartupLoader} = getStartupPresentation({
    status:state.status, loaderExitComplete, checkingSession, hasPlayer:Boolean(state.player),
    startupLoaderVisible:state.startupLoaderVisible, startupLoaderLeaving:state.startupLoaderLeaving,
    layoutReady, backgroundPaintReady, isLanguageChanging,
  });
  useLayoutEffect(() => {
    if (checkingSession) setLoaderExitComplete(false);
    else if (guest) setLoaderExitComplete(true);
  }, [guest, checkingSession]);
  const paytableView = buildStandardPaytableViewModel({
    stake: state.stake,
    selectedCombination: derived.selectedCombination,
    selectedCombinationId: state.selectedCombinationId,
    gameId: game.id,
  });
  const runtimeState =
    derived.runtimeStateVisible && !isLanguageChanging && !showStartupLoader ? (
      <RuntimeState
        status={getRuntimeStateStatus(state.status, derived.isRoundRecoveryBlocked)}
        error={state.error}
        mode={state.context.mode}
        onRetry={actions.retryInitialization}
        onRestart={actions.restartRecoveryUI}
        onExit={onBackToSlots}
      />
    ) : null;

  return (
    <div
      ref={shellRef}
      className={derived.shellClass}
      style={
        game.assets.doubleSceneBackground
          ? {
              "--double-scene-background": `url("${game.assets.doubleSceneBackground}")`,
              "--double-scene-background-position":
                game.assets.doubleSceneBackgroundPosition ?? "50% 50%",
            }
          : undefined
      }
      data-fluid-fit="true"
      data-compact-header={compactHeader ? "true" : undefined}
      data-portrait-tablet={portraitTablet ? "true" : undefined}
      data-layout-ready={layoutReady ? "true" : "false"}
      data-guest={guest ? "true" : "false"}
      data-module-mode={state.context.mode}
      data-startup-loading={showStartupLoader ? "true" : "false"}
    >
      <div
        className="game_area"
        data-jackpot-stack={showJackpots && !compactHeader ? "true" : undefined}
        data-view2-info={showInlineView2Paytable ? "true" : "false"}
      >
        <img
          key={backgroundAttempt}
          ref={backgroundRef}
          className="game_area__background"
          src={game.assets.cover}
          alt=""
          aria-hidden="true"
          decoding="sync"
          fetchpriority="high"
          draggable={false}
        />
        <div className="bg-overlay"></div>
        <img
          className="header_img"
          src={resolveLocalizedAsset(game.assets.logo, language)}
          alt=""
          aria-hidden="true"
          decoding="sync"
          fetchpriority="high"
          draggable={false}
          width="3096"
          height="712"
        />

        {compactHeader ? headerJackpotTarget && createPortal(jackpotCards, headerJackpotTarget) : jackpotCards}

        {!showInlineView2Paytable && !runtimeState && !derived.isVisualDoubling && !state.doubleState.active && (
          <DrawTicket
            spinResult={state.spinResult}
            isSpinning={state.gridAnimation === "spinning" || state.gridAnimation === "revealing"}
          />
        )}

        {showInlineView2Paytable ? (
          <section className="view2-info-inline" aria-label="View 2 payouts">
            <PaytableClose onClose={() => actions.setShowPaytable(false)} />
            {state.paytableStatus === "loading" && !isLanguageChanging && (
              <div className="info-paytable-state">{t("loading")}</div>
            )}
            {state.paytableStatus === "error" && (
              <div className="info-paytable-state --error">
                {t("paytableLoadError")}
              </div>
            )}
            {state.paytableStatus !== "loading" &&
              state.paytableStatus !== "error" && (
                <View2Paytable
                  language={language}
                  gameId={game.id}
                  selectedCombinationId={state.selectedCombinationId}
                  payoutMultiplier={paytableView.payoutMultiplier}
                  symbolAssets={game.assets.view2Symbols}
                  symbolImageOverrides={game.assets.view2Info?.symbolImageOverrides}
                  hiddenPayoutSymbols={game.assets.view2Info?.hiddenPayoutSymbols}
                  hiddenSymbolTiles={game.assets.view2Info?.hiddenSymbolTiles}
                />
              )}
          </section>
        ) : (
          <div className="game-main-layout">
            <div className="frame-content">
              <GameContent
                controller={controller}
                game={game}
                runtimeState={runtimeState}
                onActiveWinGroupChange={handleActiveWinGroupChange}
              />
            </div>
            {!runtimeState && (
              <>
                <BottomBar
                  player={state.player}
                  stake={state.stake}
                  selectedCombination={derived.selectedCombination}
                  totalPurchase={derived.totalPurchase}
                  spinResult={state.spinResult}
                  activeWinLine={activeWinLine}
                  lineWins={state.spinResult?.lineWins}
                  revealComplete={state.hasRecoveredGrid || state.gridAnimation === "settled"}
                  disabled={derived.isBusy}
                  spinAssetsLoading={derived.spinAssetsLoading}
                  spinDisabled={derived.spinButtonDisabled}
                  spinFeedbackActive={state.spinFeedbackActive}
                  primaryActionCollectsWin={derived.primaryActionCollectsWin}
                  doubleOfferAvailable={derived.doubleOfferAvailable}
                  doublingState={state.doublingState}
                  visualMode={state.visualMode}
                  viewSwitchDisabled={derived.viewSwitchDisabled}
                  paytableControlsLocked={derived.paytableControlsLocked}
                  isVisualDoubling={derived.isVisualDoubling}
                  onCollect={actions.collectWin}
                  onPickLeft={() => actions.playFooterDouble("left")}
                  onPickRight={() => actions.playFooterDouble("right")}
                  freeSpinsWinTotal={state.freeSpinsWinTotal} freeSpinsLeft={state.freeSpinsLeft} freeSpinHistoryMissing={state.freeSpinHistoryMissing}
                  freeSpinRoundStarted={state.freeSpinRoundStarted}
                  autoPlayOn={state.autoPlayOn}
                  infoActive={state.showPaytable}
                  onIncreaseCombination={() => actions.cycleCombination(1)}
                  onDecreaseCombination={() => actions.cycleCombination(-1)}
                  onIncreaseStake={() => actions.cycleStake(1)}
                  onDecreaseStake={() => actions.cycleStake(-1)}
                  onSpin={actions.pressSpinButton}
                  onDouble={
                    state.visualMode
                      ? actions.enterVisualDouble
                      : actions.playFooterDouble
                  }
                  onInfo={actions.loadPaytable}
                  onAutoPlay={actions.toggleAutoPlay}
                  onMenu={onBackToSlots}
                />
              </>
            )}
          </div>
        )}

        {state.showPaytable && !state.visualMode && (
          <Paytable
            gameId={game.id}
            rows={state.paytableRows}
            loading={state.paytableStatus === "loading"}
            error={
              state.paytableStatus === "error" ? t("paytableLoadError") : ""
            }
            visualMode={state.visualMode}
            stake={state.stake}
            selectedCombination={derived.selectedCombination}
            selectedCombinationId={state.selectedCombinationId}
            onClose={() => actions.setShowPaytable(false)}
          />
        )}
        {state.showGameMenu && (
          <GameMenu
            gameId={game.id}
            paytableView={paytableView}
            visualMode={state.visualMode}
            symbolAssets={game.assets.view2Symbols}
            symbolImageOverrides={game.assets.view2Info?.symbolImageOverrides}
            onClose={() => actions.setShowGameMenu(false)}
          />
        )}
        {state.jackpotWin && (
          <JackpotWin amount={state.jackpotWin.amount} currency={currency} language={language} onContinue={actions.continueAfterJackpot} />
        )}
        {state.freeSpinSummary && <FreeSpinsSummary result={state.freeSpinSummary} currency={state.player?.currency} onContinue={actions.continueAfterFreeSpins} />}
        {!state.freeSpinSummary && state.showFreeSpinPrompt && !(state.hasRecoveredGrid && derived.pendingTicketWin) && (
          <FreeSpinsPrompt onStart={actions.startFreeSpinRun} count={state.freeSpinsLeft} paidTotal={state.freeSpinsPaidTotal} />
        )}

      {backgroundLoadFailed && (
          <div className="startup-loader game-background-error" role="alert">
            <p>{t("backgroundLoadError")}</p>
            <button type="button" onClick={() => setBackgroundAttempt((attempt) => attempt + 1)}>
              {t("retry")}
            </button>
          </div>
        )}
      {showStartupLoader && !backgroundLoadFailed && (
          <StartupLoader backgroundSrc={SLOT_CHOOSER_BACKGROUND_SRC}
            preserveBackground={Boolean(state.player) && backgroundPaintReady}
            ready={
              !checkingSession && state.startupAssetsReady && layoutReady && backgroundPaintReady
            }
            leaving={
              !checkingSession && state.startupLoaderLeaving && layoutReady && backgroundPaintReady
            }
            label={state.recoveringRound ? t("restoringGame") : undefined}
            onExited={() => setLoaderExitComplete(true)}
          />
        )}
      </div>
    </div>
  );
}
