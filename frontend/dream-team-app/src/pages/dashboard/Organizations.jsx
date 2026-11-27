import { useEffect, useState } from "react";
import { get, post, patch } from "../../api";
import { useAuth } from "../../context/AuthContext";
import "../../styles/Management.css";

// Default values for the organization creation and editing form.
const EMPTY_FORM = {
  name: "",
  description: "",
  contactEmail: "",
  contactPhone: "",
  website: "",
};

function Organizations() {

  const { isSystemAdmin } = useAuth();

  // Organization data and page status
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Search and filtering
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Organization creation and editing
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  // Selected organization details
  const [selected, setSelected] = useState(null);


  // ============================================
  // RETRIEVE ORGANIZATIONS
  // ============================================

  async function loadOrganizations() {

    try {

      setLoading(true);

      const result = await get("/organization");

      setOrganizations(result.organizations || []);

    } catch (err) {

      setError(err.message);

    } finally {

      setLoading(false);
    }
  }

  // Retrieve organizations when the page first loads.
  useEffect(() => {
    loadOrganizations();
  }, []);


  // ============================================
  // SEARCH AND FILTERING
  // ============================================

  const filteredOrganizations = organizations.filter(org => {

    const query = search.toLowerCase().trim();

    const matchesSearch = [
      org.displayName,
      org.name,
      org.description,
      org.contactEmail,
    ].some(value =>
      String(value || "").toLowerCase().includes(query)
    );

    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && org.active) ||
      (statusFilter === "archived" && !org.active);

    return matchesSearch && matchesStatus;
  });

  // Calculate organization summary statistics.
  const activeCount = organizations.filter(
    org => org.active
  ).length;

  const archivedCount = organizations.length - activeCount;

  const memberCount = organizations.reduce(
    (total, org) => total + (org.memberCount || 0),
    0
  );


  // ============================================
  // ORGANIZATION FORM MANAGEMENT
  // ============================================

  function openCreateForm() {

    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function openEditForm(org) {

    setEditing(org);

    // Populate the form using the selected organization's
    // existing information.
    setForm({
      name: org.displayName || org.name,
      description: org.description || "",
      contactEmail: org.contactEmail || "",
      contactPhone: org.contactPhone || "",
      website: org.website || "",
    });

    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function updateForm(event) {

    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value,
    }));
  }

  function closeForm() {

    setShowForm(false);
    setEditing(null);
    setForm({ ...EMPTY_FORM });
  }


  // ============================================
  // CREATE AND UPDATE ORGANIZATIONS
  // ============================================

  async function handleSubmit(event) {

    event.preventDefault();

    setError("");
    setSuccess("");
    setSaving(true);

    try {

      if (editing) {

        // Update the display name without changing the
        // organization's internal database identifier.
        await patch(`/organization/${editing._id}`, {

          displayName: form.name,
          description: form.description,
          contactEmail: form.contactEmail,
          contactPhone: form.contactPhone,
          website: form.website,

        });

        setSuccess("Organization updated successfully.");

      } else {

        await post("/organization", form);

        setSuccess("Organization created successfully.");
      }

      closeForm();
      setSelected(null);

      await loadOrganizations();

    } catch (err) {

      setError(err.message);

    } finally {

      setSaving(false);
    }
  }


  // ============================================
  // ARCHIVE AND RESTORE ORGANIZATIONS
  // ============================================

  async function changeStatus(org) {

    const action = org.active ? "archive" : "restore";

    const confirmed = window.confirm(

      `Are you sure you want to ${action} ` +
      `${org.displayName || org.name}?`

    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setSaving(true);

    try {

      await patch(
        `/organization/${org._id}/${action}`
      );

      setSuccess(
        `Organization ${action === "archive"
          ? "archived"
          : "restored"} successfully.`
      );

      setSelected(null);

      await loadOrganizations();

    } catch (err) {

      setError(err.message);

    } finally {

      setSaving(false);
    }
  }


  // ============================================
  // PAGE ACCESS CONTROL
  // ============================================

  // The backend also independently verifies administrator
  // permissions for organization management requests.
  if (!isSystemAdmin) {

    return (
      <div className="management-page">
        <h1>Organizations</h1>
        <p>You do not have access to organization management.</p>
      </div>
    );
  }


  // ============================================
  // ORGANIZATION MANAGEMENT INTERFACE
  // ============================================

  return (

    <div className="management-page">

      {/* Page heading and primary action */}
      <header className="management-header">

        <div>
          <h1>Organizations</h1>
          <p>
            Manage participating organizations and departments.
          </p>
        </div>

        <button
          className="management-primary"
          onClick={openCreateForm}
        >
          + Create Organization
        </button>

      </header>


      {/* Success and error notifications */}
      {error && (
        <div className="management-error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="management-success" role="status">
          {success}
        </div>
      )}


      {/* Organization summary cards */}
      <div className="management-stats">

        <div className="management-stat">
          <span>Total Organizations</span>
          <strong>{organizations.length}</strong>
        </div>

        <div className="management-stat">
          <span>Active Organizations</span>
          <strong>{activeCount}</strong>
        </div>

        <div className="management-stat">
          <span>Archived Organizations</span>
          <strong>{archivedCount}</strong>
        </div>

        <div className="management-stat">
          <span>Active Memberships</span>
          <strong>{memberCount}</strong>
        </div>

      </div>


      {/* Search and organization status filters */}
      <div className="management-toolbar">

        <input
          type="search"
          aria-label="Search organizations"
          placeholder="Search organizations..."
          value={search}
          onChange={event => setSearch(event.target.value)}
        />

        <select
          aria-label="Filter organization status"
          value={statusFilter}
          onChange={event =>
            setStatusFilter(event.target.value)
          }
        >
          <option value="all">All Organizations</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </select>

      </div>


      {/* Organization management table */}
      <section className="management-panel">

        <h2>All Organizations</h2>

        {loading ? (

          <p>Loading organizations...</p>

        ) : filteredOrganizations.length === 0 ? (

          <div className="management-empty">
            No organizations match your search.
          </div>

        ) : (

          <div className="management-table-wrapper">

            <table className="management-table">

              <thead>
                <tr>
                  <th>Organization</th>
                  <th>Members</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>

                {filteredOrganizations.map(org => (

                  <tr key={org._id}>

                    <td>
                      <strong>
                        {org.displayName || org.name}
                      </strong>

                      <small>{org.description}</small>
                    </td>

                    <td>{org.memberCount || 0}</td>

                    <td>
                      <span className={
                        `management-status ${
                          org.active ? "active" : "archived"
                        }`
                      }>
                        {org.active ? "Active" : "Archived"}
                      </span>
                    </td>

                    <td>
                      {org.createdAt
                        ? new Date(
                            org.createdAt
                          ).toLocaleDateString()
                        : "—"}
                    </td>

                    <td>

                      <div className="management-actions">

                        <button
                          onClick={() => setSelected(org)}
                        >
                          View
                        </button>

                        {org.active && (
                          <button
                            onClick={() => openEditForm(org)}
                          >
                            Edit
                          </button>
                        )}

                        <button
                          className={
                            org.active
                              ? "management-danger"
                              : ""
                          }
                          disabled={saving}
                          onClick={() => changeStatus(org)}
                        >
                          {org.active ? "Archive" : "Restore"}
                        </button>

                      </div>

                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

        )}

      </section>


      {/* Organization creation and editing modal */}
      {showForm && (

        <div className="management-overlay">

          <section
            className="management-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="organization-form-title"
          >

            <h2 id="organization-form-title">
              {editing
                ? "Edit Organization"
                : "Create Organization"}
            </h2>

            <form onSubmit={handleSubmit}>

              <label>
                Organization Name
                <input
                  name="name"
                  value={form.name}
                  onChange={updateForm}
                  maxLength={150}
                  required
                />
              </label>

              <label>
                Description
                <textarea
                  name="description"
                  value={form.description}
                  onChange={updateForm}
                  rows={4}
                  maxLength={2000}
                  required
                />
              </label>

              <label>
                Contact Email
                <input
                  type="email"
                  name="contactEmail"
                  value={form.contactEmail}
                  onChange={updateForm}
                />
              </label>

              <label>
                Contact Phone
                <input
                  type="tel"
                  name="contactPhone"
                  value={form.contactPhone}
                  onChange={updateForm}
                />
              </label>

              <label>
                Website
                <input
                  type="url"
                  name="website"
                  value={form.website}
                  onChange={updateForm}
                />
              </label>

              {error && (
                <p className="management-error">{error}</p>
              )}

              <div className="management-actions">

                <button
                  type="button"
                  disabled={saving}
                  onClick={closeForm}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="management-primary"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Organization"}
                </button>

              </div>

            </form>

          </section>

        </div>

      )}


      {/* Selected organization details */}
      {selected && (

        <div className="management-overlay">

          <section
            className="management-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="organization-details-title"
          >

            <h2 id="organization-details-title">
              {selected.displayName || selected.name}
            </h2>

            <p>{selected.description}</p>

            <dl className="management-details">

              <dt>Status</dt>
              <dd>{selected.active ? "Active" : "Archived"}</dd>

              <dt>Members</dt>
              <dd>{selected.memberCount || 0}</dd>

              <dt>Contact Email</dt>
              <dd>{selected.contactEmail || "Not provided"}</dd>

              <dt>Contact Phone</dt>
              <dd>{selected.contactPhone || "Not provided"}</dd>

              <dt>Website</dt>
              <dd>{selected.website || "Not provided"}</dd>

            </dl>

            <button onClick={() => setSelected(null)}>
              Close
            </button>

          </section>

        </div>

      )}

    </div>
  );
}

export default Organizations;