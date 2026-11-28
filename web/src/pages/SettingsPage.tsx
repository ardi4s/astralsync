import {
  Bookmark,
  Clipboard,
  Download,
  LogOut,
  Monitor,
  Moon,
  Share2,
  Smartphone,
  Sun,
  Upload,
} from "lucide-react";
import { useCallback, type ReactNode } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { PageHeader } from "../components/app/PageHeader";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { CopyButton } from "../components/ui/CopyButton";
import { CopyRow } from "../components/ui/CopyRow";
import { InsetList, InsetListRow } from "../components/ui/InsetList";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { Steps } from "../components/ui/Steps";
import {
  SettingsAlert,
  SettingsSection,
  bookmarklet,
  codeBlock,
  help,
  mono,
} from "../components/settings/SettingsSection";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { useAuth, useTheme, type Theme } from "../lib/auth";
import { HistoryRetention } from "../components/settings/HistoryRetention";
import { ExportPanel, ImportPanel } from "../components/settings/ImportExport";
import { InstallControl } from "../components/app/InstallControl";
import { segmentRow, settings, toolbar } from "./SettingsPage.styles";

const THEMES: Array<{ id: Theme; label: string; icon: typeof Sun }> = [
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
  { id: "system", label: "System", icon: Monitor },
];

const SECTIONS = {
  share: { title: "Share from Android", icon: Share2 },
  bookmarklet: { title: "Bookmarklet", icon: Bookmark },
  shortcut: { title: "iOS Shortcut", icon: Smartphone },
  import: { title: "Import bookmarks", icon: Upload },
  export: { title: "Export bookmarks", icon: Download },
} as const;

type SectionId = keyof typeof SECTIONS;

/** The phone's two groups of sub pages. */
const SAVE_SECTIONS: SectionId[] = ["share", "bookmarklet", "shortcut"];
const DATA_SECTIONS: SectionId[] = ["import", "export"];

function isSection(value: string | undefined): value is SectionId {
  return value !== undefined && Object.prototype.hasOwnProperty.call(SECTIONS, value);
}

export function SettingsPage() {
  const isMobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const { section } = useParams<{ section?: string }>();
  const { theme, setTheme } = useTheme();
  const { logout } = useAuth();
  const navigate = useNavigate();

  const origin = window.location.origin;
  const bookmarkletCode = `javascript:(()=>{const u=encodeURIComponent(location.href);const t=encodeURIComponent(document.title);window.open('${origin}/share-target?url='+u+'&title='+t,'_blank','noopener,noreferrer')})()`;
  const iosTemplate = `${origin}/share-target?url=[URL-encoded page link]&title=[Page title]`;

  // React 19 neutralizes javascript: URLs in href props. Setting the attribute
  // directly after mount keeps the draggable bookmarklet functional.
  // A callback ref also covers the mobile subpage, where the link mounts later.
  const bookmarkletRef = useCallback(
    (node: HTMLAnchorElement | null) => {
      node?.setAttribute("href", bookmarkletCode);
    },
    [bookmarkletCode],
  );


  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  const androidSection = (
    <SettingsSection
      id="android"
      title="Share from Android"
      description="The PWA is a Web Share Target. After installing it to the home screen, any Android share sheet can send a link straight to Stash."
      hideTitle={isMobile}
    >
      <SettingsAlert>
        <Share2 size={16} aria-hidden="true" />
        <div>
          <strong>Manifest action:</strong> <span className={mono()}>/share-target</span> · method{" "}
          <span className={mono()}>GET</span>
        </div>
      </SettingsAlert>

      <InstallControl />

      <Steps framed>
        <li>
          Open this site in Chrome for Android and choose <strong>Add to Home screen</strong>.
        </li>
        <li>
          Open the installed app once and <strong>sign in</strong> so the session cookie is
          available.
        </li>
        <li>
          In any app, share a link and pick <strong>AstralSync</strong>. The page extracts the
          URL, saves it to Stash, and returns to the dashboard.
        </li>
      </Steps>
    </SettingsSection>
  );

  const bookmarkletSection = (
    <SettingsSection
      id="bookmarklet"
      title="One-click bookmarklet"
      description="Works in Safari on macOS and any desktop browser without the extension. It opens the same validated share route with the current page URL and title."
      hideTitle={isMobile}
    >
      <CopyRow>
        <a
          ref={bookmarkletRef}
          className={bookmarklet()}
          href="#bookmarklet"
          draggable="true"
          title="Drag this link to your bookmarks bar"
        >
          <Bookmark size={15} aria-hidden="true" />
          Save to AstralSync
        </a>
        <CopyButton
          value={bookmarkletCode}
          label="Copy code"
          icon={<Clipboard size={16} aria-hidden="true" />}
        />
      </CopyRow>

      <Steps framed>
        <li>
          Make the bookmarks bar visible, then <strong>drag the link above</strong> onto it.
        </li>
        <li>
          On any page, click the bookmarklet. A short-lived tab opens the AstralSync share view.
        </li>
        <li>
          If you are signed out, the page asks you to sign in and keeps the shared URL in the
          address.
        </li>
      </Steps>
    </SettingsSection>
  );

  const iosSection = (
    <SettingsSection
      id="ios"
      title="iOS Shortcut fallback"
      description="Safari and iOS do not implement the Web Share Target API. A Shortcut can hand a page to the same share route using the existing PWA session."
      hideTitle={isMobile}
    >
      <Steps framed>
        <li>
          Install AstralSync to the Home Screen from Safari, open it, and{" "}
          <strong>sign in once</strong>.
        </li>
        <li>
          Open <strong>Shortcuts</strong> → <strong>+</strong>. In the shortcut details, enable{" "}
          <strong>Show in Share Sheet</strong> and accept <strong>URLs</strong> and{" "}
          <strong>Safari web pages</strong>.
        </li>
        <li>
          Add <strong>URL Encode</strong> and set its input to <strong>Shortcut Input</strong>.
        </li>
        <li>
          Add <strong>Text</strong> with the template below, inserting the{" "}
          <strong>URL Encoded Text</strong> variable where the placeholder is.
        </li>
        <li>
          Add <strong>Open URLs</strong> and pass the Text action. Name the shortcut{" "}
          <strong>Save to AstralSync</strong>.
        </li>
      </Steps>

      <div className={codeBlock()} role="group" aria-label="iOS Shortcut URL template">
        {iosTemplate}
      </div>

      <CopyRow>
        <CopyButton
          value={iosTemplate}
          label="Copy template"
          icon={<Smartphone size={16} aria-hidden="true" />}
        />
      </CopyRow>

      <p className={help()}>
        The shortcut opens the share route in the browser. If the session has expired, sign in
        and run the shortcut again; the URL stays in the query string.
      </p>
    </SettingsSection>
  );

  const importSection = (
    <SettingsSection
      id="import"
      title="Import bookmarks"
      description="Bring in bookmarks from another browser or app: browser bookmark files (HTML), Floccus (XBEL), Firefox and Chrome files, Linkwarden, Karakeep, Pinboard, Omnivore, Pocket, Raindrop, a CSV or a list of addresses. The file is read by your server and nothing is sent anywhere else."
      hideTitle={isMobile}
    >
      <ImportPanel />
    </SettingsSection>
  );

  const exportSection = (
    <SettingsSection
      id="export"
      title="Export bookmarks"
      description="Download your folders, bookmarks, tags and notes. Bookmarks HTML opens in any browser; AstralSync JSON restores a vault exactly."
      hideTitle={isMobile}
    >
      <ExportPanel />
    </SettingsSection>
  );

  const sectionContent: Record<SectionId, ReactNode> = {
    share: androidSection,
    bookmarklet: bookmarkletSection,
    shortcut: iosSection,
    import: importSection,
    export: exportSection,
  };

  if (isMobile) {
    if (section !== undefined && !isSection(section)) {
      return <Navigate to="/settings" replace />;
    }

    if (isSection(section)) {
      return (
        <>
          <PageHeader title={SECTIONS[section].title} backTo="/settings" backLabel="Settings" />
          <div className={settings()}>{sectionContent[section]}</div>
        </>
      );
    }

    return (
      <>
        <PageHeader title="Settings" />
        <div className={settings()}>
          <InsetList
            header="Appearance"
            footer="System follows the operating system and is the default."
          >
            <InsetListRow className={segmentRow()}>
              <SegmentedControl
                className="pwa:w-full"
                label="Theme"
                value={theme}
                onChange={(value) => setTheme(value as Theme)}
                options={THEMES.map((option) => ({ value: option.id, label: option.label }))}
              />
            </InsetListRow>
          </InsetList>

          <InsetList
            header="History"
            footer="Visits older than this are deleted automatically. Shortening it deletes them now, after asking. Bookmarks are never deleted."
          >
            <InsetListRow className={segmentRow()}>
              <HistoryRetention className="pwa:w-full" />
            </InsetListRow>
          </InsetList>

          <InsetList header="Save links from other apps">
            {SAVE_SECTIONS.map((id) => {
              const Icon = SECTIONS[id].icon;
              return (
                <InsetListRow
                  key={id}
                  to={`/settings/${id}`}
                  leading={<Icon size={18} aria-hidden="true" />}
                  title={SECTIONS[id].title}
                />
              );
            })}
          </InsetList>

          <InsetList header="Your bookmarks">
            {DATA_SECTIONS.map((id) => {
              const Icon = SECTIONS[id].icon;
              return (
                <InsetListRow
                  key={id}
                  to={`/settings/${id}`}
                  leading={<Icon size={18} aria-hidden="true" />}
                  title={SECTIONS[id].title}
                />
              );
            })}
          </InsetList>

          <InsetList
            aria-label="Session"
            footer="Signing out ends this session. Device keys are managed on the Devices page."
          >
            <InsetListRow
              destructive
              title="Sign out"
              leading={<LogOut size={18} aria-hidden="true" />}
              onClick={handleLogout}
            />
          </InsetList>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Settings"
        description="Appearance, share fallbacks, and the session that protects this vault."
        actions={<Badge variant="success">Single operator</Badge>}
      />

      <div className={settings()}>
        <SettingsSection
          id="appearance"
          title="Appearance"
          description="Geist tokens drive both themes. System follows the operating system and is the default."
        >
          <div className={toolbar()} role="group" aria-label="Theme">
            {THEMES.map((option) => {
              const Icon = option.icon;
              return (
                <Button
                  key={option.id}
                  variant={theme === option.id ? "primary" : "secondary"}
                  onClick={() => setTheme(option.id)}
                  aria-pressed={theme === option.id}
                >
                  <Icon size={16} aria-hidden="true" />
                  {option.label}
                </Button>
              );
            })}
          </div>
        </SettingsSection>

        <SettingsSection
          id="history"
          title="History"
          description="How long visits from paired browsers are kept. Older ones are deleted automatically; shortening it deletes them now, after asking. Bookmarks are never deleted."
        >
          <HistoryRetention />
        </SettingsSection>

        {androidSection}

        {bookmarkletSection}

        {iosSection}

        {importSection}

        {exportSection}

        <SettingsSection
          id="session"
          title="Session"
          description="Signing out revokes the server-side session. Device keys for the extension are managed on the Devices page."
        >
          <div className={toolbar()}>
            <Button variant="secondary" onClick={handleLogout}>
              <LogOut size={16} aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </SettingsSection>
      </div>
    </>
  );
}
