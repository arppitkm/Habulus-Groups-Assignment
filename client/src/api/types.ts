export type Role = 'Buyer' | 'Agent';
export type ListingStatus = 'Active' | 'Sold';
export type OfferStatus = 'Pending' | 'Accepted' | 'Rejected';
export type ListingSort = 'Newest' | 'PriceAsc' | 'PriceDesc';

export interface Session {
  token: string;
  userName: string;
  role: Role;
  expiresAt: string;
}

export interface Amenity {
  id: number;
  name: string;
}

export interface Offer {
  id: number;
  listingId: number;
  buyerName: string;
  offerAmount: number;
  status: OfferStatus;
  createdAt: string;
}

interface ListingBase {
  id: number;
  title: string;
  city: string;
  askingPrice: number;
  status: ListingStatus;
  createdAt: string;
  version: number;
  amenities: Amenity[];
}

export interface ListingSummary extends ListingBase {
  pendingOfferCount: number;
}

export interface ListingDetails extends ListingBase {
  offers: Offer[];
}

export interface Page<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface ListingInput {
  title: string;
  city: string;
  askingPrice: number;
  amenityIds: number[];
}

export interface CitySummary {
  city: string;
  activeListings: number;
  soldListings: number;
  averageOfferAmount: number | null;
}

export interface ListingFilters {
  city: string;
  /** Digits as typed, so an unfinished number stays in the input. Empty means no limit. */
  maxPrice: string;
  status: ListingStatus | '';
  amenityIds: number[];
  sort: ListingSort;
  page: number;
}
