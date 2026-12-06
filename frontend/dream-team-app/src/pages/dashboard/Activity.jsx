import { useEffect, useState } from "react";
import { get } from "../../api";
import { useAuth } from "../../context/AuthContext";
import "../../styles/Management.css";

function Activity() {

  const { hasPermission } = useAuth();

  // Activity records and request status
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Activity search and category filtering
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");


  // ============================================
  // RETRIEVE RECENT ACTIVITY
  // ============================================

  async function loadActivity() {

    setLoading(true);
    setError("");

    try {

      const result = await get("/activity?limit=100");

      setActivities(result.activities || []);

    } catch (err) {

      setError(err.message);

    } finally {

      setLoading(false);
    }
  }

  useEffect(() => {
    loadActivity();
  }, []);


  // ============================================
  // SEARCH AND FILTER ACTIVITY
  // ============================================

  const filteredActivities = activities.filter(activity => {

    const matchesCategory =
      category === "all" ||
      activity.category === category;

    const query = search.trim().toLowerCase();

    const matchesSearch = [

      activity.description,
      activity.action,
      activity.actor?.email,
      activity.organization?.name,
      activity.organization?.displayName,

    ].some(value =>
      String(value || "").toLowerCase().includes(query)
    );

    return matchesCategory && matchesSearch;
  });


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


  // ============================================
  // PAGE ACCESS CONTROL
  // ============================================

  if (!hasPermission("activity:view")) {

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
            Review recent organization and system activity.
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


      {/* Activity search and category controls */}
      <div className="management-toolbar">

        <input
          type="search"
          aria-label="Search activity"
          placeholder="Search activity..."
          value={search}
          onChange={event => setSearch(event.target.value)}
        />

        <select
          aria-label="Activity category"
          value={category}
          onChange={event => setCategory(event.target.value)}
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

      </div>


      {/* Recent activity records */}
      <section className="management-panel">

        <h2>Recent Events</h2>

        {loading ? (

          <p>Loading activity...</p>

        ) : filteredActivities.length === 0 ? (

          <div className="management-empty">
            No matching activity records.
          </div>

        ) : (

          filteredActivities.map(activity => (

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

      </section>

    </div>
  );
}

export default Activity;