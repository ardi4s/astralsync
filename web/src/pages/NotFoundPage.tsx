import { Link } from "react-router-dom";
import { StandaloneCard, StandaloneScreen } from "../components/app/StandaloneScreen";
import { button } from "../components/ui/Button";
import { actions } from "./NotFoundPage.styles";

export function NotFoundPage() {
  return (
    <StandaloneScreen>
      <StandaloneCard
        kickerText="404"
        heading="This route is not stitched in"
        text="The page may have moved, or the link may belong to a different vault."
      >
        <div className={actions()} data-stretch-buttons="">
          <Link className={button({ variant: "primary" })} to="/">
            Back to overview
          </Link>
          <Link className={button({ variant: "secondary" })} to="/bookmarks">
            Open bookmarks
          </Link>
        </div>
      </StandaloneCard>
    </StandaloneScreen>
  );
}
