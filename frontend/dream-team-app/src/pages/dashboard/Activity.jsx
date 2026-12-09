import { useEffect, useRef, useState } from "react";
import { get } from "../../api";
import { useAuth } from "../../context/AuthContext";
import "../../styles/Management.css";

const PAGE_SIZE = 25;

// Turn a YYYY-MM-DD date from a date picker into the start of that day
// in the viewer's own time zone. Returns null for anything that is not a
// complete, real date (for example a half-typed or 5-digit year).
function parseDay(dateText) {

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText || "")) {
    return null;
  }

  const date = new Date(`${dateText}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  // Reject dates the browser rolls over, such as 2026-02-31
  const [year, month, day] = dateText.split("-").map(Number);

  if (
    date.getFullYear() !== year ||
    date.getMonth() + 1 !== month ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

function Activity() {

  const { hasPermission } = useAuth();
  const canView = hasPermission("activity:view");

  // Activity records and request status
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Pagination
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Filters (applied on the server, across all history)
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const requestId = useRef(0);
  const listTop = useRef(null);

  const fromDay = parseDay(fromDate);
  const toDay = parseDay(toDate);

  const invalidFrom = Boolean(fromDate) && !fromDay;
  const invalidTo = Boolean(toDate) && !toDay;
  const invalidRange = Boolean(fromDay && toDay && fromDay > toDay);
  const invalidDates = invalidFrom || invalidTo || invalidRange;

  const hasFilters = Boolean(
    search || category !== "all" || fromDate || toDate
  );


  // Wait until the user stops typing before searching
  useEffect(() => {

    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 400);

    return () => clearTimeout(timer);

  }, [searchInput]);


  // ============================================
  // RETRIEVE ONE PAGE OF ACTIVITY
  // ============================================

  async function loadActivity() {

    // Never send an incomplete or impossible date to the server
    if (!canView || invalidDates) {
      requestId.current++;
      setLoading(false);
      return;
    }

    // Ignore replies from older requests that finish late
    const currentRequest = ++requestId.current;

    setLoading(true);
    setError("");

    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
    });

    if (search) params.set("search", search);
    if (category !== "all") params.set("category", category);
    if (fromDay) params.set("from", fromDay.toISOString());

    // Include the whole "to" day by stopping at the start of the next day
    if (toDay) {
      const end = new Date(toDay);
      end.setDate(end.getDate() + 1);
      params.set("to", end.toISOString());
    }

    try {

      const result = await get(`/activity?${params.toString()}`);

      if (currentRequest !== requestId.current) return;

      setActivities(result.activities || []);
      setPages(result.pages || 1);
      setTotal(result.total || 0);

      // The server returns the last page if we asked past it
      if (result.page && result.page !== page) {
        setPage(result.page);
      }

    } catch (err) {

      if (currentRequest !== requestId.current) return;
      setError(err.message);

    } finally {

      if (currentRequest === requestId.current) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadActivity();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, category, fromDate, toDate, canView]);


  // ============================================
  // FILTER AND PAGE CONTROLS
  // ============================================

  function changeCategory(value) {
    setCategory(value);
    setPage(1);
  }

  function changeFromDate(value) {
    setFromDate(value);
    setPage(1);
  }

  function changeToDate(value) {
    setToDate(value);
    setPage(1);
  }

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setCategory("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  }

  function goToPage(next, scrollToTop = false) {

    setPage(Math.min(Math.max(next, 1), pages));

    if (scrollToTop) {
      listTop.current?.scrollIntoView({ block: "start" });
    }
  }

  // Convert stored action identifiers into readable labels.
  function formatAction(action) {

    return String(action || "")

      .toLowerCase()

      .split("_")

      .map(word =>
        word.charAt(0).toUpperCase() + word.slice(1)
      )

      .join(" ");
  }

  function renderPagination(scrollToTop) {

    if (total === 0) return null;

    const first = (page - 1) * PAGE_SIZE + 1;
    const last = Math.min(page * PAGE_SIZE, total);

    return (
      <nav className="management-pagination" aria-label="Activity pages">

        <button
          type="button"
          onClick={() => goToPage(page - 1, scrollToTop)}
          disabled={loading || page <= 1}
        >
          Previous
        </button>

        <span>
          Page {page} of {pages}
          <small>
            {first}–{last} of {total.toLocaleString()} events
          </small>
        </span>

        <button
          type="button"
          onClick={() => goToPage(page + 1, scrollToTop)}
          disabled={loading || page >= pages}
        >
          Next
        </button>

      </nav>
    );
  }


  // ============================================
  // PAGE ACCESS CONTROL
  // ============================================

  if (!canView) {

    return (
      <div className="management-page">
        <h1>Activity History</h1>
        <p>You do not have permission to view activity.</p>
      </div>
    );
  }


  // ============================================
  // ACTIVITY HISTORY INTERFACE
  // ============================================

  return (

    <div className="management-page">

      <header className="management-header">

        <div>
          <h1>Activity History</h1>
          <p>
            Review organization and system activity.
          </p>
        </div>

        <button
          onClick={loadActivity}
          disabled={loading}
        >
          Refresh
        </button>

      </header>

      {error && (
        <div className="management-error" role="alert">
          {error}
        </div>
      )}


      {/* Activity search, category and date controls */}
      <div className="management-toolbar management-activity-filters">

        <input
          id="activity-search"
          type="search"
          aria-label="Search activity"
          placeholder="Search activity, people or organizations..."
          value={searchInput}
          onChange={event => setSearchInput(event.target.value)}
        />

        <select
          id="activity-category"
          aria-label="Activity category"
          value={category}
          onChange={event => changeCategory(event.target.value)}
        >

          <option value="all">All Activity</option>
          <option value="organization">Organizations</option>
          <option value="membership">Members</option>
          <option value="data">Datasets</option>
          <option value="visualization">Visualizations</option>
          <option value="account">Accounts</option>
          <option value="security">Security</option>
          <option value="story">Stories</option>
          <option value="system">System</option>

        </select>

        <label className="management-date-field">
          From
          <input
            id="activity-from"
            type="date"
            value={fromDate}
            min="2000-01-01"
            max={toDay ? toDate : "9999-12-31"}
            onChange={event => changeFromDate(event.target.value)}
          />
        </label>

        <label className="management-date-field">
          To
          <input
            id="activity-to"
            type="date"
            value={toDate}
            min={fromDay ? fromDate : "2000-01-01"}
            max="9999-12-31"
            onChange={event => changeToDate(event.target.value)}
          />
        </label>

        {hasFilters && (
          <button type="button" onClick={clearFilters}>
            Clear filters
          </button>
        )}

      </div>

      {(invalidFrom || invalidTo) && (
        <div className="management-error" role="alert">
          Enter a complete date with a 4-digit year, like 12/09/2026.
        </div>
      )}

      {!invalidFrom && !invalidTo && invalidRange && (
        <div className="management-error" role="alert">
          The "From" date must be on or before the "To" date.
        </div>
      )}


      {/* Activity records */}
      <section className="management-panel" ref={listTop}>

        <div className="management-panel-heading">
          <h2>Events</h2>
          {renderPagination(false)}
        </div>

        {loading ? (

          <p>Loading activity...</p>

        ) : activities.length === 0 ? (

          <div className="management-empty">
            {hasFilters
              ? "No activity matches these filters."
              : "No activity has been recorded yet."}
          </div>

        ) : (

          activities.map(activity => (

            <article
              key={activity._id}
              className="management-activity-item"
            >

              <div>

                <strong>
                  {formatAction(activity.action)}
                </strong>

                <p>{activity.description}</p>

                <p>
                  {activity.actor?.email || "System"}

                  {" · "}

                  {activity.organization?.displayName ||
                    activity.organization?.name ||
                    "System-wide"}
                </p>

              </div>

              <time
                className="management-activity-time"
                dateTime={activity.createdAt}
              >
                {new Date(
                  activity.createdAt
                ).toLocaleString()}
              </time>

            </article>

          ))

        )}

        {!loading && activities.length > 0 && (
          <div className="management-pagination-bottom">
            {renderPagination(true)}
          </div>
        )}

      </section>

    </div>
  );
}

export default Activity;
