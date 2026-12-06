import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  X,
} from 'lucide-react';
import { ROLE_BY_ID } from '../scene/officeLayout';
import type { LiveToastEvent } from '../types/office';

interface LiveToastProps {
  toast: LiveToastEvent | null;
  onDismiss: () => void;
}

export function LiveToast({ toast, onDismiss }: LiveToastProps) {
  if (!toast) {
    return null;
  }

  const roleMeta = toast.role ? ROLE_BY_ID[toast.role] : null;

  const icon =
    toast.level === 'error' ? (
      <AlertOctagon size={15} />
    ) : toast.level === 'warning' ? (
      <AlertTriangle size={15} />
    ) : toast.level === 'success' ? (
      <CheckCircle2 size={15} />
    ) : (
      <Sparkles size={15} />
    );

  return (
    <div
      className={`live-toast live-toast-${toast.level}`}
      data-testid="live-toast"
      role="status"
      aria-live="polite"
    >
      <span className="live-toast-icon">{icon}</span>
      {roleMeta && (
        <span
          className="live-toast-role"
          style={{ backgroundColor: roleMeta.accentHex }}
        >
          {roleMeta.shortLabel}
        </span>
      )}
      <span className="live-toast-message">{toast.message}</span>
      <button
        type="button"
        className="live-toast-close"
        onClick={onDismiss}
        aria-label="Đóng thông báo"
      >
        <X size={13} />
      </button>
    </div>
  );
}
