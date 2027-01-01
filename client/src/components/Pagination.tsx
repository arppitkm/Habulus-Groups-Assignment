import { ChevronLeft, ChevronRight } from 'lucide-react';

interface Props {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}

/** First, last, and the pages around the current one. 0 marks a gap. */
export function pageNumbers(page: number, totalPages: number): number[] {
  const wanted = [1, page - 1, page, page + 1, totalPages].filter((number) => number >= 1 && number <= totalPages);
  const unique = [...new Set(wanted)].toSorted((a, b) => a - b);
  return unique.flatMap((number, i) => {
    const previous = unique[i - 1] ?? number - 1;
    if (number - previous === 2) return [number - 1, number];
    return number - previous > 2 ? [0, number] : [number];
  });
}

export function Pagination({ page, totalPages, onChange }: Props) {
  if (totalPages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Pages">
      <button type="button" className="icon-button" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
        <ChevronLeft size={20} aria-hidden />
      </button>
      {pageNumbers(page, totalPages).map((number, i) =>
        number === 0 ? (
          <span key={`gap${i}`} aria-hidden>
            …
          </span>
        ) : (
          <button
            key={number}
            type="button"
            className="page-button"
            aria-label={`Page ${number}`}
            aria-current={number === page ? 'page' : undefined}
            onClick={() => onChange(number)}
          >
            {number}
          </button>
        ),
      )}
      <button type="button" className="icon-button" disabled={page >= totalPages} onClick={() => onChange(page + 1)} aria-label="Next page">
        <ChevronRight size={20} aria-hidden />
      </button>
    </nav>
  );
}
