import { formatBalance } from "../../utils/formatBalance.js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./BottomBar.css";
import { useLanguage } from "../../i18n.jsx";
import { getTicketWinAmount } from "../../utils/gameResult.js";
import BasicControlButton from "../basicControlButton/BasicControlButton.jsx";
import TakeMoneyButton from "../takeMoneyButton/TakeMoneyButton.jsx";
import {
  buildBottomBarControls,
  getBottomBarLabel,
} from "../../viewModels/bottomBarControls.js";

export default function BottomBar(inputProps) {
  const [showAllLineWins, setShowAllLineWins] = useState(false);
  const freeSpinControlsLocked = Boolean(inputProps.freeSpinRoundStarted);
  const props = { ...inputProps, disabled: inputProps.disabled || freeSpinControlsLocked };
  const shortLandscape = useShortLandscape();
  const { language, t, toggleLanguage } = useLanguage();
  const doubleLeftLabel = language === "tg" ? t("left") : "\u041b\u0435\u0432\u044b\u0439";
  const doubleRightLabel = language === "tg" ? t("right") : "\u041f\u0440\u0430\u0432\u044b\u0439";
  const controls = buildBottomBarControls({
    ...props,
    primaryActionCollectsWin:
      props.primaryActionCollectsWin && props.revealComplete !== false,
    toggleLanguage,
  }).map(control => freeSpinControlsLocked ? { ...control, disabled: true } : control);
  const balance = formatBalance(props.player?.balance);
  const totalPurchase = formatMoney(props.totalPurchase);
  const ticketWinAmount = getTicketWinAmount(
    props.spinResult,
    props.doublingState,
  );
  // FreeSpin > 0 on an ordinary result means the bonus was awarded, not that
  // its round has started. Keep showing that ordinary Spin's win until the
  // player starts the bonus (or Auto Express starts it after the prompt).
  const isFreeSpinResultForWinDisplay =
    props.spinResult?.isFreeSpin === true;
  const awaitingNormalSpinFreeSpinReveal =
    props.revealComplete === false &&
    props.spinResult?.isFreeSpin !== true &&
    Number(props.spinResult?.FreeSpin ?? 0) > 0;
  const showFreeSpinsTotal =
    !awaitingNormalSpinFreeSpinReveal &&
    props.freeSpinsWinTotal != null &&
    (props.freeSpinRoundStarted ||
      isFreeSpinResultForWinDisplay ||
      Number(props.freeSpinsLeft ?? 0) <= 0);
  const showTotalLabel = showFreeSpinsTotal &&
    (props.freeSpinRoundStarted || isFreeSpinResultForWinDisplay || Number(props.freeSpinsWinTotal) > 0);
  const winLabel = t(showTotalLabel ? "totalWinning" : "win");
  // Retain the last visually completed total while the next board is concealed/revealing.
  // A recovered or newly received series total must not bypass the reveal gate.
  const revealedFreeSpinsTotal = useRef(
    props.revealComplete === false ? 0 : (props.freeSpinsWinTotal ?? 0),
  );
  useEffect(() => {
    if (props.revealComplete !== false) {
      revealedFreeSpinsTotal.current = props.freeSpinsWinTotal ?? 0;
    }
  }, [props.revealComplete, props.freeSpinsWinTotal]);
  const visibleFreeSpinsTotal = props.revealComplete === false
    ? revealedFreeSpinsTotal.current
    : props.freeSpinsWinTotal;
  const currentWin = formatMoney(
    showFreeSpinsTotal
      ? visibleFreeSpinsTotal
      : (props.revealComplete === false ? 0 : ticketWinAmount),
  );
  const revealedLineWins = props.revealComplete === false ? [] : (props.lineWins ?? []);
  const confirmedLineWins = revealedLineWins.map((line) => ({
    ...line,
    totalWin: getConfirmedLineWinAmount(line, props.stake),
  })).filter((line) => line.totalWin > 0);
  const activeLineAmount = getConfirmedLineWinAmount(props.activeWinLine, props.stake);
  const activeLineWin = props.revealComplete !== false && activeLineAmount > 0
    ? { ...props.activeWinLine, totalWin: activeLineAmount }
    : null;
  const currency = props.player?.currency ?? "";
  const lineWord = language === "tg" ? "Хат" : "Линия";
  const activeWinTitle = winLabel;
  const activeWinDetail = activeLineWin
    ? `${lineWord} ${activeLineWin.lineId} — ${formatMoney(activeLineWin.totalWin)} ${currency}`.trim()
    : "";
  useEffect(() => setShowAllLineWins(false), [props.spinResult?.idCard]);
  const normalSpinWinAmount = getTicketWinAmount(props.spinResult, null);
  const isFreeSpinResult =
    props.spinResult?.isFreeSpin === true ||
    Number(props.spinResult?.FreeSpin ?? 0) > 0;
  const hasFreeSpins = props.freeSpinHistoryMissing || Number(props.freeSpinsLeft ?? 0) > 0;
  const showDoubleOffer =
    !hasFreeSpins && props.revealComplete !== false &&
    (props.doubleOfferAvailable ||
      (!props.autoPlayOn &&
        !isFreeSpinResult &&
        props.spinResult?.creditedToBalance !== true &&
        normalSpinWinAmount > 0));
  const chooserDisabled = props.disabled || props.paytableControlsLocked;
  const showFreeSpinCounter =
    !awaitingNormalSpinFreeSpinReveal && hasFreeSpins;

  const footerRef = useRef(null);
  useLayoutEffect(() => {
    const footer = footerRef.current;
    if (!footer) return undefined;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.target.offsetHeight;
        if (height > 0) {
          entry.target.closest(".footer-block").style.setProperty("--footer-value-height", height + "px");
        }
      }
    });

    for (const block of footer.querySelectorAll(".footer-block")) {
      const metric = block.querySelector(".bottom-bar-metric:not(.winning-metric) .bottom-bar-metric__value");
      if (!metric) continue;
      if (metric.offsetHeight > 0) {
        block.style.setProperty("--footer-value-height", metric.offsetHeight + "px");
      }
      observer.observe(metric, { box: "border-box" });
    }
    return () => observer.disconnect();
  }, []);

  return (
    <footer className="bottom-bar" ref={footerRef}>
      <div className="footer-block footer-block-desktop">
        <BottomBarMetric title={t("balance")} value={balance} />
        <BottomBarMetric title={t("purchaseAmount")} value={totalPurchase} />
        <WinningMetric title={activeWinTitle} detail={activeWinDetail} value={currentWin} totalTitle={t("totalWinning")}
          totalValue={`${currentWin} ${currency}`.trim()} showTotal={false}
          lineWins={confirmedLineWins} lineWord={lineWord} currency={currency}
          open={showAllLineWins} onToggle={() => setShowAllLineWins((value) => !value)} />
        {props.isVisualDoubling ? (
          <DoubleScenePickButtons
            disabled={props.disabled || props.doublingState?.loading}
            leftLabel={doubleLeftLabel}
            onPickLeft={props.onPickLeft}
            onPickRight={props.onPickRight}
            rightLabel={doubleRightLabel}
          />
        ) : (
          <>
        {showFreeSpinCounter ? (
          <FooterFreeSpins
            count={props.freeSpinHistoryMissing ? "?" : props.freeSpinsLeft}
            label={t("freeSpinsFooter")}
            sizingLabel={t("lotteryBet")}
            sizingValue={formatMoney(props.stake, shortLandscape)}
          />
        ) : showDoubleOffer ? (
          <TabletDoubleButton
            disabled={props.disabled || props.doublingState?.loading}
            label={language === "tg" ? "\u0414\u0423 \u0411\u0410\u0420\u041e\u0411\u0410\u0420" : "\u0423\u0414\u0412\u041e\u0418\u0422\u042c"}
            onClick={props.onDouble}
            sizingLabel={t("lotteryBet")}
            sizingValue={formatMoney(props.stake, shortLandscape)}
          />
        ) : (
          <BottomBarStepper
            disabled={chooserDisabled}
            label={t("lotteryBet")}
            onDecrease={props.onDecreaseStake}
            onIncrease={props.onIncreaseStake}
            value={formatMoney(props.stake, shortLandscape)}
            variant="bet"
          />
        )}
        <BottomBarStepper
          disabled={chooserDisabled}
          label={t("lotteryCombination")}
          onDecrease={props.onDecreaseCombination}
          onIncrease={props.onIncreaseCombination}
          value={formatCombinationValue(props.selectedCombination)}
          variant="combination"
        />
          </>
        )}
        <InfoButton
          active={props.infoActive}
          disabled={props.disabled}
          label={t("info")}
          onClick={props.onInfo}
        />

        {controls.map((control) =>
          renderBottomBarControl(control, { language, t }),
        )}
      </div>

      <div className="footer-block-tablet footer-block">
        <div className="footer-flex">
          <InfoButton
            active={props.infoActive}
            disabled={props.disabled}
            label={t("info")}
            onClick={props.onInfo}
          />
          <WinningMetric title={activeWinTitle} detail={activeWinDetail} value={currentWin} totalTitle={t("totalWinning")}
            totalValue={`${currentWin} ${currency}`.trim()} showTotal={false}
            lineWins={confirmedLineWins} lineWord={lineWord} currency={currency}
            open={showAllLineWins} onToggle={() => setShowAllLineWins((value) => !value)} />
          <BottomBarMetric title={t("balance")} value={balance} />
          <BottomBarMetric title={t("purchaseAmount")} value={totalPurchase} />
        </div>

        <div className="footer-flex">
          {props.isVisualDoubling ? (
            <DoubleScenePickButtons
              disabled={props.disabled || props.doublingState?.loading}
              leftLabel={doubleLeftLabel}
              onPickLeft={props.onPickLeft}
              onPickRight={props.onPickRight}
              rightLabel={doubleRightLabel}
            />
          ) : (
            <>
          {showFreeSpinCounter ? (
          <FooterFreeSpins
            count={props.freeSpinHistoryMissing ? "?" : props.freeSpinsLeft}
            label={t("freeSpinsFooter")}
            sizingLabel={t("lotteryBet")}
            sizingValue={formatMoney(props.stake, shortLandscape)}
          />
        ) : showDoubleOffer ? (
            <TabletDoubleButton
              disabled={props.disabled || props.doublingState?.loading}
              label={language === "tg" ? "\u0414\u0423 \u0411\u0410\u0420\u041e\u0411\u0410\u0420" : "\u0423\u0414\u0412\u041e\u0418\u0422\u042c"}
              onClick={props.onDouble}
              sizingLabel={t("lotteryBet")}
              sizingValue={formatMoney(props.stake, shortLandscape)}
            />
          ) : (
            <BottomBarStepper
              disabled={chooserDisabled}
              label={t("lotteryBet")}
              onDecrease={props.onDecreaseStake}
              onIncrease={props.onIncreaseStake}
              value={formatMoney(props.stake, shortLandscape)}
              variant="bet"
            />
          )}
          <BottomBarStepper
            disabled={chooserDisabled}
            label={t("lotteryCombination")}
            onDecrease={props.onDecreaseCombination}
            onIncrease={props.onIncreaseCombination}
            value={formatCombinationValue(props.selectedCombination)}
            variant="combination"
          />
            </>
          )}
          {controls.map((control) =>
            renderBottomBarControl(control, { language, t }),
          )}
        </div>
      </div>

      <div className="footer-block-mobile footer-block">
        <InfoButton
          active={props.infoActive}
          disabled={props.disabled}
          label={t("info")}
          onClick={props.onInfo}
        />
        <WinningMetric title={activeWinTitle} detail={activeWinDetail} value={currentWin} totalTitle={t("totalWinning")}
          totalValue={`${currentWin} ${currency}`.trim()} showTotal={false}
          lineWins={confirmedLineWins} lineWord={lineWord} currency={currency}
          open={showAllLineWins} onToggle={() => setShowAllLineWins((value) => !value)} />
        <div className="footer-flex footer-flex--mobile-metrics">
          <BottomBarMetric title={t("balance")} value={balance} />
          <BottomBarMetric title={t("purchaseAmount")} value={totalPurchase} />
        </div>

        <div className="footer-flex footer-flex--mobile-settings">
          {props.isVisualDoubling ? (
            <DoubleScenePickButtons
              disabled={props.disabled || props.doublingState?.loading}
              leftLabel={doubleLeftLabel}
              onPickLeft={props.onPickLeft}
              onPickRight={props.onPickRight}
              rightLabel={doubleRightLabel}
            />
          ) : (
            <>
          {showFreeSpinCounter ? (
          <FooterFreeSpins
            count={props.freeSpinHistoryMissing ? "?" : props.freeSpinsLeft}
            label={t("freeSpinsFooter")}
            sizingLabel={t("lotteryBet")}
            sizingValue={formatMoney(props.stake, shortLandscape)}
          />
        ) : showDoubleOffer ? (
            <TabletDoubleButton
              disabled={props.disabled || props.doublingState?.loading}
              label={language === "tg" ? "\u0414\u0423 \u0411\u0410\u0420\u041e\u0411\u0410\u0420" : "\u0423\u0414\u0412\u041e\u0418\u0422\u042c"}
              onClick={props.onDouble}
              sizingLabel={t("lotteryBet")}
              sizingValue={formatMoney(props.stake, shortLandscape)}
            />
          ) : (
            <BottomBarStepper
              disabled={chooserDisabled}
              label={t("lotteryBet")}
              onDecrease={props.onDecreaseStake}
              onIncrease={props.onIncreaseStake}
              value={formatMoney(props.stake, shortLandscape)}
              variant="bet"
            />
          )}
          <BottomBarStepper
            disabled={chooserDisabled}
            label={t("lotteryCombination")}
            onDecrease={props.onDecreaseCombination}
            onIncrease={props.onIncreaseCombination}
            value={formatCombinationValue(props.selectedCombination)}
            variant="combination"
          />
            </>
          )}
        </div>
        <div className="footer-flex footer-flex--mobile-actions">
          {controls.map((control) =>
            renderBottomBarControl(control, { language, t }),
          )}
        </div>
      </div>
    </footer>
  );
}

function DoubleScenePickButtons({ disabled, leftLabel, onPickLeft, onPickRight, rightLabel }) {
  return (
    <>
      <button
        className="double-scene-pick-button"
        disabled={disabled}
        onClick={onPickLeft}
        type="button"
      >
        {leftLabel}
      </button>
      <button
        className="double-scene-pick-button"
        disabled={disabled}
        onClick={onPickRight}
        type="button"
      >
        {rightLabel}
      </button>
    </>
  );
}

function InfoButton({ active, disabled, label, onClick }) {
  return (
    <button
      aria-pressed={active}
      className="information-button"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <span> {label}</span>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="30"
        height="30"
        viewBox="0 0 30 30"
        fill="none"
      >
        <path
          d="M15 2.5C21.9035 2.5 27.5 8.09644 27.5 15C27.5 21.9035 21.9035 27.5 15 27.5C8.09644 27.5 2.5 21.9035 2.5 15C2.5 8.09644 8.09644 2.5 15 2.5ZM11.875 13.75V16.25H13.75V18.75H11.875V21.25H18.125V18.75H16.25V15C16.25 14.3096 15.6904 13.75 15 13.75H11.875ZM14.6875 8.75C13.8245 8.75 13.125 9.44955 13.125 10.3125C13.125 11.1755 13.8245 11.875 14.6875 11.875C15.5505 11.875 16.25 11.1755 16.25 10.3125C16.25 9.44955 15.5505 8.75 14.6875 8.75Z"
          fill="white"
        />
      </svg>
    </button>
  );
}

function renderBottomBarControl(control, { language, t }) {
  const label = getBottomBarLabel(control.type, { language, t });

  if (control.kind === "takeMoney") {
    return (
      <TakeMoneyButton
        key={control.type}
        disabled={control.disabled}
        label={label}
        onClick={control.onClick}
      />
    );
  }

  return (
    <BasicControlButton
      key={control.type}
      active={control.active}
      disabled={control.disabled}
      extraClass={control.extraClass}
      label={label}
      onClick={control.onClick}
      suppressPressFeedback={control.suppressPressFeedback}
      type={control.type}
    />
  );
}

function FooterFreeSpins({ count, label, sizingLabel, sizingValue }) {
  return (
    <div className="tablet-double-offer footer-free-spins">
      <div className="tablet-double-offer__sizer" aria-hidden="true">
        <BottomBarStepper
          disabled
          label={sizingLabel}
          onDecrease={() => {}}
          onIncrease={() => {}}
          value={sizingValue}
          variant="bet"
        />
      </div>
      <div
        className="tablet-double-offer__button footer-free-spins__content"
        role="status"
        aria-live="polite"
      >
        {label}: {count}
      </div>
    </div>
  );
}
function TabletDoubleButton({ disabled, label, onClick, sizingLabel, sizingValue }) {
  return (
    <div className="tablet-double-offer">
      <div className="tablet-double-offer__sizer" aria-hidden="true">
        <BottomBarStepper
          disabled
          label={sizingLabel}
          onDecrease={() => {}}
          onIncrease={() => {}}
          value={sizingValue}
          variant="bet"
        />
      </div>
      <button
        className="tablet-double-offer__button"
        disabled={disabled}
        onClick={onClick}
        type="button"
      >
        {label}
      </button>
    </div>
  );
}

function BottomBarStepper({
  disabled,
  label,
  onDecrease,
  onIncrease,
  value,
  variant,
}) {
  return (
    <div
      className={`bottom-bar-stepper --${variant}${disabled ? " --disabled" : ""}`}
    >
      <div className="bottom-bar-stepper__title">
        {label.split(" ").map((word, index, words) => (
          <span key={`${word}-${index}`}>
            {word}
            {index < words.length - 1 && (
              <>
                <span className="bottom-bar-stepper__title-space"> </span>
                <br className="bottom-bar-stepper__title-break" />
              </>
            )}
          </span>
        ))}
      </div>
      <div
        className="bottom-bar-stepper__control"
        role="group"
        aria-label={label}
      >
        <button
          type="button"
          className="bottom-bar-stepper__button --minus"
          disabled={disabled}
          onClick={onDecrease}
          aria-label={`${label} minus`}
        >
          -
        </button>
        <output className="bottom-bar-stepper__value" aria-live="polite">
          {value}
        </output>
        <button
          type="button"
          className="bottom-bar-stepper__button --plus"
          disabled={disabled}
          onClick={onIncrease}
          aria-label={`${label} plus`}
        >
          +
        </button>
      </div>
    </div>
  );
}

function BottomBarMetric({ title, value, accent = false }) {
  return (
    <div
      className={`bottom-bar-metric${accent ? " --accent" : ""}`}
      aria-label={`${title} ${value}`}
    >
      <div className="bottom-bar-metric__title">{title}</div>
      <div className="bottom-bar-metric__value">{value}</div>
    </div>
  );
}

function WinningMetric({ title, detail, value, totalTitle, totalValue, showTotal, lineWins, lineWord, currency, open, onToggle }) {
  const lineDetailRef = useRef(null);
  useLayoutEffect(() => {
    const label = lineDetailRef.current;
    if (!label) return undefined;

    const fit = () => {
      label.style.removeProperty("font-size");
      const boxWidth = label.getBoundingClientRect().width;
      if (!boxWidth) return;
      const range = document.createRange();
      range.selectNodeContents(label);
      const textWidth = range.getBoundingClientRect().width;
      if (textWidth <= boxWidth) return;

      const defaultSize = parseFloat(getComputedStyle(label).fontSize);
      const fittedSize = Math.floor(defaultSize * (boxWidth - 2) / textWidth * 10) / 10;
      label.style.fontSize = Math.max(1, fittedSize) + "px";
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(label.parentElement);
    document.fonts?.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", fit);
    };
  }, [detail]);

  const canOpen = lineWins.length > 1;
  return (
    <div className="winning-metric-wrap">
      <button type="button" className="bottom-bar-metric --accent winning-metric"
        aria-expanded={canOpen ? open : undefined} onClick={canOpen ? onToggle : undefined}>
        <span className="bottom-bar-metric__title winning-metric__title">{title}</span>
        <span className="bottom-bar-metric__value"><span>{value}</span>{detail && <span ref={lineDetailRef} className="winning-metric__desktop-detail">{detail}</span>}</span>
        {detail && <span className="winning-metric__detail">{detail}</span>}
        {showTotal && <span className="winning-metric__total">{totalTitle}: {totalValue}</span>}
      </button>
      {canOpen && open && (
        <div className="winning-lines-popover" role="list">
          {lineWins.map((line) => (
            <div className="winning-lines-popover__row" role="listitem" key={line.lineId}>
              <span>{lineWord} {line.lineId}</span>
              <strong>{formatMoney(line.totalWin)} {currency}</strong>
            </div>
          ))}
          <div className="winning-lines-popover__row winning-lines-popover__total">
            <span>{totalTitle}</span><strong>{totalValue}</strong>
          </div>
        </div>
      )}
    </div>
  );
}

function getConfirmedLineWinAmount(line, stake) {
  const coefficient = Number(line?.coefficient ?? line?.backendValue);
  const lineStake = Number(stake);
  return Number.isFinite(coefficient) && coefficient > 0 && Number.isFinite(lineStake) && lineStake >= 0
    ? Number((coefficient * lineStake).toFixed(2))
    : 0;
}

function formatCombinationValue(selectedCombination) {
  return String(
    selectedCombination?.title ?? selectedCombination?.groups?.length ?? 0,
  );
}

function formatMoney(value, compact = false) {
  const amount = Number(value ?? 0);
  return compact ? String(amount) : amount.toFixed(2);
}

function useShortLandscape() {
  const query = "(orientation: landscape) and (max-height: 620px)";
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  );

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return matches;
}
