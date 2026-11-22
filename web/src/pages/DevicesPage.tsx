import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Copy,
  Laptop,
  MonitorSmartphone,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { PageHeader } from "../components/app/PageHeader";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { SwipeRow } from "../components/dashboard/SwipeRow";
import { ActionMenu } from "../components/ui/ActionMenu";
import { InsetList, InsetListRow } from "../components/ui/InsetList";
import { Modal } from "../components/ui/Modal";
import { NavBarButton } from "../components/ui/NavBarButton";
import { ErrorState, LoadingRows } from "../components/ui/StateViews";
import { createPairingCode, getDevices, revokeDevice } from "../lib/api";
import { errorMessage, formatDateTime, formatRelativeTime } from "../lib/format";
import { useToast } from "../lib/toast";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import type { Device } from "../lib/types";

function deviceSubtitle(device: Device) {
  const meta = [device.browser, device.platform].filter(Boolean).join(" · ");
  const seen = device.online ? "Online now" : `Last seen ${formatRelativeTime(device.lastSeenAt)}`;
  return meta ? `${meta} · ${seen}` : seen;
}

export function DevicesPage() {
  const isMobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [pairingOpen, setPairingOpen] = useState(false);
  const [revoking, setRevoking] = useState<Device | null>(null);
  const [copied, setCopied] = useState(false);

  const devices = useQuery({ queryKey: ["devices"], queryFn: getDevices });

  const pairing = useMutation({
    mutationFn: createPairingCode,
    onSuccess: () => setCopied(false),
    onError: (error) => notify(errorMessage(error), "danger"),
  });

  const revoke = useMutation({
    mutationFn: revokeDevice,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["devices"] });
      await queryClient.invalidateQueries({ queryKey: ["overview"] });
      notify("Device revoked. Its key no longer works.", "success");
      setRevoking(null);
    },
    onError: (error) => notify(errorMessage(error), "danger"),
  });

  async function copyCode() {
    if (!pairing.data?.code) return;
    try {
      await navigator.clipboard.writeText(pairing.data.code);
      setCopied(true);
      notify("Pairing code copied.", "success");
    } catch {
      notify("Clipboard access was blocked.", "danger");
    }
  }

  function closePairing() {
    setPairingOpen(false);
    pairing.reset();
  }

  function startPairing() {
    setPairingOpen(true);
    pairing.mutate();
  }

  return (
    <>
      <PageHeader
        title="Devices"
        navTrailing={
          <NavBarButton
            aria-label="Pair a browser"
            icon={<Plus size={22} aria-hidden="true" />}
            onClick={startPairing}
            disabled={pairing.isPending}
          />
        }
        description="Every paired browser gets a scoped key. Revoke one without touching the rest."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setPairingOpen(true);
              pairing.mutate();
            }}
            disabled={pairing.isPending}
          >
            <Plus size={16} aria-hidden="true" />
            Pair a browser
          </Button>
        }
      />

      <div className="as-stack">
        <section className="as-detail-panel as-devices__vault">
          <div className="as-inline" style={{ justifyContent: "space-between", gap: 16 }}>
            <div className="as-inline">
              <ShieldCheck size={18} aria-hidden="true" />
              <div>
                <p className="as-label">Single-owner vault</p>
                <p className="as-help">
                  Web sessions use an HttpOnly cookie. Extensions use device keys.
                </p>
              </div>
            </div>
            <Badge variant="success">Healthy</Badge>
          </div>
        </section>

        {devices.isError ? (
          <ErrorState
            message={errorMessage(devices.error)}
            onRetry={() => devices.refetch()}
          />
        ) : null}

        {devices.isLoading ? <LoadingRows rows={5} /> : null}

        {!devices.isLoading && devices.data?.devices.length === 0 ? (
          <div className="as-empty-panel">
            <div className="as-empty">
              <span className="as-device-row__icon" aria-hidden="true">
                <MonitorSmartphone size={18} />
              </span>
              <h2 className="as-empty__title">No browsers paired</h2>
              <p className="as-empty__description">
                Pair the extension to sync bookmarks both ways and stream read-only history and tabs.
              </p>
              <Button
                variant="primary"
                onClick={() => {
                  setPairingOpen(true);
                  pairing.mutate();
                }}
              >
                <Plus size={16} aria-hidden="true" />
                Pair a browser
              </Button>
            </div>
          </div>
        ) : null}

        {isMobile && devices.data?.devices.length ? (
          <InsetList
            className="as-devices__list"
            header="Paired browsers"
            footer="Swipe left on a browser or use its menu to revoke it."
          >
            {devices.data.devices.map((device) => (
              <InsetListRow key={device.id} className="as-devices__row">
                <SwipeRow
                  enabled
                  rightEnabled={false}
                  leftLabel="Revoke"
                  onSwipeRight={() => undefined}
                  onSwipeLeft={() => setRevoking(device)}
                >
                  <div className="as-devices__item">
                    <div className="as-inset__main">
                      <span className="as-inset__leading">
                        <Laptop size={18} aria-hidden="true" />
                      </span>
                      <span className="as-inset__text">
                        <span className="as-inset__title">{device.name}</span>
                        <span className="as-inset__subtitle">{deviceSubtitle(device)}</span>
                      </span>
                      <span
                        className="as-devices__status"
                        data-online={device.online ? "true" : undefined}
                      >
                        {device.online ? "Online" : "Offline"}
                      </span>
                    </div>
                    <div className="as-inset__accessory">
                      <ActionMenu
                        label={`Actions for ${device.name}`}
                        title={device.name}
                        items={[
                          {
                            id: "revoke",
                            label: "Revoke",
                            icon: <Trash2 size={16} aria-hidden="true" />,
                            danger: true,
                            onSelect: () => setRevoking(device),
                          },
                        ]}
                      />
                    </div>
                  </div>
                </SwipeRow>
              </InsetListRow>
            ))}
          </InsetList>
        ) : null}

        {!isMobile && devices.data?.devices.length ? (
          <section className="as-section" aria-label="Paired browsers">
            <div className="as-section__header">
              <div>
                <h2 className="as-section__title">Paired browsers</h2>
                <p className="as-section__description">
                  {devices.data.devices.length} total · revoke any device independently
                </p>
              </div>
            </div>

            <div className="as-device-list">
              {devices.data.devices.map((device) => (
                <div className="as-device-row" key={device.id}>
                  <div className="as-device-row__main">
                    <span className="as-device-row__icon" aria-hidden="true">
                      <Laptop size={18} />
                    </span>
                    <div className="as-device-row__text">
                      <p className="as-device-row__name">{device.name}</p>
                      <p className="as-device-row__meta">
                        {[device.browser, device.platform].filter(Boolean).join(" · ")} ·{" "}
                        {device.online
                          ? "Online now"
                          : `Last seen ${formatRelativeTime(device.lastSeenAt)}`}
                      </p>
                    </div>
                  </div>
                  <div className="as-device-row__actions">
                    <Badge variant={device.online ? "success" : "neutral"}>
                      {device.online ? "Online" : "Offline"}
                    </Badge>
                    <Button
                      variant="tertiary"
                      size="sm"
                      onClick={() => setRevoking(device)}
                      aria-label={`Revoke ${device.name}`}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      Revoke
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>

      <Modal
        open={pairingOpen}
        onClose={closePairing}
        title="Pair a browser"
        description="Open the AstralSync extension, choose Pair device, then enter this code."
        footer={
          <Button variant="secondary" onClick={closePairing}>
            Done
          </Button>
        }
      >
        {pairing.isPending ? (
          <p className="as-muted" aria-busy="true">
            Creating a one-time code…
          </p>
        ) : pairing.data ? (
          <div className="as-stack">
            <div className="as-pairing-code">
              <span className="as-kicker">One-time code</span>
              <span className="as-pairing-code__value">{pairing.data.code}</span>
              <span className="as-help">
                Expires {formatDateTime(pairing.data.expiresAt)}. Single use.
              </span>
            </div>
            <div className="as-copy-row">
              <Button variant="secondary" onClick={copyCode}>
                {copied ? (
                  <Check size={16} aria-hidden="true" />
                ) : (
                  <Copy size={16} aria-hidden="true" />
                )}
                {copied ? "Copied" : "Copy code"}
              </Button>
            </div>
            <ol className="as-steps">
              <li>Open the AstralSync extension and choose Pair device.</li>
              <li>Paste the code and confirm the browser name.</li>
              <li>Bookmarks sync both ways; history and tabs stay read-only.</li>
            </ol>
          </div>
        ) : (
          <p className="as-error" role="alert">
            {pairing.isError ? errorMessage(pairing.error) : "Enter the code in the extension."}
          </p>
        )}
      </Modal>

      <Modal
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        title="Revoke this browser?"
        description={
          revoking
            ? `${revoking.name} will stop syncing immediately. Its local bookmarks are left untouched.`
            : ""
        }
        footer={
          <>
            <Button variant="tertiary" onClick={() => setRevoking(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => revoking && revoke.mutate(revoking.id)}
              disabled={revoke.isPending}
            >
              {revoke.isPending ? "Revoking…" : "Revoke device"}
            </Button>
          </>
        }
      >
        <p className="as-help">
          This cannot be undone. Pair the browser again to resume syncing.
        </p>
      </Modal>
    </>
  );
}
