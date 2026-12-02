import { seasonLabel } from '@trip/shared';

export default function SeasonPicker({
  seasons,
  value,
  onChange,
}: {
  seasons: number[];
  value: number;
  onChange: (season: number) => void;
}) {
  return (
    <label className="seasonPicker">
      Season{' '}
      <select
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value, 10))}
      >
        {seasons.map((season) => (
          <option key={season} value={season}>
            {seasonLabel(season)}
          </option>
        ))}
      </select>
    </label>
  );
}
