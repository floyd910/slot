import { useLayoutEffect, useState } from "react";

const LOGO_RATIO = 61 / 258;
const GAP = 10;
const GRID_EDGE_GAP = 8;
const LANDSCAPE_EXTRA_TOP_GAP = 16;
// View 2 line numbers sit outside the reel frame when a combination wins.
// Include their offset, two-digit badge width, and glow in desktop fitting.
const VIEW2_WIN_NUMBER_OVERHANG = 76;
const VIEW2_GRID_GAP = 4;
const VIEW2_FOOTER_GAP = 30;
const PORTRAIT_SEQUENCE_GAP = 20;
const MAX_RESPONSIVE_LOGO_WIDTH = 600;
const VIEW2_ROW_COUNT = 3;
const DESKTOP_GRID_FOOTER_GAP = 20;
const GRID_FOOTER_GAP = 12;
const DESKTOP_CELL_HEIGHT_BOOST = 3;
const VIEW2_GRID_CONTENT_HEIGHT = 629;
const VIEW2_CELL_WIDTH = 240;
const VIEW2_CELL_HEIGHT = 156;
const VIEW2_BOARD_WIDTH = 5 * VIEW2_CELL_WIDTH + 4 * VIEW2_GRID_GAP + 12;
const VIEW2_BOARD_HEIGHT = VIEW2_ROW_COUNT * VIEW2_CELL_HEIGHT + 2 * VIEW2_GRID_GAP + 8;

const isVisible = (element) =>
  element && element.getClientRects().length > 0 && getComputedStyle(element).display !== "none";

const getFooter = (root) =>
  Array.from(root.querySelectorAll(".footer-block")).find(isVisible) ??
  Array.from(root.querySelectorAll(".bottom-bar")).find(isVisible);

const getFooterBoundaryTop = (_root, footer, fallback) =>
  isVisible(footer) ? footer.getBoundingClientRect().top : fallback;

const getBounds = (root, center) => {
  const ticket = center.querySelector(".grid-bottom-panel");
  // The expanded receipt is an overlay. Its footer keeps the same visual
  // bottom edge as the collapsed ticket, so use that stable footprint while
  // ignoring only the extra receipt content during responsive fitting.
  const ticketFootprint = ticket?.classList.contains("grid-bottom-panel--expanded")
    ? ticket.querySelector(".grid-bottom-panel__footer")
    : ticket;
  const elements = [
    root.querySelector(".main-container__left"), center,
    root.querySelector(".main-container__right"), ticketFootprint,
  ].filter(isVisible);
  if (!elements.length) return null;
  const rects = elements.map((element) => element.getBoundingClientRect());
  return {
    top: Math.min(...rects.map((rect) => rect.top)),
    left: Math.min(...rects.map((rect) => rect.left)),
    right: Math.max(...rects.map((rect) => rect.right)),
    bottom: Math.max(...rects.map((rect) => rect.bottom)),
  };
};

export const DESKTOP_JACKPOT_QUERY =
  "(orientation: landscape) and (min-width: 1281px), " +
  "(min-width: 1025px) and (min-height: 620px) and (hover: hover) and (pointer: fine)";
export const JACKPOT_LOGO_GAP = 5;
export const PORTRAIT_TABLET_QUERY =
  "(min-width: 640px) and (max-width: 1024px) and (orientation: portrait), " +
  "(min-width: 1025px) and (max-width: 1366px) and (orientation: portrait)";
export const JACKPOTS_ABOVE_LOGO_QUERY =
  "(max-width: 639px) and (orientation: portrait), " + PORTRAIT_TABLET_QUERY + ", " +
  "(max-width: 1024px) and (max-height: 500px) and (orientation: landscape)";
const JACKPOT_GRID_GAP = 6;

export function useResponsiveGameLayout(rootRef, layoutMode) {
  const [layoutReady, setLayoutReady] = useState(false);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let frame = 0;
    let readyFrame = 0;
    let initialFitStarted = false;
    let mountObserver;
    let lastViewportFit;

    const fit = (force = false) => {
      frame = 0;
      const area = root.querySelector(".game_area");
      const logo = root.querySelector(".header_img");
      const center = root.querySelector(".main-container__center");
      const footer = getFooter(root);
      const header = root.parentElement?.querySelector("header");
      const headerHeight = header?.getBoundingClientRect().height || 48;
      root.style.setProperty("--game-header-height", `${headerHeight}px`);
      const areaBounds = area?.getBoundingClientRect();
      const viewport = window.visualViewport;
      const jackpotRow = area?.querySelector(".chooser-jackpots--in-game");
      // Footer controls and win badges can change on every spin. The board
      // follows the viewport and structural UI changes, not the round result.
      const viewportFit = [
        window.innerWidth, window.innerHeight, viewport?.width, viewport?.height,
        viewport?.offsetLeft, viewport?.offsetTop, Boolean(document.fullscreenElement),
        areaBounds?.width, areaBounds?.height, headerHeight, footer?.className,
        jackpotRow?.offsetWidth, jackpotRow?.offsetHeight,
      ].join("|");
      if (force !== true && viewportFit === lastViewportFit) return;
      root.style.removeProperty("--phone-layout-drop");
      root.style.removeProperty("--phone-logo-extra-gap");
      root.removeAttribute("data-proportional-view2");
      root.removeAttribute("data-fixed-short-grid");
      root.removeAttribute("data-short-landscape-grid");
      const footerTopForReserve = getFooterBoundaryTop(root, footer, areaBounds?.bottom);
      const footerReserve = areaBounds
        ? Math.max(0, areaBounds.bottom - footerTopForReserve)
        : 0;
      const fixedFooterBottom = footer
        ? Math.max(0, window.innerHeight - footer.getBoundingClientRect().top)
        : 0;
      const shortFrame = root.getBoundingClientRect().height <= 620;
      const portraitTablet = window.matchMedia(PORTRAIT_TABLET_QUERY).matches;
      const mobilePortrait = portraitTablet || window.matchMedia("(max-width: 639px) and (orientation: portrait)").matches;
      const doubleChestBottom = mobilePortrait && footer?.classList.contains("footer-block-mobile")
        ? fixedFooterBottom
        : footer?.classList.contains("footer-block-mobile")
          ? 200
          : footer?.classList.contains("footer-block-tablet")
            ? 150
            : shortFrame
              ? 50
              : 150;
      root.style.setProperty("--double-chest-bottom", `${doubleChestBottom}px`);
      if (areaBounds) {
        root.style.setProperty("--game-footer-reserve", `${footerReserve}px`);
      }
      if (!area || !logo || !center || root.classList.contains("doubling-active")) return;

      const jackpotsAboveLogo = jackpotRow && window.matchMedia(JACKPOTS_ABOVE_LOGO_QUERY).matches;
      const getPhoneLogoShift = () => parseFloat(logo.style.getPropertyValue("--jackpot-phone-logo-shift")) || 0;
      const getLayoutLogoBottom = () => logo.getBoundingClientRect().bottom - getPhoneLogoShift();

      const desktopViewport = !portraitTablet && window.matchMedia("(min-width: 1025px)").matches;
      const fullHeightView2 = root.classList.contains("view-2");
      const frameLandscape = window.matchMedia(
        "(orientation: landscape) and (max-width: 1280px)",
      ).matches;
      const tabletLandscapeView1 = !fullHeightView2 &&
        root.hasAttribute("data-compact-header") &&
        window.matchMedia("(orientation: landscape) and (min-height: 501px)").matches;
      const desktopView1 = !fullHeightView2 && desktopViewport &&
        (!frameLandscape || window.matchMedia("(min-width: 1280px) and (min-height: 621px)").matches);
      const qualityLimitedView2 = fullHeightView2 && !desktopViewport;
      const centeredPortraitView2 = qualityLimitedView2 && window.matchMedia(
        "(orientation: portrait) and (max-width: 1024px)",
      ).matches;
      const desktopSurface = !centeredPortraitView2 && (
        desktopViewport ||
        window.matchMedia("(orientation: landscape)").matches ||
        window.matchMedia("(hover: hover) and (pointer: fine)").matches
      );
      root.style.removeProperty("--fluid-view2-cell-height");
      root.style.removeProperty("--landscape-fitted-board-width");
      root.style.removeProperty("--minimum-view1-grid-width");
      root.style.removeProperty("--mobile-view1-cell-height");
      root.style.removeProperty("--mobile-view1-natural-cell-height");
      root.style.removeProperty("--portrait-view1-width");
      root.removeAttribute("data-mobile-view1-fit");
      root.style.removeProperty("--minimum-view2-grid-width");
      if (frameLandscape) {
        root.style.removeProperty("--fluid-view2-grid-height");
        root.style.setProperty("--fluid-view2-grid-gap", `${VIEW2_GRID_GAP}px`);
      }
      const gridEdgeGap = centeredPortraitView2
        ? PORTRAIT_SEQUENCE_GAP
        : fullHeightView2
          ? GRID_EDGE_GAP
          : GAP;
      root.dataset.desktopView1Fit = String(desktopView1);
      root.style.removeProperty("--desktop-view1-grid-width");
      root.style.removeProperty("--desktop-view1-matched-height");
      root.style.setProperty("--desktop-view1-gap", "20px");
      root.style.setProperty("--desktop-view1-left-shift", "0px");
      root.style.setProperty("--desktop-view1-right-shift", "0px");
      for (const name of ["left", "center", "right"]) {
        root.style.setProperty(`--desktop-view1-${name}-zoom`, "1");
      }
      const areaRect = area.getBoundingClientRect();
      const landscapeContent = frameLandscape && root.querySelector(".frame-content");
      const landscapeInsets = landscapeContent ? getComputedStyle(landscapeContent) : null;
      const landscapeWidth = areaRect.width -
        (parseFloat(landscapeInsets?.paddingLeft) || 0) -
        (parseFloat(landscapeInsets?.paddingRight) || 0);
      const mobileTabletLogoTop = header?.getBoundingClientRect().bottom ??
        areaRect.top;
      root.style.setProperty("--mobile-group-center-offset", "0px");
      root.style.setProperty("--centered-footer-height", "0px");
      root.dataset.centeredPortraitGroup ||= "false";
      let footerTop = getFooterBoundaryTop(root, footer, areaRect.bottom);
      const compactLandscape = areaRect.width > areaRect.height && areaRect.width <= 1280;
      const phoneLandscape = window.matchMedia(
        "(orientation: landscape) and (max-width: 1024px) and (max-height: 500px)",
      ).matches;
      const responsiveLogoWidth = areaRect.width < MAX_RESPONSIVE_LOGO_WIDTH
        ? areaRect.width * 0.95
        : MAX_RESPONSIVE_LOGO_WIDTH;
      const logoWidth = phoneLandscape
        ? responsiveLogoWidth / 4
        : !desktopViewport
          ? responsiveLogoWidth
          : compactLandscape
            ? Math.min(420, areaRect.width * 0.5)
            : areaRect.width <= 440
              ? areaRect.width * 0.74
              : Math.min(440, areaRect.width - GAP * 2);
      const logoHeight = logoWidth * LOGO_RATIO;
      const contentTop = tabletLandscapeView1 ? GAP : Math.max(GAP, logoHeight - headerHeight + GAP);
      root.dataset.fluidFit = "true";
      root.style.setProperty("--fluid-logo-width", `${logoWidth}px`);
      root.style.setProperty("--fluid-logo-height", `${logoHeight}px`);
      root.style.setProperty("--fluid-logo-offset-y", "0px");
      root.style.setProperty("--fluid-footer-reserve", `${Math.max(GAP, areaRect.bottom - footerTop + GAP)}px`);
      root.style.setProperty("--fluid-content-scale", "1");
      root.style.setProperty("--fluid-ticket-font-size", "14px");
      root.style.setProperty("--fluid-ticket-min-height", "56px");
      root.style.setProperty("--fluid-ticket-padding", "16px 16px 16px 24px");
      root.style.setProperty("--fluid-ticket-radius", "18px");
      root.style.setProperty("--fluid-ticket-gap", "16px");
      root.style.setProperty("--fluid-ticket-icon-size", "24px");
      root.style.setProperty("--fluid-ticket-mobile-min-height", "52px");
      root.style.setProperty("--fluid-ticket-mobile-padding", "10px 12px");
      root.style.setProperty("--fluid-ticket-mobile-radius", "14px");
      root.style.setProperty("--fluid-ticket-mobile-draw-font-size", "18px");
      root.style.setProperty("--fluid-ticket-mobile-draw-line-height", "22px");
      root.style.setProperty("--fluid-ticket-mobile-text-font-size", "14px");
      root.style.setProperty("--fluid-ticket-mobile-gap", "10px");
      root.style.setProperty("--fluid-ticket-mobile-icon-size", "28px");
      root.style.setProperty("--fluid-ticket-close-inset", "18px");
      root.style.setProperty("--fluid-ticket-offset", "5px");
      root.style.setProperty("--fluid-ticket-grid-correction", "0px");

      let resolvedContentTop = contentTop;
      root.style.setProperty("--fluid-content-top", `${resolvedContentTop}px`);
      root.style.setProperty("--header-content-start", `${resolvedContentTop}px`);

      const activeGrid = center.querySelector(".preloaded-grid-view--active .lottery-grid");
      const view2Reels = fullHeightView2
        ? activeGrid?.querySelector(".lottery-grid-view2")
        : null;
      const proportionalView2 = view2Reels && !mobilePortrait;
      const activeGridRect = activeGrid?.getBoundingClientRect();
      const centerRect = center.getBoundingClientRect();
      const ticketGridCorrection = activeGridRect
        ? Math.max(0, centerRect.bottom - activeGridRect.bottom)
        : 0;
      root.style.setProperty("--fluid-ticket-grid-correction", `${ticketGridCorrection}px`);

      // Use rendered geometry, not only the nominal logo ratio. This catches
      // compact breakpoint transforms that would otherwise pull the grid into
      // the logo layer before the proportional grid fit is calculated.
      let bounds = getBounds(root, center);
      const logoBottom = getLayoutLogoBottom();
      const desktopJackpots = window.matchMedia(DESKTOP_JACKPOT_QUERY).matches;
      const stackedDesktopJackpots = jackpotRow && desktopJackpots;
      const headerClearance = jackpotsAboveLogo
        ? Math.max(0, (header?.getBoundingClientRect().bottom ?? areaRect.top) -
          (logo.getBoundingClientRect().top - getPhoneLogoShift()))
        : 0;
      const jackpotClearance = jackpotRow
        ? headerClearance + JACKPOT_LOGO_GAP + jackpotRow.offsetHeight + JACKPOT_GRID_GAP : 0;
      const requiredGridTop = Math.max(
        (frameLandscape ? Math.max(logoBottom, mobileTabletLogoTop) : logoBottom) + gridEdgeGap,
        logoBottom + jackpotClearance,
      );
      if (bounds && bounds.top < requiredGridTop) {
        resolvedContentTop += Math.ceil(requiredGridTop - bounds.top);
        root.style.setProperty("--fluid-content-top", `${resolvedContentTop}px`);
        root.style.setProperty("--header-content-start", `${resolvedContentTop}px`);
        bounds = getBounds(root, center);
      }
      if (!bounds) return;
      const boardElements = [
        root.querySelector(".main-container__left"),
        center,
        root.querySelector(".main-container__right"),
      ].filter(isVisible);
      const boardBottom = Math.max(...boardElements.map((element) => element.getBoundingClientRect().bottom));
      const boardHeight = Math.max(1, boardBottom - bounds.top);
      const fittedBoardHeight = boardHeight;
      const desktopView2CornerTicket = root.classList.contains("view-2") &&
        window.matchMedia("(min-width: 1025px) and (min-height: 761px)").matches;
      const fixedTicketHeight = 0;
      const fixedTicketOffset = 0;
      const availableBoardHeight = footerTop - gridEdgeGap - fixedTicketHeight - fixedTicketOffset -
        (areaRect.top + resolvedContentTop);
      // View 2 winning-line numbers extend beyond the first and last cells.
      // Progressively increase the side gutter as screens get narrower. This
      // changes only the grid scale; the footer stays full width and wide
      // desktop sizing remains unchanged.
      const mobileView2ExactWidth = root.classList.contains("view-2") && areaRect.width <= 639;
      const horizontalGutter = root.classList.contains("view-2")
        ? areaRect.width <= 440
          ? 72
          : areaRect.width <= 750
            ? 64
            : areaRect.width <= 1280
              ? 56
              : 96
        : GAP;
      const mobileGrid = mobileView2ExactWidth
        ? center.querySelector(".lottery-grid-view2")
        : null;
      const mobileGridWidth = mobileGrid?.getBoundingClientRect().width ?? 0;
      const mobileFooterWidth = footer?.getBoundingClientRect().width ?? areaRect.width;
      // Below 320px, reserve unscaled space for both external winning-line
      // badges, their bridge segments, and glow. The complete View 2
      // composition then shrinks as one unit and remains fully visible.
      const ultraSmallView2Overflow = mobileView2ExactWidth && areaRect.width < 320
        ? 96
        : 0;
      // Each desktop panel uses the full available height. Zoom participates
      // in flex layout, so the grid grows proportionally without overlapping
      // its neighbours. Width is the final limit on unusually tall desktops.
      let desktopScale = null;
      if (desktopView1) {
        const fittedSurfaceWidth = tabletLandscapeView1 ? landscapeWidth : areaRect.width;
        const availableHeight = Math.max(1, footerTop - 20 -
          (areaRect.top + resolvedContentTop));
        const panels = boardElements.map((element) => ({
          element,
          rect: element.getBoundingClientRect(),
        }));
        const gap = parseFloat(getComputedStyle(root.querySelector(".frame-content")).columnGap) || 0;
        const grid = panels.find(({ element }) => element === center);
        const left = panels.find(({ element }) => element.classList.contains("main-container__left"));
        const matchedHeight = Math.min(availableHeight, left?.rect.height ?? availableHeight);
        const sideWidth = panels.reduce((sum, { element, rect }) =>
          sum + (element === center ? 0 : rect.width), 0);
        const gapCount = panels.length - 1;
        const gridZoom = matchedHeight / Math.max(1, grid.rect.height);
        root.style.setProperty("--desktop-view1-gap",
          20 + "px");
        root.style.setProperty("--desktop-view1-center-zoom", String(gridZoom));
        // Preserve the fitted vertical scale; spend the remaining width on cells.
        const fittedGap = 20;
        const maximumGridWidth = Math.max(1,
          fittedSurfaceWidth - 40 - sideWidth - fittedGap * gapCount);
        root.style.setProperty("--desktop-view1-grid-width",
          maximumGridWidth / Math.max(0.001, gridZoom) + "px");
        root.style.setProperty("--desktop-view1-panel-height", availableHeight + "px");
        root.style.setProperty("--desktop-view1-matched-height", matchedHeight + "px");
        root.style.setProperty("--fluid-footer-reserve",
          `${Math.max(20, areaRect.bottom - footerTop + 20)}px`);
        // Keep panels inside the viewport; only the grid yields width.
        const leftPanel = root.querySelector(".main-container__left");
        const rightPanel = root.querySelector(".main-container__right");
        for (let pass = 0; !tabletLandscapeView1 && pass < 3; pass += 1) {
          const parts = [center].map((element) => element.getBoundingClientRect());
          const gridLeft = Math.min(...parts.map((rect) => rect.left));
          const gridRight = Math.max(...parts.map((rect) => rect.right));
          const leftRect = isVisible(leftPanel) ? leftPanel.getBoundingClientRect() : null;
          const rightRect = isVisible(rightPanel) ? rightPanel.getBoundingClientRect() : null;
          const gapDeficit = Math.max(0,
            leftRect ? 20 - (gridLeft - leftRect.right) : 0,
            rightRect ? 20 - (rightRect.left - gridRight) : 0);
          const edgeOverflow = Math.max(0,
            leftRect ? areaRect.left + 20 - leftRect.left : 0,
            rightRect ? rightRect.right - (areaRect.right - 20) : 0);
          if (gapDeficit < 0.1 && edgeOverflow < 0.1) break;
          const currentWidth = parseFloat(root.style.getPropertyValue("--desktop-view1-grid-width"));
          const currentGap = parseFloat(root.style.getPropertyValue("--desktop-view1-gap"));
          root.style.setProperty("--desktop-view1-gap", currentGap + gapDeficit + "px");
          root.style.setProperty("--desktop-view1-grid-width",
            Math.max(1, currentWidth - (gapDeficit * gapCount + edgeOverflow * 2) /
              Math.max(0.001, gridZoom)) + "px");
        }
        desktopScale = 1;
      }
      const view2WidthScale = fullHeightView2
        ? mobilePortrait
          ? Math.max(
              0.1,
              (areaRect.width - 10) / Math.max(1, bounds.right - bounds.left),
            )
          : Math.max(
              0.1,
              (areaRect.width - GRID_EDGE_GAP * 2) /
                Math.max(
                  1,
                  bounds.right - bounds.left +
                    VIEW2_WIN_NUMBER_OVERHANG * 2,
                ) * 0.995,
            )
        : null;
      const jackpotWidth = jackpotRow?.getBoundingClientRect().width ?? 0;
      const view2BaseWidth = landscapeWidth * 0.85;
      const view2TargetWidth = Math.max(view2BaseWidth, jackpotWidth);
      const landscapeView2Scale = frameLandscape && view2WidthScale != null
        ? Math.max(0.05, Math.min(
            view2WidthScale,
            availableBoardHeight / fittedBoardHeight,
            (landscapeWidth - view2BaseWidth - 2 * GRID_EDGE_GAP) / (2 * VIEW2_WIN_NUMBER_OVERHANG),
          ) * 0.995)
        : null;
      const landscapeBoardTop = jackpotClearance
        ? Math.max(mobileTabletLogoTop + GRID_EDGE_GAP, requiredGridTop)
        : mobileTabletLogoTop + GRID_EDGE_GAP;
      const landscapeSideWidth = Math.max(1, bounds.right - bounds.left - center.getBoundingClientRect().width);
      const landscapeBoardWidth = Math.max(1, Math.min(
        landscapeWidth * 0.72,
        (footerTop - landscapeBoardTop - GRID_EDGE_GAP) * 3.2,
      ));
      const landscapeView1Scale = frameLandscape && !fullHeightView2 && !desktopView1
        ? Math.max(0.05, Math.min(
            availableBoardHeight / fittedBoardHeight,
            (landscapeWidth - landscapeBoardWidth - 2 * GRID_EDGE_GAP) / landscapeSideWidth,
          ) * 0.995)
        : null;
      let scale = desktopScale ?? landscapeView1Scale ?? landscapeView2Scale ?? view2WidthScale ??
        (mobileView2ExactWidth && mobileGridWidth > 0
          ? Math.max(
              0.05,
              mobileFooterWidth / (mobileGridWidth + ultraSmallView2Overflow),
            )
          : Math.max(0.1, Math.min(
              compactLandscape || desktopView2CornerTicket ? Number.POSITIVE_INFINITY : 1,
              (areaRect.width - horizontalGutter * 2) /
                Math.max(1, bounds.right - bounds.left),
              availableBoardHeight / fittedBoardHeight,
            ) * 0.995));
      root.style.setProperty("--fluid-content-scale", String(scale));
      if (frameLandscape && !desktopView1) {
        const fittedWidth = fullHeightView2 ? view2TargetWidth : landscapeBoardWidth;
        root.style.setProperty("--landscape-fitted-board-width", `${fittedWidth / scale}px`);
      }
      const view1Grid = !fullHeightView2 && activeGrid?.querySelector(".lottery-grid-view1");
      if (view1Grid && !stackedDesktopJackpots && !tabletLandscapeView1) {
        const responsiveFooter = footer?.matches(".footer-block-tablet, .footer-block-mobile");
        const targetWidth = Math.max(
          jackpotWidth,
          responsiveFooter ? footer.getBoundingClientRect().width : 0,
        );
        const gridWidth = view1Grid.getBoundingClientRect().width;
        const centerScale = center.getBoundingClientRect().width / Math.max(1, center.offsetWidth);
        if (targetWidth > gridWidth && centerScale > 0) {
          const fittedWidth = center.offsetWidth + (targetWidth - gridWidth) / centerScale;
          const widthProperty = frameLandscape ? "--landscape-fitted-board-width" : "--minimum-view1-grid-width";
          root.style.setProperty(widthProperty, Math.ceil(fittedWidth) + "px");
        }
      }
      if (!frameLandscape && view2Reels && view2Reels.getBoundingClientRect().width < jackpotWidth) {
        root.style.setProperty("--minimum-view2-grid-width", Math.ceil(jackpotWidth / scale) + "px");
      }
      root.style.setProperty(
        "--fluid-view2-grid-gap",
        `${VIEW2_GRID_GAP / Math.max(0.001, scale)}px`,
      );
      if (!proportionalView2 && frameLandscape && fullHeightView2 && isVisible(footer)) {
        let fittedBounds = getBounds(root, center);
        if (fittedBounds) {
          const footerTop = footer.getBoundingClientRect().top;
          const overflow = fittedBounds.bottom + gridEdgeGap - footerTop;
          const reelCell = view2Reels?.querySelector(".lottery-grid-view2-cell");
          if (overflow > 0 && reelCell) {
            const cellHeight = reelCell.getBoundingClientRect().height;
            root.style.setProperty(
              "--fluid-view2-cell-height",
              `${Math.max(1, cellHeight - overflow / VIEW2_ROW_COUNT) / scale}px`,
            );
            fittedBounds = getBounds(root, center);
          }
          const footerGap = footerTop - fittedBounds.bottom;
          const topSlack = Math.max(0, fittedBounds.top - requiredGridTop);
          resolvedContentTop += Math.max(0, Math.min(
            footerGap - gridEdgeGap,
            LANDSCAPE_EXTRA_TOP_GAP - topSlack,
          ));
          root.style.setProperty("--fluid-content-top", `${resolvedContentTop}px`);
          root.style.setProperty("--header-content-start", `${resolvedContentTop}px`);
        }
      }
      if (!proportionalView2 && fullHeightView2 && !frameLandscape) {
        const qualityTargetGridHeight = VIEW2_GRID_CONTENT_HEIGHT * scale +
          VIEW2_GRID_GAP * 2;
        const logoBottom = getLayoutLogoBottom();
        const minimumGridTop = (phoneLandscape ? Math.max(logoBottom, mobileTabletLogoTop) : logoBottom) + gridEdgeGap;
        if (centeredPortraitView2 && footer) {
          const footerHeight = footer.getBoundingClientRect().height;
          const centeredGroupHeight = logo.getBoundingClientRect().height +
            gridEdgeGap + qualityTargetGridHeight + VIEW2_FOOTER_GAP +
            footerHeight;
          const centeredGroupOffset = Math.max(
            0,
            (window.innerHeight - centeredGroupHeight) / 2,
          );
          // The fallback footer stays on the viewport edge. Lifting it as part
          // of the old centered-group treatment consumed the room that should
          // move the logo and grid downward together.
          const mobileGroupOffset = 0;
          root.style.setProperty(
            "--mobile-group-center-offset",
            `${mobileGroupOffset}px`,
          );
          root.style.setProperty(
            "--centered-footer-height",
            `${footerHeight}px`,
          );
          root.dataset.centeredPortraitGroup = String(centeredGroupOffset > 0.5);
          footerTop = getFooterBoundaryTop(root, footer, areaRect.bottom);
        }
        const desktopGridTopLift = desktopSurface && !phoneLandscape
          ? DESKTOP_CELL_HEIGHT_BOOST * VIEW2_ROW_COUNT +
            Math.max(0, DESKTOP_GRID_FOOTER_GAP - GRID_EDGE_GAP)
          : 0;
        const viewportCenteredGridTop =
          (window.innerHeight - qualityTargetGridHeight) / 2;
        const targetGridTop = stackedDesktopJackpots
          ? requiredGridTop
          : mobilePortrait
            ? viewportCenteredGridTop
            : minimumGridTop - desktopGridTopLift;
        if (desktopSurface) {
          resolvedContentTop -= desktopGridTopLift;
          root.style.setProperty("--fluid-content-top", `${resolvedContentTop}px`);
          root.style.setProperty("--header-content-start", `${resolvedContentTop}px`);
        }
        let renderedGridTop = activeGrid?.getBoundingClientRect().top ??
          areaRect.top + resolvedContentTop;
        // Tablet height breakpoints can translate the composed game after the
        // nominal position is calculated. Correct from final rendered pixels
        // so every breakpoint keeps the same logo-to-grid edge gap.
        const renderedTopCorrection = renderedGridTop -
          targetGridTop;
        if (Math.abs(renderedTopCorrection) > 0.25) {
          resolvedContentTop -= renderedTopCorrection;
          root.style.setProperty("--fluid-content-top", `${resolvedContentTop}px`);
          root.style.setProperty("--header-content-start", `${resolvedContentTop}px`);
          renderedGridTop = activeGrid?.getBoundingClientRect().top ?? renderedGridTop;
        }
        const availableRenderedGridHeight = Math.max(
          1,
          footerTop -
            gridEdgeGap -
            renderedGridTop,
        );
        // Phone/tablet symbols must not be enlarged past their authored cell
        // geometry. Beyond this point the raster artwork softens and the reel
        // cells become vertically distorted. Desktop remains full-height.
        const renderedGridHeight = centeredPortraitView2
          ? qualityTargetGridHeight
          : qualityLimitedView2
          ? Math.min(
              availableRenderedGridHeight,
              qualityTargetGridHeight,
            )
          : availableRenderedGridHeight;
        root.style.setProperty(
          "--fluid-view2-grid-height",
          `${renderedGridHeight / Math.max(0.001, scale)}px`,
        );
        if (centeredPortraitView2) {
          const requiredTabletLift = Math.max(
            0,
            renderedGridTop + renderedGridHeight + PORTRAIT_SEQUENCE_GAP -
              footerTop,
          );
          const availableLift = Math.max(0, renderedGridTop - minimumGridTop);
          const gridLift = Math.min(requiredTabletLift, availableLift);
          if (gridLift > 0.25) {
            resolvedContentTop -= gridLift;
            root.style.setProperty("--fluid-content-top", resolvedContentTop + "px");
            root.style.setProperty("--header-content-start", resolvedContentTop + "px");
          }
        }
      } else {
        root.style.removeProperty("--fluid-view2-grid-height");
      }

      // On phones, close the gap above the reels before fitting their height
      // against the footer. Leave the fitted grid width unchanged.
      const reelCells = view2Reels?.querySelectorAll(".lottery-grid-view2-cell");
      if (!proportionalView2 && reelCells?.length && isVisible(footer)) {
        const firstRowTop = reelCells[0].getBoundingClientRect().top;
        const minimumTop = getLayoutLogoBottom() + Math.max(4, jackpotClearance);
        const maximumTop = jackpotClearance && (mobilePortrait || phoneLandscape || stackedDesktopJackpots)
          ? minimumTop + 6 : Number.POSITIVE_INFINITY;
        const topCorrection = Math.min(maximumTop, Math.max(minimumTop, firstRowTop)) - firstRowTop;
        if (Math.abs(topCorrection) > 0.25) {
          resolvedContentTop += topCorrection;
          root.style.setProperty("--fluid-content-top", resolvedContentTop + "px");
          root.style.setProperty("--header-content-start", resolvedContentTop + "px");
        }
        const targetBottom = footer.getBoundingClientRect().top - GRID_FOOTER_GAP;
        for (let pass = 0; pass < 2; pass += 1) {
          const rows = Array.from(reelCells, (cell) => cell.getBoundingClientRect());
          const bottom = Math.max(...rows.map((row) => row.bottom));
          const correction = targetBottom - bottom;
          if (Math.abs(correction) < 0.75 || (correction > 0 && (qualityLimitedView2 || frameLandscape))) break;
          const rowHeight = rows.reduce((sum, row) => sum + row.height, 0) / rows.length;
          const gridHeight = view2Reels.getBoundingClientRect().height;
          const rowSize = Math.max(1, rowHeight + correction / VIEW2_ROW_COUNT) / scale;
          root.style.setProperty("--fluid-view2-cell-height", rowSize + "px");
          if (!frameLandscape) {
            const gridSize = Math.max(1, gridHeight + correction) / scale;
            root.style.setProperty("--fluid-view2-grid-height", gridSize + "px");
          }
        }
        const largePhone = mobilePortrait && (viewport?.width ?? window.innerWidth) >= 390 &&
          (viewport?.height ?? window.innerHeight) >= 780;
        const gridGrowth = 10 * VIEW2_ROW_COUNT;
        const gridBounds = view2Reels.getBoundingClientRect();
        if (largePhone && targetBottom - gridBounds.bottom >= gridGrowth) {
          const cellHeight = reelCells[0].getBoundingClientRect().height;
          root.style.setProperty("--fluid-view2-cell-height", (cellHeight + 10) / scale + "px");
          root.style.setProperty("--fluid-view2-grid-height", (gridBounds.height + gridGrowth) / scale + "px");
        }
      }

      if (proportionalView2) {
        const tablet = portraitTablet || root.hasAttribute("data-compact-header");
        const cellWidth = tablet ? 242.65696716308594 : VIEW2_CELL_WIDTH;
        const cellHeight = tablet ? 157.01332092285156 : VIEW2_CELL_HEIGHT;
        const boardWidth = tablet ? 5 * cellWidth + 4 * VIEW2_GRID_GAP + 12 : VIEW2_BOARD_WIDTH;
        const boardHeight = tablet ? VIEW2_ROW_COUNT * cellHeight + 2 * VIEW2_GRID_GAP + 8 : VIEW2_BOARD_HEIGHT;
        const stackedContentBottom = jackpotClearance
          ? logoBottom + jackpotClearance - JACKPOT_GRID_GAP - (stackedDesktopJackpots ? 10 : 0)
          : logoBottom;
        const landscapeView2 = areaRect.width > areaRect.height;
        const clearance = phoneLandscape ? 10 : landscapeView2 ? 20 : GRID_EDGE_GAP;
        const top = Math.max(logoBottom, stackedContentBottom, mobileTabletLogoTop) + clearance;
        const bottom = footerTop - clearance;
        const height = Math.max(1, bottom - top);
        const width = Math.max(1, landscapeWidth - 2 * clearance);
        const fittedWidth = landscapeView2 ? boardWidth : boardWidth + 2 * VIEW2_WIN_NUMBER_OVERHANG;
        scale = Math.min(tablet && !landscapeView2 ? 1 : Infinity,
          width / fittedWidth, height / boardHeight);
        root.setAttribute("data-proportional-view2", "");
        root.style.setProperty("--fluid-content-scale", String(scale));
        root.style.setProperty("--fitted-view2-board-width", boardWidth + "px");
        root.style.setProperty("--fluid-view2-grid-height", boardHeight + "px");
        root.style.setProperty("--fluid-view2-cell-height", cellHeight + "px");
        root.style.setProperty("--fluid-view2-grid-gap", VIEW2_GRID_GAP + "px");
        if (phoneLandscape) {
          const fittedHeight = height / scale;
          const cellHeight = Math.max(1, (fittedHeight - 2 * VIEW2_GRID_GAP - 8) / VIEW2_ROW_COUNT);
          root.style.setProperty("--fluid-view2-grid-height", fittedHeight + "px");
          root.style.setProperty("--fluid-view2-cell-height", cellHeight + "px");
        }
        const board = view2Reels.getBoundingClientRect();
        const centeredTop = top + (height - board.height) / 2;
        resolvedContentTop += centeredTop - board.top;
        root.style.setProperty("--fluid-content-top", resolvedContentTop + "px");
        root.style.setProperty("--header-content-start", resolvedContentTop + "px");
      }

      if (view1Grid && (mobilePortrait || phoneLandscape) && isVisible(footer)) {
        root.setAttribute("data-mobile-view1-fit", "");
        const rows = Array.from(view1Grid.querySelectorAll(".lottery-grid-view1__row-cells"), row =>
          row.querySelector(".lottery-grid-view1-cell")).filter(Boolean);
        if (rows.length) {
          const cellHeight = getComputedStyle(rows[0]).height;
          root.style.setProperty("--mobile-view1-natural-cell-height", cellHeight);
        }
        const targetBottom = footer.getBoundingClientRect().top - GRID_FOOTER_GAP;
        for (let pass = 0; pass < 2 && rows.length; pass += 1) {
          const bounds = rows.map(cell => cell.getBoundingClientRect());
          const correction = targetBottom - view1Grid.getBoundingClientRect().bottom;
          if (correction >= -0.75) break;
          const currentHeight = bounds.reduce((sum, rect) => sum + rect.height, 0) / bounds.length;
          const fittedHeight = Math.max(1, currentHeight + correction / rows.length) / scale;
          root.style.setProperty("--mobile-view1-cell-height", fittedHeight + "px");
        }
      }

      const gridOnlyLandscape = view1Grid && areaRect.width > areaRect.height &&
        !isVisible(root.querySelector(".main-container__left")) &&
        !isVisible(root.querySelector(".main-container__right"));
      if (view1Grid && (mobilePortrait || gridOnlyLandscape)) {
        const areaStyle = getComputedStyle(area);
        const horizontalPadding = (parseFloat(areaStyle.paddingLeft) || 0) +
          (parseFloat(areaStyle.paddingRight) || 0);
        const portraitInset = gridOnlyLandscape ? Math.max(horizontalPadding, phoneLandscape ? 20 : 60)
          : mobilePortrait ? Math.max(horizontalPadding, 20) : horizontalPadding;
        const availableWidth = Math.max(1, Math.min(areaRect.width - portraitInset, landscapeWidth));
        root.style.setProperty("--portrait-view1-width", availableWidth / scale + "px");
      }

      const phoneBoard = view1Grid || view2Reels;
      if (!proportionalView2 && (mobilePortrait || phoneLandscape || portraitTablet) && !root.hasAttribute("data-compact-header") &&
          isVisible(phoneBoard) && isVisible(footer)) {
        const boardBounds = phoneBoard.getBoundingClientRect();
        const footerGap = footer.getBoundingClientRect().top - boardBounds.bottom;
        const phoneHeight = viewport?.height ?? window.innerHeight;
        const targetGap = Math.min(50, 15 + Math.max(0, phoneHeight - 600) * (35 / 300));
        const available = Math.max(0, footerGap - targetGap);
        if (available > 1) {
          const logoBottom = getLayoutLogoBottom() + (jackpotsAboveLogo ? jackpotClearance - JACKPOT_GRID_GAP : 0);
          const logoGapNeeded = jackpotsAboveLogo ? Math.max(0, targetGap - JACKPOT_LOGO_GAP) : 0;
          const gridGapNeeded = Math.max(0, targetGap - (boardBounds.top - logoBottom));
          const totalNeeded = logoGapNeeded + gridGapNeeded;
          const fraction = Math.min(1, available / Math.max(1, totalNeeded));
          const logoGap = logoGapNeeded * fraction;
          const gridGap = gridGapNeeded * fraction;
          const drop = Math.max(0, available - logoGap - gridGap);
          resolvedContentTop += drop + logoGap + gridGap;
          root.style.setProperty("--fluid-content-top", resolvedContentTop + "px");
          root.style.setProperty("--header-content-start", resolvedContentTop + "px");
          root.style.setProperty("--phone-layout-drop", drop + "px");
          root.style.setProperty("--phone-logo-extra-gap", logoGap + "px");
        }
      }

      if (gridOnlyLandscape && isVisible(footer)) {
        const clearance = phoneLandscape ? 10 : 30;
        const contentBottom = logo.getBoundingClientRect().bottom;
        const cardsBottom = jackpotRow?.getBoundingClientRect().bottom ?? contentBottom;
        const topLimit = Math.max(contentBottom, cardsBottom, mobileTabletLogoTop) + clearance;
        const bottomLimit = footer.getBoundingClientRect().top - clearance;
        const cells = Array.from(view1Grid.querySelectorAll(".lottery-grid-view1__row-cells"),
          row => row.querySelector(".lottery-grid-view1-cell")).filter(Boolean);
        const board = view1Grid.getBoundingClientRect();
        const overflow = board.height - Math.max(1, bottomLimit - topLimit);
        if ((overflow > 0 || phoneLandscape) && cells.length) {
          const currentHeight = cells[0].getBoundingClientRect().height;
          root.style.setProperty("--mobile-view1-cell-height",
            Math.max(1, currentHeight - overflow / cells.length) / scale + "px");
        }
        const fitted = view1Grid.getBoundingClientRect();
        const top = topLimit + Math.max(0, bottomLimit - topLimit - fitted.height) / 2;
        resolvedContentTop += top - fitted.top;
        root.style.setProperty("--fluid-content-top", resolvedContentTop + "px");
        root.style.setProperty("--header-content-start", resolvedContentTop + "px");
      }

      if (desktopView1 && isVisible(footer)) {
        const rowBounds = boardElements.map(element => element.getBoundingClientRect());
        const rowTop = Math.min(...rowBounds.map(rect => rect.top));
        const rowBottom = Math.max(...rowBounds.map(rect => rect.bottom));
        const contentBottom = jackpotClearance
          ? logoBottom + jackpotClearance - JACKPOT_GRID_GAP - (stackedDesktopJackpots ? 10 : 0)
          : logoBottom;
        const availableTop = Math.max(contentBottom, mobileTabletLogoTop);
        const availableBottom = footer.getBoundingClientRect().top;
        const rowHeight = rowBottom - rowTop;
        if (availableBottom - availableTop >= rowHeight) {
          const centeredTop = availableTop + (availableBottom - availableTop - rowHeight) / 2;
          resolvedContentTop += centeredTop - rowTop;
          root.style.setProperty("--fluid-content-top", resolvedContentTop + "px");
          root.style.setProperty("--header-content-start", resolvedContentTop + "px");
        }
      }

      const fixedShortGrid = (view1Grid || view2Reels) && isVisible(footer) &&
        window.matchMedia("(orientation: landscape) and (min-width: 850px) and (max-width: 960px) and (min-height: 220px) and (max-height: 260px)").matches;
      if (fixedShortGrid) {
        const targetHeight = 116 + Math.min(40, Math.max(0, window.innerHeight - 220));
        const topEdge = Math.max(mobileTabletLogoTop, logo.getBoundingClientRect().bottom);
        const availableHeight = Math.max(1, footer.getBoundingClientRect().top - topEdge - 4);
        const fit = Math.min(1, (landscapeWidth - 20) / 806, availableHeight / targetHeight);
        root.style.setProperty("--short-grid-height", targetHeight + "px");
        const symbolGrowth = (targetHeight - 116) / 40;
        root.style.setProperty("--short-symbol-width", 45.3 + 20.6 * symbolGrowth + "px");
        root.style.setProperty("--short-symbol-height", 29.3 + 13.3 * symbolGrowth + "px");
        root.style.setProperty("--short-grid-scale", String(fit));
        root.style.setProperty("--short-grid-top", topEdge - areaRect.top +
          (footer.getBoundingClientRect().top - topEdge - targetHeight * fit) / 2 + "px");
        root.setAttribute("data-fixed-short-grid", "");
      }

      root.style.setProperty("--fluid-ticket-font-size", `${14 / scale}px`);
      root.style.setProperty("--fluid-ticket-min-height", `${56 / scale}px`);
      root.style.setProperty("--fluid-ticket-padding", `${16 / scale}px ${16 / scale}px ${16 / scale}px ${24 / scale}px`);
      root.style.setProperty("--fluid-ticket-radius", `${18 / scale}px`);
      root.style.setProperty("--fluid-ticket-gap", `${16 / scale}px`);
      root.style.setProperty("--fluid-ticket-icon-size", `${24 / scale}px`);
      root.style.setProperty("--fluid-ticket-mobile-min-height", `${52 / scale}px`);
      root.style.setProperty("--fluid-ticket-mobile-padding", `${10 / scale}px ${12 / scale}px`);
      root.style.setProperty("--fluid-ticket-mobile-radius", `${14 / scale}px`);
      const ticketVisualWidth = center.querySelector(".grid-bottom-panel")?.getBoundingClientRect().width || areaRect.width;
      const mobileTicketTextSize = Math.max(9, Math.min(14, ticketVisualWidth * 0.042));
      const mobileTicketDrawSize = Math.max(12, Math.min(18, ticketVisualWidth * 0.055));
      const mobileTicketDrawLineHeight = mobileTicketDrawSize + 3;
      const mobileTicketIconSize = Math.max(20, Math.min(28, ticketVisualWidth * 0.08));
      root.style.setProperty("--fluid-ticket-mobile-draw-font-size", `${mobileTicketDrawSize / scale}px`);
      root.style.setProperty("--fluid-ticket-mobile-draw-line-height", `${mobileTicketDrawLineHeight / scale}px`);
      root.style.setProperty("--fluid-ticket-mobile-text-font-size", `${mobileTicketTextSize / scale}px`);
      root.style.setProperty("--fluid-ticket-mobile-gap", `${10 / scale}px`);
      root.style.setProperty("--fluid-ticket-mobile-icon-size", `${mobileTicketIconSize / scale}px`);
      root.style.setProperty("--fluid-ticket-close-inset", `${18 / scale}px`);
      root.style.setProperty("--fluid-ticket-offset", `${5 / scale}px`);

      lastViewportFit = viewportFit;
      if (!initialFitStarted) {
        initialFitStarted = true;
        // The loader remains opaque while CSS commits, then this final pass reads committed geometry.
        readyFrame = requestAnimationFrame(() => {
          readyFrame = requestAnimationFrame(() => {
            fit(true);
            mountObserver?.disconnect();
            setLayoutReady(true);
          });
        });
      }
    };
    const scheduleFit = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    const onViewportScroll = () => {
      if (window.matchMedia("(orientation: landscape)").matches) scheduleFit();
    };

    fit();
    mountObserver = new MutationObserver((records) => {
      if (records.every(({target}) => (target.nodeType === 1 ? target : target.parentElement)?.closest(".grid-bottom-panel"))) return;
      if (!initialFitStarted || records.some(({ target }) =>
        (target.nodeType === 1 ? target : target.parentElement)?.closest(".payouts"))) scheduleFit();
    });
    mountObserver.observe(root, { childList: true, subtree: true });
    const observer = new ResizeObserver(scheduleFit);
    [document.documentElement, root, root.parentElement?.querySelector("header"), root.querySelector(".game_area"), root.querySelector(".header_img"), root.querySelector(".chooser-jackpots--in-game"), getFooter(root)]
      .filter(Boolean).forEach((element) => observer.observe(element));
    window.addEventListener("resize", scheduleFit, { passive: true });
    window.visualViewport?.addEventListener("resize", scheduleFit, { passive: true });
    window.visualViewport?.addEventListener("scroll", onViewportScroll, { passive: true });
    window.screen.orientation?.addEventListener?.("change", scheduleFit);
    document.addEventListener("fullscreenchange", fit);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      if (readyFrame) cancelAnimationFrame(readyFrame);
      observer.disconnect();
      mountObserver?.disconnect();
      window.removeEventListener("resize", scheduleFit);
      window.visualViewport?.removeEventListener("resize", scheduleFit);
      window.visualViewport?.removeEventListener("scroll", onViewportScroll);
      window.screen.orientation?.removeEventListener?.("change", scheduleFit);
      document.removeEventListener("fullscreenchange", fit);
    };
  }, [rootRef, layoutMode]);

  return layoutReady;
}
