import {
  Bookmark,
  Check,
  Clipboard,
  LogOut,
  Monitor,
  Moon,
  Share2,
  Smartphone,
  Sun,
} from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { PageHeader } from "../components/app/PageHeader";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { InsetList, InsetListRow } from "../components/ui/InsetList";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { useAuth, useTheme, type Theme } from "../lib/auth";
import { useToast } from "../lib/toast";
import { InstallControl } from "../components/app/InstallControl";

const THEMES: Array<{ id: Theme; label: string; icon: typeof Sun }> = [
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
  { id: "system", label: "System", icon: Monitor },
];

const SECTIONS = {
  share: { title: "Share from Android", icon: Share2 },
  bookmarklet: { title: "Bookmarklet", icon: Bookmark },
  shortcut: { title: "iOS Shortcut", icon: Smartphone },
} as const;

type SectionId = keyof typeof SECTIONS;

function isSection(value: string | undefined): value is SectionId {
  return value !== undefined && Object.prototype.hasOwnProperty.call(SECTIONS, value);
}

export function SettingsPage() {
  const isMobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const { section } = useParams<{ section?: string }>();
  const { theme, setTheme } = useTheme();
  const { logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [copied, setCopied] = useState<"bookmarklet" | "ios" | null>(null);

  const origin = window.location.origin;
  const bookmarklet = `javascript:(()=>{const u=encodeURIComponent(location.href);const t=encodeURIComponent(document.title);window.open('${origin}/share-target?url='+u+'&title='+t,'_blank','noopener,noreferrer')})()`;
  const iosTemplate = `${origin}/share-target?url=[URL-encoded page link]&title=[Page title]`;

  // React 19 neutralizes javascript: URLs in href props. Setting the attribute
  // directly after mount keeps the draggable bookmarklet functional.
  // A callback ref also covers the mobile subpage, where the link mounts later.
  const bookmarkletRef = useCallback(
    (node: HTMLAnchorElement | null) => {
      node?.setAttribute("href", bookmarklet);
    },
    [bookmarklet],
  );

  async function copy(value: string, kind: "bookmarklet" | "ios") {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      notify("Copied to clipboard.", "success");
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      notify("Clipboard access was blocked. Select the text and copy manually.", "danger");
    }
  }

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  const androidSection = (
    <section className="as-settings__section" aria-labelledby="settings-android">
      <div>
        <h2 className="as-settings__title" id="settings-android">
          Share from Android
        </h2>
        <p className="as-settings__description">
          The PWA is a Web Share Target. After installing it to the home screen, any Android
          share sheet can send a link straight to Inbox.
        </p>
      </div>

      <div className="as-alert as-alert--info">
        <Share2 size={16} aria-hidden="true" />
        <div>
          <strong>Manifest action:</strong>{" "}
          <span className="as-mono">/share-target</span> · method{" "}
          <span className="as-mono">GET</span>
        </div>
      </div>

      <InstallControl />

      <ol className="as-steps">
        <li>
          Open this site in Chrome for Android and choose <strong>Add to Home screen</strong>.
        </li>
        <li>
          Open the installed app once and <strong>sign in</strong> so the session cookie is
          available.
        </li>
        <li>
          In any app, share a link and pick <strong>AstralSync</strong>. The page extracts the
          URL, saves it to Inbox, and returns to the dashboard.
        </li>
      </ol>
    </section>
  );

  const bookmarkletSection = (
    <section className="as-settings__section" aria-labelledby="settings-bookmarklet">
      <div>
        <h2 className="as-settings__title" id="settings-bookmarklet">
          One-click bookmarklet
        </h2>
        <p className="as-settings__description">
          Works in Safari on macOS and any desktop browser without the extension. It opens the
          same validated share route with the current page URL and title.
        </p>
      </div>

      <div className="as-copy-row">
        <a
          ref={bookmarkletRef}
          className="as-bookmarklet"
          href="#bookmarklet"
          draggable="true"
          title="Drag this link to your bookmarks bar"
        >
          <Bookmark size={15} aria-hidden="true" />
          Save to AstralSync
        </a>
        <Button variant="secondary" onClick={() => copy(bookmarklet, "bookmarklet")}>
          {copied === "bookmarklet" ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <Clipboard size={16} aria-hidden="true" />
          )}
          {copied === "bookmarklet" ? "Copied" : "Copy code"}
        </Button>
      </div>

      <ol className="as-steps">
        <li>
          Make the bookmarks bar visible, then <strong>drag the stitched link</strong> onto it.
        </li>
        <li>
          On any page, click the bookmarklet. A short-lived tab opens the AstralSync share view.
        </li>
        <li>
          If you are signed out, the page asks you to sign in and keeps the shared URL in the
          address.
        </li>
      </ol>
    </section>
  );

  const iosSection = (
    <section className="as-settings__section" aria-labelledby="settings-ios">
      <div>
        <h2 className="as-settings__title" id="settings-ios">
          iOS Shortcut fallback
        </h2>
        <p className="as-settings__description">
          Safari and iOS do not implement the Web Share Target API. A Shortcut can hand a page
          to the same share route using the existing PWA session.
        </p>
      </div>

      <ol className="as-steps">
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
      </ol>

      <div className="as-code-block" role="group" aria-label="iOS Shortcut URL template">
        {iosTemplate}
      </div>

      <div className="as-copy-row">
        <Button variant="secondary" onClick={() => copy(iosTemplate, "ios")}>
          {copied === "ios" ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <Smartphone size={16} aria-hidden="true" />
          )}
          {copied === "ios" ? "Copied" : "Copy template"}
        </Button>
      </div>

      <p className="as-help">
        The shortcut opens the share route in the browser. If the session has expired, sign in
        and run the shortcut again; the URL stays in the query string.
      </p>
    </section>
  );

  const sectionContent: Record<SectionId, ReactNode> = {
    share: androidSection,
    bookmarklet: bookmarkletSection,
    shortcut: iosSection,
  };

  if (isMobile) {
    if (section !== undefined && !isSection(section)) {
      return <Navigate to="/settings" replace />;
    }

    if (isSection(section)) {
      return (
        <>
          <PageHeader title={SECTIONS[section].title} backTo="/settings" backLabel="Settings" />
          <div className="as-settings as-settings--sub">{sectionContent[section]}</div>
        </>
      );
    }

    return (
      <>
        <PageHeader title="Settings" />
        <div className="as-settings as-settings--root">
          <InsetList
            header="Appearance"
            footer="System follows the operating system and is the default."
          >
            <InsetListRow className="as-settings__segment-row">
              <SegmentedControl
                label="Theme"
                value={theme}
                onChange={(value) => setTheme(value as Theme)}
                options={THEMES.map((option) => ({ value: option.id, label: option.label }))}
              />
            </InsetListRow>
          </InsetList>

          <InsetList header="Save links from other apps">
            {(Object.keys(SECTIONS) as SectionId[]).map((id) => {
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

      <div className="as-settings">
        <section className="as-settings__section" aria-labelledby="settings-appearance">
          <div>
            <h2 className="as-settings__title" id="settings-appearance">
              Appearance
            </h2>
            <p className="as-settings__description">
              Geist tokens drive both themes. System follows the operating system and is the
              default.
            </p>
          </div>

          <div className="as-toolbar" role="group" aria-label="Theme">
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
        </section>

        {androidSection}

        {bookmarkletSection}

        {iosSection}

        <section className="as-settings__section" aria-labelledby="settings-session">
          <div>
            <h2 className="as-settings__title" id="settings-session">
              Session
            </h2>
            <p className="as-settings__description">
              Signing out revokes the server-side session. Device keys for the extension are managed
              on the Devices page.
            </p>
          </div>

          <div className="as-toolbar">
            <Button variant="secondary" onClick={handleLogout}>
              <LogOut size={16} aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </section>
      </div>
    </>
  );
}
