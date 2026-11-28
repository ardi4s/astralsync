import { useEffect, useMemo, useState } from "react";
import { listTags, parseTags } from "../lib/saved";
import { tagHue } from "../lib/tagColor";

/**
 * Tags typed as a comma list. Under the field: the tags as they will be saved, in their
 * colours, and the vault's most used tags to add with one click.
 */
export function TagsField({
  id,
  value,
  onChange,
  disabled,
  label = "Tags",
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  label?: string;
}) {
  const [known, setKnown] = useState<string[]>([]);
  useEffect(() => {
    void listTags().then(setKnown);
  }, []);

  const chosen = useMemo(() => parseTags(value), [value]);
  const suggestions = known.filter((name) => !chosen.includes(name)).slice(0, 8);

  function add(name: string) {
    onChange(parseTags(`${value},${name}`).join(", "));
  }

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="input"
        value={value}
        placeholder="reading, go"
        autoComplete="off"
        disabled={disabled}
        aria-describedby={chosen.length ? `${id}-preview` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {chosen.length ? (
        <ul className="tags" id={`${id}-preview`} aria-label="Saved as">
          {chosen.map((name) => (
            <li key={name} className={`tag tag--${tagHue(name)}`} data-tag-hue={tagHue(name)}>
              {name}
            </li>
          ))}
        </ul>
      ) : null}
      {suggestions.length && !disabled ? (
        <ul className="tags" aria-label="Your tags">
          {suggestions.map((name) => (
            <li key={name}>
              <button type="button" className="tag tag--add" onClick={() => add(name)} aria-label={`Add tag ${name}`}>
                + {name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
