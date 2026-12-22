import { useEffect, useRef } from "react";
import "./JackpotWin.css";

const art = "/assets/img/jackpot-win/";

const copy = {
  en: { congratulations: "Congratulations!", prize: "Your jackpot prize", continue: "Continue" },
  ru: { congratulations: "Поздравляем!", prize: "Ваш выигрыш", continue: "Продолжить" },
  tg: { congratulations: "Табрик мекунем!", prize: "Бурди шумо", continue: "Идома додан" },
};

function formatPrize(amount) {
  const [whole, fraction = ""] = String(amount).trim().split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + fraction.slice(0, 2).padEnd(2, "0");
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
        {prize}
      </p>
      <img className="jackpot-win__coins jackpot-win__coins--left" src={art + "coins-left.png"} alt="" />
      <img className="jackpot-win__coins jackpot-win__coins--right" src={art + "coins-right.png"} alt="" />
      <button type="button" onClick={onContinue}>{labels.continue}</button>
    </dialog>
  );
}
