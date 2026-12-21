import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

export function ToastList({ toasts }) {
  if (!toasts.length) return null;
  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.type || 'info'}`}>
          {t.type === 'error' ? (
            <AlertCircle size={15} />
          ) : t.type === 'success' ? (
            <CheckCircle2 size={15} color="var(--success)" />
          ) : (
            <Info size={15} color="var(--accent)" />
          )}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
