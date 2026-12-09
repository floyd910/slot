import { useLanguage } from "../../i18n.jsx";
import "./PaytableClose.css";

export default function PaytableClose({ onClose }) {
  const { t } = useLanguage();

  return (
    <div className="paytable-toolbar">
      <button className="paytable-close" type="button" aria-label={t("close")} onClick={onClose}>
        <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
          <path d="M2 2L30 30M30 2L2 30" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
