import { GRID_MAX, GRID_MIN } from "../../../lib/layout";
import { gridSize, gridSizeLabel, gridSizeSlider, gridSizeValue } from "./GridSizeControl.styles";

/** The column slider of the grid layout (web toolbar). */
export function GridSizeControl({ value, onChange }: { value: number; onChange: (columns: number) => void }) {
  return (
    <div className={gridSize()}>
      <label className={gridSizeLabel()} htmlFor="bookmark-grid-columns">
        Columns
      </label>
      <input
        id="bookmark-grid-columns"
        className={gridSizeSlider()}
        type="range"
        min={GRID_MIN}
        max={GRID_MAX}
        step={1}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-valuetext={`${value} columns`}
      />
      <output className={gridSizeValue()} htmlFor="bookmark-grid-columns">
        {value}
      </output>
    </div>
  );
}
