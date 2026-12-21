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
const VIEW2_EXTRA_CELL_HEIGHT = 30;
const VIEW2_ROW_COUNT = 3;
const MOBILE_PORTRAIT_CELL_HEIGHT_BOOST = 10;
const DESKTOP_GRID_FOOTER_GAP = 20;
const GRID_FOOTER_GAP = 12;
const DESKTOP_CELL_HEIGHT_BOOST = 3;
const VIEW2_GRID_CONTENT_HEIGHT = 629;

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
      const footerTopForReserve = getFooterBoundaryTop(root, footer, areaBounds?.bottom);
      const footerReserve = areaBounds
        ? Math.max(0, areaBounds.bottom - footerTopForReserve)
        : 0;
      const fixedFooterBottom = footer
        ? Math.max(0, window.innerHeight - footer.getBoundingClientRect().top)
        : 0;
      const shortFrame = root.getBoundingClientRect().height <= 620;
      const mobilePortrait = window.matchMedia("(max-width: 639px) and (orientation: portrait)").matches;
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

      // The jackpot row positions the logo after the grid is fitted.
      const getLayoutLogoBottom = () => logo.getBoundingClientRect().bottom -
        (parseFloat(logo.style.getPropertyValue("--jackpot-logo-offset-y")) || 0);

      const desktopViewport = window.matchMedia("(min-width: 1025px)").matches;
      const fullHeightView2 = root.classList.contains("view-2");
      const frameLandscape = window.matchMedia(
        "(orientation: landscape) and (max-width: 1280px)",
      ).matches;
      const desktopView1 = root.classList.contains("view-1") && desktopViewport && !frameLandscape;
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
      const contentTop = Math.max(GAP, logoHeight - headerHeight + GAP);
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
      const jackpotClearance = jackpotRow && !window.matchMedia(DESKTOP_JACKPOT_QUERY).matches
        ? JACKPOT_LOGO_GAP + jackpotRow.offsetHeight + JACKPOT_GRID_GAP : 0;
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
        const availableHeight = Math.max(1, footerTop - 20 -
          (areaRect.top + resolvedContentTop));
        const panels = boardElements.map((element) => ({
          element,
          rect: element.getBoundingClientRect(),
        }));
        const gap = parseFloat(getComputedStyle(root.querySelector(".frame-content")).columnGap) || 0;
        const grid = panels.find(({ element }) => element === center);
        const sideWidth = panels.reduce((sum, { element, rect }) =>
          sum + (element === center ? 0 : rect.width), 0);
        const gridWidth = Math.max(1, areaRect.width - 40 - sideWidth -
          gap * (panels.length - 1));
        const visibleGridParts = Array.from(center.querySelectorAll(
          ".lottery-grid-view1, .lottery-grid-view1-cell"
        )).filter(isVisible).map((element) => element.getBoundingClientRect());
        const overhang = Math.max(0, ...visibleGridParts.flatMap((rect) => [
          grid.rect.left - rect.left, rect.right - grid.rect.right,
        ]));
        const gapCount = panels.length - 1;
        const gridZoom = Math.min(availableHeight / Math.max(1, grid.rect.height),
          gridWidth / Math.max(1, grid.rect.width),
          Math.max(1, areaRect.width - 40 - sideWidth - 20 * gapCount) /
            Math.max(1, grid.rect.width + overhang * gapCount));
        root.style.setProperty("--desktop-view1-gap",
          20 + "px");
        root.style.setProperty("--desktop-view1-center-zoom", String(gridZoom));
        // Preserve the fitted vertical scale; spend the remaining width on cells.
        const fittedGap = 20;
        const maximumGridWidth = Math.max(1,
          areaRect.width - 40 - sideWidth - fittedGap * gapCount);
        root.style.setProperty("--desktop-view1-grid-width",
          maximumGridWidth / Math.max(0.001, gridZoom) + "px");
        root.style.setProperty("--desktop-view1-panel-height", availableHeight + "px");
        root.style.setProperty("--fluid-footer-reserve",
          `${Math.max(20, areaRect.bottom - footerTop + 20)}px`);
        // Keep panels inside the viewport; only the grid yields width.
        const leftPanel = root.querySelector(".main-container__left");
        const rightPanel = root.querySelector(".main-container__right");
        for (let pass = 0; pass < 3; pass += 1) {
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
      const landscapeBoardWidth = Math.max(1, Math.min(
        landscapeWidth * 0.72,
        (footerTop - landscapeBoardTop - GRID_EDGE_GAP) * 3.2,
      ));
      const landscapeView1Scale = frameLandscape && !fullHeightView2
        ? Math.max(0.05, Math.min(
            availableBoardHeight / fittedBoardHeight,
            (landscapeWidth - landscapeBoardWidth - 2 * GRID_EDGE_GAP) /
              Math.max(1, bounds.right - bounds.left - center.getBoundingClientRect().width),
          ) * 0.995)
        : null;
      const scale = desktopScale ?? landscapeView1Scale ?? landscapeView2Scale ?? view2WidthScale ??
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
      if (frameLandscape) {
        const fittedWidth = fullHeightView2 ? view2TargetWidth : landscapeBoardWidth;
        root.style.setProperty("--landscape-fitted-board-width", `${fittedWidth / scale}px`);
      }
      const view1Grid = !fullHeightView2 && activeGrid?.querySelector(".lottery-grid-view1");
      if (view1Grid) {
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
      if (frameLandscape && fullHeightView2 && isVisible(footer)) {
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
      if (fullHeightView2 && !frameLandscape) {
        // Width continues to control the uniform composition scale. Stretch
        // only the three reel rows vertically so their rendered box always
        // spans the measured logo-to-footer space with a 10px gap at both
        // edges, regardless of iframe height.
        const qualityRenderedGridHeight = VIEW2_GRID_CONTENT_HEIGHT * scale +
          VIEW2_GRID_GAP * 2;
        const logoBottom = getLayoutLogoBottom();
        const unusedQualitySpace = qualityLimitedView2
          ? footerTop - gridEdgeGap - (logoBottom + gridEdgeGap) -
            qualityRenderedGridHeight
          : 0;
        const requestedQualityGridGrowth =
          VIEW2_EXTRA_CELL_HEIGHT * VIEW2_ROW_COUNT;
        const qualityGridGrowth = qualityLimitedView2 && !mobilePortrait &&
          unusedQualitySpace >= requestedQualityGridGrowth
          ? requestedQualityGridGrowth
          : 0;
        const qualityTargetGridHeight = qualityRenderedGridHeight +
          qualityGridGrowth +
          (mobilePortrait
            ? MOBILE_PORTRAIT_CELL_HEIGHT_BOOST * VIEW2_ROW_COUNT
            : 0);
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
        const targetGridTop = mobilePortrait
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
      if (reelCells?.length && isVisible(footer)) {
        const firstRowTop = reelCells[0].getBoundingClientRect().top;
        const minimumTop = getLayoutLogoBottom() + Math.max(4, jackpotClearance);
        const maximumTop = jackpotClearance && (mobilePortrait || phoneLandscape)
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
          if (Math.abs(correction) < 0.75) break;
          const rowHeight = rows.reduce((sum, row) => sum + row.height, 0) / rows.length;
          const gridHeight = view2Reels.getBoundingClientRect().height;
          const rowSize = Math.max(1, rowHeight + correction / VIEW2_ROW_COUNT) / scale;
          root.style.setProperty("--fluid-view2-cell-height", rowSize + "px");
          if (!frameLandscape) {
            const gridSize = Math.max(1, gridHeight + correction) / scale;
            root.style.setProperty("--fluid-view2-grid-height", gridSize + "px");
          }
        }
      }

      if (view1Grid && (mobilePortrait || phoneLandscape) && isVisible(footer)) {
        root.setAttribute("data-mobile-view1-fit", "");
        const rows = Array.from(view1Grid.querySelectorAll(".lottery-grid-view1__row-cells"), row =>
          row.querySelector(".lottery-grid-view1-cell")).filter(Boolean);
        const targetBottom = footer.getBoundingClientRect().top - GRID_FOOTER_GAP;
        for (let pass = 0; pass < 2 && rows.length; pass += 1) {
          const bounds = rows.map(cell => cell.getBoundingClientRect());
          const correction = targetBottom - view1Grid.getBoundingClientRect().bottom;
          if (Math.abs(correction) < 0.75) break;
          const currentHeight = bounds.reduce((sum, rect) => sum + rect.height, 0) / bounds.length;
          const fittedHeight = Math.max(1, currentHeight + correction / rows.length) / scale;
          root.style.setProperty("--mobile-view1-cell-height", fittedHeight + "px");
        }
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
