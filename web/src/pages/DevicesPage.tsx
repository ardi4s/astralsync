import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fieldError } from "../components/ui/FormControl";
import { MonitorSmartphone, Plus, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "../components/app/PageHeader";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { CopyButton } from "../components/ui/CopyButton";
import { DeviceInsetRow } from "../components/devices/DeviceInsetRow";
import { DeviceRow, deviceList } from "../components/devices/DeviceRow";
import { PairingCode } from "../components/devices/PairingCode";
import { CopyRow } from "../components/ui/CopyRow";
import { InsetList } from "../components/ui/InsetList";
import { muted, section, sectionDescription, sectionHeader, sectionTitle, stack } from "../components/ui/Section/Section.styles";
import { Steps } from "../components/ui/Steps";
import { Modal } from "../components/ui/Modal";
import { NavBarButton } from "../components/ui/NavBarButton";
import { EmptyPanel, ErrorState, LoadingRows } from "../components/ui/StateViews";
import { createPairingCode, getDevices, revokeDevice } from "../lib/api";
import { errorMessage } from "../lib/format";
import { useToast } from "../lib/toast";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import type { Device } from "../lib/types";
import { help, vault, vaultHelp, vaultInfo, vaultRow, vaultTitle } from "./DevicesPage.styles";

export function DevicesPage() {
  const isMobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [pairingOpen, setPairingOpen] = useState(false);
  const [revoking, setRevoking] = useState<Device | null>(null);

  const devices = useQuery({ queryKey: ["devices"], queryFn: getDevices });

  const pairing = useMutation({
    mutationFn: createPairingCode,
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

      <div className={stack()}>
        <section className={vault()}>
          <div className={vaultRow()}>
            <div className={vaultInfo()}>
              <ShieldCheck size={18} aria-hidden="true" />
              <div>
                <p className={vaultTitle()}>Single-owner vault</p>
                <p className={vaultHelp()}>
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
          <EmptyPanel
            icon={<MonitorSmartphone size={18} />}
            title="No browsers paired"
            description="Pair the extension to sync bookmarks both ways and stream read-only history and tabs."
          >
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
          </EmptyPanel>
        ) : null}

        {isMobile && devices.data?.devices.length ? (
          <InsetList
            header="Paired browsers"
            footer="Swipe left on a browser or use its menu to revoke it."
          >
            {devices.data.devices.map((device) => (
              <DeviceInsetRow key={device.id} device={device} onRevoke={() => setRevoking(device)} />
            ))}
          </InsetList>
        ) : null}

        {!isMobile && devices.data?.devices.length ? (
          <section className={section()} aria-label="Paired browsers">
            <div className={sectionHeader()}>
              <div>
                <h2 className={sectionTitle()}>Paired browsers</h2>
                <p className={sectionDescription()}>
                  {devices.data.devices.length} total · revoke any device independently
                </p>
              </div>
            </div>

            <div className={deviceList()}>
              {devices.data.devices.map((device) => (
                <DeviceRow key={device.id} device={device} onRevoke={() => setRevoking(device)} />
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
          <p className={muted()} aria-busy="true">
            Creating a one-time code…
          </p>
        ) : pairing.data ? (
          <div className={stack()}>
            <PairingCode code={pairing.data.code} expiresAt={pairing.data.expiresAt} />
            <CopyRow>
              <CopyButton
                value={() => pairing.data?.code}
                label="Copy code"
                message="Pairing code copied."
              />
            </CopyRow>
            <Steps>
              <li>Open the AstralSync extension and choose Pair device.</li>
              <li>Paste the code and confirm the browser name.</li>
              <li>Bookmarks sync both ways; history and tabs stay read-only.</li>
            </Steps>
          </div>
        ) : (
          <p className={fieldError()} role="alert">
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
        <p className={help()}>
          This cannot be undone. Pair the browser again to resume syncing.
        </p>
      </Modal>
    </>
  );
}
