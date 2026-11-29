import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type {
  SnackbarComponentProps,
  SnackbarTheme,
} from "react-snackbar-alert";

const icons: Record<SnackbarTheme, typeof Info> = {
  default: Info,
  info: Info,
  success: CircleCheck,
  warning: CircleAlert,
  error: CircleAlert,
};

export function SnackbarMessage({
  dismissable,
  message,
  onDismiss,
  onPause,
  onResume,
  pauseOnHover,
  progressBar,
  sticky,
  theme,
  timeout,
}: SnackbarComponentProps): ReactNode {
  const [paused, setPaused] = useState(false);
  const Icon = icons[theme];

  const pause = (): void => {
    if (!pauseOnHover || sticky) return;
    setPaused(true);
    onPause();
  };

  const resume = (): void => {
    if (!pauseOnHover || sticky) return;
    setPaused(false);
    onResume();
  };

  return (
    <div
      className={`adminSnackbar adminSnackbar--${theme}`}
      role={theme === "error" ? "alert" : "status"}
      aria-atomic="true"
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
    >
      <div className="adminSnackbarContent">
        <span className="adminSnackbarIcon" aria-hidden="true">
          <Icon size={21} strokeWidth={2.4} />
        </span>
        <p>{message}</p>
        {dismissable && (
          <button
            className="adminSnackbarClose"
            type="button"
            aria-label="Dismiss notification"
            onClick={onDismiss}
          >
            <X size={18} />
          </button>
        )}
      </div>
      {!sticky && progressBar && (
        <span
          className="adminSnackbarProgress"
          aria-hidden="true"
          style={{
            animationDuration: `${timeout}ms`,
            animationPlayState: paused ? "paused" : "running",
          }}
        />
      )}
    </div>
  );
}
