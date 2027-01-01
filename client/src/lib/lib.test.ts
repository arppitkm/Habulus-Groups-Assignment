import { describe, expect, it } from 'vitest';
import { pageNumbers } from '../components/Pagination';
import { cleanMoney, comparedToAsking, groupDigits, money, moneyInWords } from './format';
import { formatFilters, noFilters, parseFilters } from './useUrlFilters';

it.each([
  [100, 100, 'the same as the asking price'],
  [95, 100, '5% below the asking price'],
  [112.5, 100, '12.5% above the asking price'],
  [99.99, 100, 'less than 0.1% below the asking price'],
])('compares an offer of %d with an asking price of %d', (offer, asking, text) => {
  expect(comparedToAsking(offer, asking)).toBe(text);
});

describe('money', () => {
  it.each([
    ['₹1,25,00,000', '12500000'],
    ['0012', '12'],
    ['0', '0'],
    ['12.5.99', '12.59'],
    ['1.999', '1.99'],
    ['.5', '0.5'],
    ['abc', ''],
    ['123456789012345', '12345678901'],
  ])('cleans %s to %s', (typed, cleaned) => expect(cleanMoney(typed)).toBe(cleaned));

  it('groups digits without changing unfinished decimals', () => {
    expect(['', '999', '1000', '100000', '12500000.', '12500000.5'].map(groupDigits)).toEqual(['', '999', '1,000', '1,00,000', '1,25,00,000.', '1,25,00,000.5']);
  });

  it('formats rupees and shows paise only when there are any', () => {
    expect([money(1_25_00_000), money(99.5)]).toEqual(['₹1,25,00,000', '₹99.50']);
  });

  it('names long amounts in lakh and crore', () => {
    expect([999, 45_00_000, 1_25_00_000, 1_000_00_00_000].map(moneyInWords)).toEqual(['₹999', '₹45 lakh', '₹1.25 crore', '₹1,000 crore']);
  });
});

describe('filters in the address bar', () => {
  it('survives a round trip', () => {
    const filters = { city: 'New Delhi', maxPrice: '5000000', status: 'Active', amenityIds: [1, 3], sort: 'PriceAsc', page: 2 } as const;
    expect(parseFilters(formatFilters({ ...filters, amenityIds: [1, 3] }))).toEqual(filters);
    expect(formatFilters(noFilters)).toBe('');
  });

  it('ignores invalid values', () => {
    expect(parseFilters('?status=Gone&sort=x&page=-2&amenity=abc&amenity=0&amenity=2&amenity=2&maxPrice=abc')).toEqual({ ...noFilters, amenityIds: [2] });
  });
});

describe('pageNumbers', () => {
  it.each([
    [1, 2, [1, 2]],
    [1, 10, [1, 2, 0, 10]],
    [5, 10, [1, 0, 4, 5, 6, 0, 10]],
    [3, 5, [1, 2, 3, 4, 5]],
    [4, 10, [1, 2, 3, 4, 5, 0, 10]],
  ])('page %i of %i', (current, total, expected) => expect(pageNumbers(current, total)).toEqual(expected));
});
