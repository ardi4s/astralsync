import type { ReactNode } from "react";
import { SEARCH_SCOPES, type SearchScope } from "../../../lib/searchScope";
import { PressButton } from "../../ui/Pressable";
import { chip, chips } from "./SearchScopeChips.styles";

export function SearchScopeChips({
  value,
  onChange,
}: {
  value: SearchScope;
  onChange: (scope: SearchScope) => void;
}): ReactNode {
  return (
    <ul className={chips()} aria-label="Search in">
      {SEARCH_SCOPES.map((scope) => (
        <li key={scope.id}>
          <PressButton
            type="button"
            className={chip()}
            aria-pressed={value === scope.id}
            onClick={() => onChange(scope.id)}
          >
            {scope.label}
          </PressButton>
        </li>
      ))}
    </ul>
  );
}
