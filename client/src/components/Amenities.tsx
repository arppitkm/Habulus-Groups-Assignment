import { Car, Dumbbell, PlugZap, Sparkles, Sun, Waves } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Amenity } from '../api/types';

const icons: Record<string, LucideIcon> = { Pool: Waves, Gym: Dumbbell, Parking: Car, 'EV Charger': PlugZap, Balcony: Sun };

function AmenityIcon({ name }: { name: string }) {
  const Icon = icons[name] ?? Sparkles;
  return <Icon size={16} strokeWidth={1.75} aria-hidden />;
}

export function AmenityList({ amenities }: { amenities: Amenity[] }) {
  if (amenities.length === 0) return <p className="muted amenity-list">No amenities listed</p>;
  return (
    <ul className="amenity-list">
      {amenities.map(({ id, name }) => (
        <li key={id}>
          <AmenityIcon name={name} />
          {name}
        </li>
      ))}
    </ul>
  );
}

interface PickerProps {
  legend: string;
  amenities: Amenity[];
  selected: number[];
  onChange: (ids: number[]) => void;
}

/** Real checkboxes that look like chips, so keyboards and screen readers work as usual. */
export function AmenityPicker({ legend, amenities, selected, onChange }: PickerProps) {
  return (
    <fieldset className="amenity-picker">
      <legend>{legend}</legend>
      <div>
        {amenities.map(({ id, name }) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={selected.includes(id)}
              onChange={(event) => onChange(event.target.checked ? [...selected, id] : selected.filter((other) => other !== id))}
            />
            <AmenityIcon name={name} />
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
