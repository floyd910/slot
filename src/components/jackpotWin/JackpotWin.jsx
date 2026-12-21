import { useEffect, useRef } from "react";
import { formatJackpotAmount } from "../jackpots/Jackpots.jsx";
import "./JackpotWin.css";

const copy = {
  en: { title: "Gold Jackpot", congratulations: "Congratulations!", youWon: "You won", continue: "Continue" },
  ru: { title: "Золотой джекпот", congratulations: "Поздравляем!", youWon: "Ваш выигрыш", continue: "Продолжить" },
  tg: { title: "Ҷекпоти тиллоӣ", congratulations: "Табрик мекунем!", youWon: "Бурди шумо", continue: "Идома додан" },
};

export default function JackpotWin({ amount, currency, language, onContinue }) {
  const dialogRef = useRef(null);
  const labels = copy[language] ?? copy.en;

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
      aria-describedby="jackpot-win-amount"
      onCancel={(event) => event.preventDefault()}
    >
      <span className="jackpot-win__coin" aria-hidden="true" />
      <h2 id="jackpot-win-title">{labels.title}</h2>
      <p className="jackpot-win__congratulations">{labels.congratulations}</p>
      <p className="jackpot-win__you-won">{labels.youWon}</p>
      <p className="jackpot-win__amount" id="jackpot-win-amount">
        {formatJackpotAmount(amount)}{currency && <> {currency}</>}
      </p>
      <button type="button" onClick={onContinue}>{labels.continue}</button>
    </dialog>
  );
}
