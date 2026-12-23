import { useEffect, useLayoutEffect, useRef } from "react";
import "./JackpotWin.css";

const art = "/assets/img/jackpot-win/";

const copy = {
  en: { congratulations: "Congratulations!", prize: "Your jackpot prize", continue: "Continue" },
  ru: { congratulations: "Поздравляем!", prize: "Ваш выигрыш", continue: "Продолжить" },
  tg: { congratulations: "Табрик мекунем!", prize: "Бурди шумо", continue: "Идома додан" },
};

function formatPrize(amount) {
  const numeric = Number(amount);
  const decimal = String(amount).trim();
  const plain = /^\d+(?:\.\d+)?$/.test(decimal)
    ? decimal
    : Number.isFinite(numeric) && numeric >= 0 ? numeric.toFixed(3) : "0";
  const [whole, fraction = ""] = plain.split(".");
  const thousandths = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, "0").slice(0, 3));
  const rounded = thousandths + (Number(fraction[3] ?? 0) >= 5 ? 1n : 0n);
  const formattedWhole = String(rounded / 1000n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return formattedWhole + "." + String(rounded % 1000n).padStart(3, "0");
}

export default function JackpotWin({ amount, currency, language, onContinue }) {
  const dialogRef = useRef(null);
  const prize = [formatPrize(amount), currency].filter(Boolean).join("\u00a0");
  const locale = String(language ?? "").toLowerCase().split(/[-_]/)[0];
  const labels = copy[locale === "tj" ? "tg" : locale] ?? copy.en;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const box = dialog.querySelector(".jackpot-win__amount");
    const text = box.querySelector(".jackpot-win__amount-text");
    const baseline = text.querySelector(".jackpot-win__baseline");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    const align = () => {
      text.style.removeProperty("transform");
      const style = getComputedStyle(text);
      context.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
      const metrics = context.measureText(prize);
      const boxBounds = box.getBoundingClientRect();
      const baselineY = baseline.getBoundingClientRect().top;
      const inkCenter = baselineY +
        (metrics.actualBoundingBoxDescent - metrics.actualBoundingBoxAscent) / 2;
      const shift = boxBounds.top + boxBounds.height / 2 - inkCenter;
      text.style.transform = "translateY(" + shift + "px)";
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(box);
    return () => observer.disconnect();
  }, [prize]);

  return (
    <dialog
      ref={dialogRef}
      className="jackpot-win"
      aria-labelledby="jackpot-win-title"
      aria-describedby="jackpot-win-prize jackpot-win-amount"
      onCancel={(event) => event.preventDefault()}
    >
      <img className="jackpot-win__glow" src={art + "glow.png"} alt="" />
      <img className="jackpot-win__panel" src={art + "panel.png"} alt="" />
      <img className="jackpot-win__crown" src={art + "crown.png"} alt="" />
      <h2 id="jackpot-win-title">
        <img src={art + "title.png"} alt="JACKPOT WIN!" />
      </h2>
      <p className="jackpot-win__congratulations">{labels.congratulations}</p>
      <p className="jackpot-win__prize" id="jackpot-win-prize">{labels.prize}</p>
      <p className="jackpot-win__amount" id="jackpot-win-amount" style={{ "--prize-length": prize.length }}>
        <span className="jackpot-win__amount-text">{prize}<i className="jackpot-win__baseline" aria-hidden="true" /></span>
      </p>
      <img className="jackpot-win__coins jackpot-win__coins--left" src={art + "coins-left.png"} alt="" />
      <img className="jackpot-win__coins jackpot-win__coins--right" src={art + "coins-right.png"} alt="" />
      <button type="button" onClick={onContinue}>{labels.continue}</button>
    </dialog>
  );
}
