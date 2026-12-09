import { formatBalance } from "../../utils/formatBalance.js";
import "./TopBar.css";

export default function TopBar({ player }) {
  return (
    <header className="top-bar">
      <div className="top-actions">
        <span className="top-balance">{formatBalance(player?.balance)} c.</span>
      </div>
    </header>
  );
}
