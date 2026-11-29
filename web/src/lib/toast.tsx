import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { Toaster, toast } from "sonner";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "./useMediaQuery";
import { cn } from "./cn";
import { iconButton } from "../components/ui/IconButton";
import { PressButton } from "../components/ui/Pressable";
import {
  toast as toastClass,
  toaster,
  toastDismiss,
  toastMessage,
  toastPill,
  toastIconName,
  toastRegion,
  type ToastTone,
} from "./toast.styles";

type ToastContextValue = {
  notify: (message: string, variant?: ToastTone) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const ICONS = { Info, CheckCircle2, AlertCircle } as const;
const DURATION_MS = 4200;
const MAX_TOASTS = 3;

/** Ids of the toasts on screen, oldest first; the fourth one pushes the oldest out. */
const shown: Array<string | number> = [];

export function ToastBody({
  id,
  message,
  variant,
}: {
  id: string | number;
  message: string;
  variant: ToastTone;
}) {
  const Icon = ICONS[toastIconName[variant]];
  return (
    <div className={toastPill()}>
      <Icon size={18} aria-hidden="true" className="flex-none" />
      <span className={toastMessage()}>{message}</span>
      <PressButton
        className={cn(iconButton({ size: "sm" }), toastDismiss())}
        onClick={() => toast.dismiss(id)}
        aria-label="Dismiss notification"
      >
        <X size={14} aria-hidden="true" />
      </PressButton>
    </div>
  );
}

function show(message: string, variant: ToastTone) {
  const forget = (t: { id: string | number }) => {
    const at = shown.indexOf(t.id);
    if (at >= 0) shown.splice(at, 1);
  };
  const id = toast.custom(
    (toastId) => <ToastBody id={toastId} message={message} variant={variant} />,
    {
      duration: DURATION_MS,
      onDismiss: forget,
      onAutoClose: forget,
    },
  );
  shown.push(id);
  while (shown.length > MAX_TOASTS) toast.dismiss(shown.shift());
}

export function ToastProvider({ children }: { children: ReactNode }) {
  // The Toaster mounts on the first notification, so an idle page carries no live-region markup.
  const [mounted, setMounted] = useState(false);
  const queue = useRef<Array<[string, ToastTone]>>([]);
  const phone = useMediaQuery(MOBILE_SHELL_QUERY);
  const mountedRef = useRef(false);
  mountedRef.current = mounted;

  useEffect(() => {
    // Children's effects run first, so the Toaster is subscribed by now.
    if (!mounted) return;
    for (const [message, variant] of queue.current.splice(0))
      show(message, variant);
  }, [mounted]);

  const notify = useCallback((message: string, variant: ToastTone = "info") => {
    queue.current.push([message, variant]);
    setMounted(true);
    // Already mounted: no state change, so flush straight away.
    if (mountedRef.current)
      for (const [m, v] of queue.current.splice(0)) show(m, v);
  }, []);

  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className={toastRegion()}>
        {mounted ? (
          <Toaster
            position={phone ? "bottom-center" : "bottom-right"}
            expand
            visibleToasts={MAX_TOASTS}
            gap={8}
            className={toaster()}
            offset={
              phone
                ? { bottom: "var(--toast-bottom)" }
                : { right: "var(--space-4)", bottom: "var(--toast-bottom)" }
            }
            mobileOffset={{
              left: "var(--space-3)",
              right: "var(--space-3)",
              bottom: "var(--toast-bottom)",
            }}
            style={{ "--width": "360px" } as React.CSSProperties}
            toastOptions={{
              unstyled: true,
              classNames: { toast: toastClass() },
            }}
          />
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}
