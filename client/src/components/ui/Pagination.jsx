import { ChevronLeft, ChevronRight } from 'lucide-react';
import Button from './Button.jsx';

export default function Pagination({
  page,
  totalPages,
  onPageChange,
  disabled = false,
}) {
  const currentPage = Number(page);
  const pageCount = Number(totalPages);
  if (
    !Number.isInteger(currentPage) ||
    !Number.isInteger(pageCount) ||
    currentPage < 1 ||
    pageCount < 1
  ) {
    return null;
  }

  return (
    <nav className="ui-pagination" aria-label="Pagination">
      <Button
        variant="outline"
        size="small"
        disabled={disabled || currentPage <= 1}
        aria-label="Go to previous page"
        onClick={() => onPageChange(currentPage - 1)}
      >
        <ChevronLeft size={16} aria-hidden="true" />
        <span>Previous</span>
      </Button>
      <span className="pagination-count" aria-live="polite">
        Page <strong>{currentPage}</strong> of <strong>{pageCount}</strong>
      </span>
      <Button
        variant="outline"
        size="small"
        disabled={disabled || currentPage >= pageCount}
        aria-label="Go to next page"
        onClick={() => onPageChange(currentPage + 1)}
      >
        <span>Next</span>
        <ChevronRight size={16} aria-hidden="true" />
      </Button>
    </nav>
  );
}
