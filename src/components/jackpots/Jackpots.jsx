import { useState } from "react";
import { JACKPOT_CROWN_SOURCES } from "../../config/gameAssets.js";
import "./Jackpots.css";

const JACKPOTS = [
  { type: "1", metal: "gold", title: "Золотой Jackpot" },
  { type: "2", metal: "silver", title: "Серебряный Jackpot" },
  { type: "3", metal: "bronze", title: "Бронзовый Jackpot" },
];

export const formatJackpotAmount = (amount) => String(amount).replace(
  /^(\d+)(?:\.(\d+))?$/,
  (_, whole, fraction = "") =>
    whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + fraction.padEnd(2, "0"),
);


const titles = {
  en: ["Gold Jackpot", "Silver Jackpot", "Bronze Jackpot"],
  tg: ["Ҷекпоти тиллоӣ", "Ҷекпоти нуқрагӣ", "Ҷекпоти биринҷӣ"],
};

function amountIncreased(amount, previous) {
  const [whole, fraction = ""] = String(amount).split(".");
  const [oldWhole, oldFraction = ""] = String(previous).split(".");
  const integer = whole.replace(/^0+(?=\d)/, "");
  const oldInteger = oldWhole.replace(/^0+(?=\d)/, "");
  if (integer.length !== oldInteger.length) return integer.length > oldInteger.length;
  if (integer !== oldInteger) return integer > oldInteger;
  const digits = Math.max(fraction.length, oldFraction.length);
  return fraction.padEnd(digits, "0") > oldFraction.padEnd(digits, "0");
}

function JackpotAmount({ amount }) {
  const [change, setChange] = useState({ current: amount, previous: amount });
  if (amount !== change.current) {
    setChange({ current: amount, previous: change.current });
  }

  const value = formatJackpotAmount(amount);
  const previous = formatJackpotAmount(change.previous);
  const offset = previous.indexOf(".") - value.indexOf(".");

  return (
    <strong>
      {amountIncreased(amount, change.previous)
        ? [...value].map((digit, index) => {
            const oldDigit = previous[index + offset];
            if (!/[0-9]/.test(digit) || digit === oldDigit) return digit;
            return (
              <span className="jackpot-digit" key={value + ":" + index}>
                {oldDigit && /^[0-9]$/.test(oldDigit) && (
                  <span className="jackpot-digit__old" aria-hidden="true">{oldDigit}</span>
                )}
                <span className="jackpot-digit__new">{digit}</span>
              </span>
            );
          })
        : value}
    </strong>
  );
}

export default function Jackpots({ amounts, currency, language, inGame = false }) {
  if (!amounts?.size) return null;
  const visibleJackpots = JACKPOTS.filter(({ type }) => amounts.has(type));
  if (visibleJackpots.length === 0) return null;

  return (
    <section className={inGame ? "chooser-jackpots chooser-jackpots--in-game" : "chooser-jackpots"} aria-label="Jackpots">
      {visibleJackpots.map(({ type, metal, title }) => (
        <article className={`chooser-jackpot chooser-jackpot--${metal}`} key={metal}>
          <img
            className="chooser-jackpot__crown"
            src={JACKPOT_CROWN_SOURCES[metal]}
            alt=""
            draggable={false}
          />
          <h2 className="chooser-jackpot__title">{titles[language]?.[Number(type) - 1] ?? title}</h2>
          <p className="chooser-jackpot__value">
            <JackpotAmount amount={amounts.get(type)} /> {currency && <span>{currency}</span>}
          </p>
        </article>
      ))}
    </section>
  );
}
