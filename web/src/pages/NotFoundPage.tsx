import { Link } from "react-router-dom";
import { BrandMark } from "../components/app/BrandMark";

export function NotFoundPage() {
  return (
    <div className="as-standalone">
      <div className="as-login">
        <div className="as-share__brand">
          <BrandMark size={24} />
          <span className="as-brand__name">AstralSync</span>
        </div>
        <div className="as-login__panel" data-large-controls="">
          <p className="as-kicker">404</p>
          <h1 className="as-login__title">This route is not stitched in</h1>
          <p className="as-login__description">
            The page may have moved, or the link may belong to a different vault.
          </p>
          <div className="as-share__actions" data-stretch-buttons="">
            <Link className="as-button as-button--primary" to="/">
              Back to overview
            </Link>
            <Link className="as-button as-button--secondary" to="/bookmarks">
              Open bookmarks
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
