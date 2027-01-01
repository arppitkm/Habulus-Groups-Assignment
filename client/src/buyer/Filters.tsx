import { Search } from 'lucide-react';
import { useAmenities } from '../api/queries';
import type { ListingFilters } from '../api/types';
import { AmenityPicker } from '../components/Amenities';
import { MoneyInput } from '../components/MoneyInput';
import { useDebouncedField } from '../lib/useDebouncedField';

interface Props {
  filters: ListingFilters;
  onChange: (patch: Partial<ListingFilters>, history?: 'push' | 'replace') => void;
}

export function Filters({ filters, onChange }: Props) {
  const amenities = useAmenities();
  const [city, setCity] = useDebouncedField(filters.city, (next) => onChange({ city: next }, 'replace'));
  const [maxPrice, setMaxPrice] = useDebouncedField(filters.maxPrice, (next) => onChange({ maxPrice: next }, 'replace'));

  return (
    <search className="filters">
      <label className="field">
        <span>City</span>
        <span className="with-icon">
          <Search size={18} aria-hidden />
          <input type="text" value={city} onChange={(event) => setCity(event.target.value)} placeholder="Any city" maxLength={80} autoComplete="off" />
        </span>
      </label>
      <label className="field">
        <span>Maximum price</span>
        <MoneyInput value={maxPrice} onChange={setMaxPrice} placeholder="No limit" />
      </label>
      <label className="field">
        <span>Status</span>
        <select value={filters.status} onChange={(event) => onChange({ status: event.target.value as ListingFilters['status'] })}>
          <option value="">Available and sold</option>
          <option value="Active">Available</option>
          <option value="Sold">Sold</option>
        </select>
      </label>
      {amenities.data && (
        <AmenityPicker legend="Must have" amenities={amenities.data} selected={filters.amenityIds} onChange={(amenityIds) => onChange({ amenityIds })} />
      )}
    </search>
  );
}
