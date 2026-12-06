import { useEffect, useState } from "react";
import { get, post, patch } from "../../api";
import { useAuth } from "../../context/AuthContext";
import "../../styles/Management.css";

const ROLE_LABELS = {
  org_lead: "Organization Lead",
  staff: "Staff",
  viewer: "Viewer",
};

function Members() {

  const { user, isSystemAdmin, hasPermission } = useAuth();

  // Organization selection and membership data
  const [organizations, setOrganizations] = useState([]);
  const [organizationId, setOrganizationId] = useState("");
  const [members, setMembers] = useState([]);
  const [permissions, setPermissions] = useState([]);

  // Page status and search controls
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  // Member creation and editing forms
  const [showAdd, setShowAdd] = useState(false);
  const [email, setEmail] = useState("");
  const [newRole, setNewRole] = useState("viewer");
  const [editing, setEditing] = useState(null);


  // ============================================
  // RETRIEVE ORGANIZATIONS
  // ============================================

  useEffect(() => {

    async function loadOrganizations() {

      try {
        const result = await get("/organization");

        const available = (result.organizations || [])
          .filter(org => org.active);

        setOrganizations(available);

        // Default to the user's own organization when available
        const preferred = available.find(org =>
          org._id === user?.organization?._id
        );

        setOrganizationId(preferred?._id || available[0]?._id || "");
      }
      catch (err) {
        setError(err.message);
      }
      finally {
        setLoading(false);
      }
    }

    loadOrganizations();

  }, [user?.organization?._id]);


  // ============================================
  // RETRIEVE MEMBERS
  // ============================================

  async function loadMembers(id) {

    if (!id) return;

    setLoading(true);

    try {
      const result = await get(`/membership/${id}`);

      setMembers(result.members || []);
      setPermissions(result.availablePermissions || []);
    }
    catch (err) {
      setError(err.message);
      setMembers([]);
    }
    finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setMembers([]);
    setEditing(null);
    setShowAdd(false);
    setError("");
    setSuccess("");
    loadMembers(organizationId);
  }, [organizationId]);


  // ============================================
  // MEMBER SEARCH AND FILTERING
  // ============================================

  const filteredMembers = members.filter(member => {

    const query = search.trim().toLowerCase();

    const matchesSearch = [
      member.user?.firstName,
      member.user?.lastName,
      member.user?.email,
      ROLE_LABELS[member.role],
    ].some(value => String(value || "").toLowerCase().includes(query));

    const matchesStatus = status === "all" || member.status === status;

    return matchesSearch && matchesStatus;
  });

  const activeCount = members.filter(member => member.status === "active").length;
  const pendingCount = members.filter(member => member.status === "pending").length;
  const revokedCount = members.filter(member => member.status === "revoked").length;

  // Prevent unauthorized member actions in the interface.
  // Backend authorization remains the final authority.
  function canManage(member) {

    if (!member.user || member.user._id === user?._id) return false;

    if (member.user.systemRole === "system_admin") return false;

    return isSystemAdmin ||
      (user?.role === "org_lead" && member.role !== "org_lead");
  }


  // ============================================
  // ADD EXISTING MEMBER
  // ============================================

  async function addMember(event) {

    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await post(`/membership/${organizationId}`, {
        email,
        role: newRole,
      });

      setSuccess("Member added successfully.");
      setShowAdd(false);
      setEmail("");
      setNewRole("viewer");

      await loadMembers(organizationId);
    }
    catch (err) {
      setError(err.message);
    }
    finally {
      setSaving(false);
    }
  }


  // ============================================
  // EDIT ROLE AND PERMISSIONS
  // ============================================

  function openEdit(member) {

    setError("");
    setSuccess("");

    setEditing({
      ...member,
      grantedPermissions: [...(member.grantedPermissions || [])],
      revokedPermissions: [...(member.revokedPermissions || [])],
    });
  }

  // Each permission can use its role default,
  // be explicitly granted, or be explicitly revoked.
  function updatePermission(permission, value) {

    setEditing(previous => {

      const granted = previous.grantedPermissions.filter(p => p !== permission);
      const revoked = previous.revokedPermissions.filter(p => p !== permission);

      if (value === "grant") granted.push(permission);
      if (value === "revoke") revoked.push(permission);

      return {
        ...previous,
        grantedPermissions: granted,
        revokedPermissions: revoked,
      };
    });
  }

  async function saveMember(event) {

    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await patch(`/membership/${organizationId}/${editing._id}`, {
        role: editing.role,
        grantedPermissions: editing.grantedPermissions,
        revokedPermissions: editing.revokedPermissions,
      });

      setEditing(null);
      setSuccess("Member permissions updated successfully.");

      await loadMembers(organizationId);
    }
    catch (err) {
      setError(err.message);
    }
    finally {
      setSaving(false);
    }
  }


  // ============================================
  // APPROVE, RESTORE OR REMOVE MEMBERS
  // ============================================

  async function changeMembership(member, action) {

    if (!window.confirm(`${action === "approve" ? "Approve or restore" : "Remove"} ${member.user?.email}?`)) {
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const result = await patch(`/membership/${organizationId}/${member._id}/${action}`);

      setSuccess(result.message);

      await loadMembers(organizationId);
    }
    catch (err) {
      setError(err.message);
    }
    finally {
      setSaving(false);
    }
  }


  // ============================================
  // MEMBER MANAGEMENT INTERFACE
  // ============================================

  return (
    <div className="management-page">

      <header className="management-header">
        <div>
          <h1>Members</h1>
          <p>Manage organization members, roles and access permissions.</p>
        </div>

        {hasPermission("members:add") && organizationId && (
          <button className="management-primary" onClick={() => {
            setError("");
            setShowAdd(true);
          }}>
            + Add Member
          </button>
        )}
      </header>

      {error && <div className="management-error" role="alert">{error}</div>}
      {success && <div className="management-success" role="status">{success}</div>}

      {/* Organization selector */}
      <section className="management-panel">
        <h2>Organization</h2>

        <select aria-label="Select organization" value={organizationId}
          disabled={saving}
          onChange={event => setOrganizationId(event.target.value)}>
          <option value="">Select an organization</option>

          {organizations.map(org => (
            <option key={org._id} value={org._id}>
              {org.displayName || org.name}
            </option>
          ))}
        </select>
      </section>

      {/* Membership statistics */}
      <div className="management-stats">

        <div className="management-stat">
          <span>Total Memberships</span>
          <strong>{members.length}</strong>
        </div>

        <div className="management-stat">
          <span>Active Members</span>
          <strong>{activeCount}</strong>
        </div>

        <div className="management-stat">
          <span>Pending Approval</span>
          <strong>{pendingCount}</strong>
        </div>

        <div className="management-stat">
          <span>Revoked Memberships</span>
          <strong>{revokedCount}</strong>
        </div>

      </div>

      {/* Search and status filters */}
      <div className="management-toolbar">
        <input type="search" placeholder="Search members..."
          aria-label="Search members" value={search}
          onChange={event => setSearch(event.target.value)} />

        <select aria-label="Filter members" value={status}
          onChange={event => setStatus(event.target.value)}>
          <option value="all">All Members</option>
          <option value="active">Active</option>
          <option value="pending">Pending</option>
          <option value="revoked">Revoked</option>
        </select>
      </div>

      {/* Organization members table */}
      <section className="management-panel">
        <h2>Organization Members</h2>

        {loading ? (
          <p>Loading members...</p>
        ) : filteredMembers.length === 0 ? (
          <div className="management-empty">No matching members found.</div>
        ) : (
          <div className="management-table-wrapper">
            <table className="management-table">

              <thead>
                <tr>
                  <th>Member</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Permissions</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredMembers.map(member => (
                  <tr key={member._id}>

                    <td>
                      <strong>
                        {`${member.user?.firstName || ""} ${member.user?.lastName || ""}`.trim() ||
                          member.user?.email || "Unavailable account"}
                      </strong>
                      <small>{member.user?.email}</small>
                    </td>

                    <td>{ROLE_LABELS[member.role] || member.role}</td>

                    <td>
                      <span className={`management-status ${member.status}`}>
                        {member.status}
                      </span>
                    </td>

                    <td>{member.permissions?.length || 0} permissions</td>

                    <td>
                      <div className="management-actions">

                        {canManage(member) && hasPermission("members:manage") &&
                          member.status !== "revoked" && (
                            <button disabled={saving} onClick={() => openEdit(member)}>
                              Edit
                            </button>
                        )}

                        {canManage(member) && hasPermission("members:manage") &&
                          member.status !== "active" && (
                            <button disabled={saving}
                              onClick={() => changeMembership(member, "approve")}>
                              {member.status === "pending" ? "Approve" : "Restore"}
                            </button>
                        )}

                        {canManage(member) && hasPermission("members:remove") &&
                          member.status !== "revoked" && (
                            <button className="management-danger" disabled={saving}
                              onClick={() => changeMembership(member, "revoke")}>
                              {member.status === "pending" ? "Reject" : "Remove"}
                            </button>
                        )}

                      </div>
                    </td>

                  </tr>
                ))}
              </tbody>

            </table>
          </div>
        )}
      </section>

      {/* Add existing member modal */}
      {showAdd && (
        <div className="management-overlay">
          <section className="management-modal" role="dialog"
            aria-modal="true" aria-label="Add member">

            <h2>Add Member</h2>
            <p>The user must already have a registered account.</p>

            <form onSubmit={addMember}>

              <label>
                Email Address
                <input type="email" value={email}
                  onChange={event => setEmail(event.target.value)} required />
              </label>

              <label>
                Organization Role
                <select value={newRole} onChange={event => setNewRole(event.target.value)}>
                  {isSystemAdmin && <option value="org_lead">Organization Lead</option>}
                  <option value="staff">Staff</option>
                  <option value="viewer">Viewer</option>
                </select>
              </label>

              {error && <p className="management-error">{error}</p>}

              <div className="management-actions">
                <button type="button" disabled={saving} onClick={() => setShowAdd(false)}>
                  Cancel
                </button>
                <button type="submit" className="management-primary" disabled={saving}>
                  {saving ? "Adding..." : "Add Member"}
                </button>
              </div>

            </form>
          </section>
        </div>
      )}

      {/* Edit member role and custom permissions */}
      {editing && (
        <div className="management-overlay">
          <section className="management-modal management-wide-modal"
            role="dialog" aria-modal="true" aria-label="Edit member">

            <h2>Edit Member</h2>
            <p>{editing.user?.email}</p>

            <form onSubmit={saveMember}>

              <label>
                Organization Role
                <select value={editing.role} onChange={event =>
                  setEditing(previous => ({ ...previous, role: event.target.value }))}>
                  {isSystemAdmin && <option value="org_lead">Organization Lead</option>}
                  <option value="staff">Staff</option>
                  <option value="viewer">Viewer</option>
                </select>
              </label>

              <h3>Custom Permissions</h3>
              <p className="management-muted">
                Use the role default or explicitly grant or revoke individual permissions.
              </p>

              <div className="management-permission-list">

                {permissions.map(permission => (
                  <label className="management-permission-row" key={permission}>

                    <span>{permission.replace(":", " — ")}</span>

                    <select value={
                      editing.grantedPermissions.includes(permission) ? "grant" :
                      editing.revokedPermissions.includes(permission) ? "revoke" : "default"
                    } onChange={event => updatePermission(permission, event.target.value)}>

                      <option value="default">Role Default</option>
                      <option value="grant">Grant</option>
                      <option value="revoke">Revoke</option>

                    </select>
                  </label>
                ))}

              </div>

              {error && <p className="management-error">{error}</p>}

              <div className="management-actions">
                <button type="button" disabled={saving} onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button type="submit" className="management-primary" disabled={saving}>
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>

            </form>
          </section>
        </div>
      )}

    </div>
  );
}

export default Members;