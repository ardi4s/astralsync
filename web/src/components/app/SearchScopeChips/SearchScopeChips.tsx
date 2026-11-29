import { requestListReveal } from "../../../lib/listMotion";
import { useRef, type ReactNode } from "react";
import { useSlidingIndicator } from "../../../lib/useSlidingIndicator";
import { SlidingPill } from "../../ui/SlidingPill";
import { SEARCH_SCOPES, type SearchScope } from "../../../lib/searchScope";
import { PressButton } from "../../ui/Pressable";
import { chip, chipPill, chips } from "./SearchScopeChips.styles";

export function SearchScopeChips({
  value,
  onChange,
}: {
  value: SearchScope;
  onChange: (scope: SearchScope) => void;
}): ReactNode {
  const list = useRef<HTMLUListElement>(null);
  const pill = useSlidingIndicator(list, '[aria-pressed="true"]', value);
  return (
    <ul className={chips()} aria-label="Search in" ref={list}>
      {/* A list holds only items: the pill sits in a box-less one. */}
      <li aria-hidden="true" className="contents">
        <SlidingPill speed="any" className={chipPill()} rect={pill.rect} animate={pill.animate} />
      </li>
      {SEARCH_SCOPES.map((scope) => (
        <li key={scope.id}>
          <PressButton
            type="button"
            className={chip()}
            aria-pressed={value === scope.id}
            onClick={() => {
              if (scope.id !== value) requestListReveal();
              onChange(scope.id);
            }}
          >
            {scope.label}
          </PressButton>
        </li>
      ))}
    </ul>
  );
}
