import { useEffect, useState } from 'react';
import { fetchCategories, fetchGroups } from '../../api/groups';
import GroupCard from '../../components/groups/GroupCard';

const PAGE_SIZE = 10;

export default function HomePage() {
  const [groups, setGroups] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('ALL');
  const [categories, setCategories] = useState([]);
  const [query, setQuery] = useState('');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    setError('');
    fetchGroups({
      category: category === 'ALL' ? undefined : category,
      search: query.trim() || undefined,
      page,
    })
      .then((data) => {
        setGroups(data.items);
        setTotal(data.total);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [category, query, page]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = category !== 'ALL' || query.trim() !== '';

  const submitSearch = (event) => {
    event.preventDefault();
    setQuery(input.trim());
    setPage(1);
  };

  const resetFilters = () => {
    setInput('');
    setQuery('');
    setCategory('ALL');
    setPage(1);
  };

  return (
    <>
      <section className="hero">
        <p>Buy together with your neighbours</p>
        <h1>Good things, better when shared</h1>
        <form className="search" onSubmit={submitSearch}>
          <span className="search-icon" aria-hidden="true" />
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Search by group #, title, item or organizer"
          />
          <button type="submit">Search</button>
        </form>
        <div className="chips">
          {['ALL', ...categories.map((item) => item.name)].map((value) => (
            <button
              key={value}
              type="button"
              className={category === value ? 'selected' : ''}
              onClick={() => {
                setCategory(value);
                setPage(1);
              }}
            >
              {value === 'ALL' ? 'All' : value}
            </button>
          ))}
        </div>
      </section>

      <section className="content">
        <div className="section-title">
          <div>
            <p>Happening nearby</p>
            <h2>Open group buys</h2>
          </div>
          <span>{total} group buys</span>
        </div>

        {loading && groups.length === 0 ? (
          <div className="empty">
            <div className="empty-mark loading-mark" aria-hidden="true" />
            <h2>Loading group buys</h2>
            <p>Fetching the latest group buys around you.</p>
          </div>
        ) : error ? (
          <div className="empty">
            <div className="empty-mark error-mark" aria-hidden="true" />
            <h2>Could not load group buys</h2>
            <p>{error}</p>
          </div>
        ) : groups.length === 0 ? (
          <div className="empty">
            <div className="empty-mark search-mark" aria-hidden="true" />
            <h2>No group buys found</h2>
            <p>{hasFilters ? 'Try a different keyword or category.' : 'Check back soon for new group buys.'}</p>
            {hasFilters && (
              <button type="button" onClick={resetFilters}>
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <>
            {groups.map((group) => (
              <GroupCard key={group.id} group={group} />
            ))}
            {totalPages > 1 && (
              <div className="pager">
                <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  ← Prev
                </button>
                <span>
                  Page {page} / {totalPages}
                </span>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                  Next →
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}