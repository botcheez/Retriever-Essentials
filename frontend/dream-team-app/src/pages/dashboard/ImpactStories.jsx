import { useEffect, useState } from "react";
import { BookOpen, Plus, Pencil } from "lucide-react";

import { get, post, patch } from "../../api";
import { useAuth } from "../../context/AuthContext";

import "../../styles/Workspace.css";

const EMPTY_FORM = {
    title: "",
    category: "",
    content: "",
    outcome: "",
    impactDate: new Date().toISOString().slice(0, 10)
};

function ImpactStories() {

    const { user, isSystemAdmin, hasPermission } = useAuth();

    const canCreate = hasPermission("stories:create");
    const canManage = hasPermission("stories:manage");

    const [stories, setStories] = useState([]);
    const [organizations, setOrganizations] = useState([]);

    const [organizationId, setOrganizationId] = useState(
        user?.organization?._id || ""
    );

    const [form, setForm] = useState({ ...EMPTY_FORM });
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [loading, setLoading] = useState(false);

    async function loadStories() {

        try {

            const result = await get("/stories");
            setStories(result.stories || []);

        }
        catch (error) {

            setError(error.message);
        }
    }

    useEffect(() => {

        loadStories();

        if (isSystemAdmin) {

            get("/organization")
                .then(result => {

                    setOrganizations(
                        result.organizations.filter(org => org.active)
                    );

                })
                .catch(error => setError(error.message));
        }

    }, [isSystemAdmin]);

    function updateField(field, value) {

        setForm(previous => ({
            ...previous,
            [field]: value
        }));
    }

    function openNewStory() {

        setEditingId(null);
        setForm({ ...EMPTY_FORM });
        setShowForm(true);
        setError("");
        setSuccess("");
    }

    function editStory(story) {

        setEditingId(story._id);

        setForm({
            title: story.title,
            category: story.category || "",
            content: story.content,
            outcome: story.outcome || "",
            impactDate: story.impactDate?.slice(0, 10) || ""
        });

        setShowForm(true);

        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    async function saveStory(event) {

        event.preventDefault();

        try {

            setLoading(true);
            setError("");

            const payload = {
                ...form,
                organizationId
            };

            if (editingId) {

                await patch(`/stories/${editingId}`, payload);

            }
            else {

                await post("/stories", payload);
            }

            setSuccess("Story saved successfully.");
            setShowForm(false);
            setEditingId(null);

            await loadStories();

        }
        catch (error) {

            setError(error.message);

        }
        finally {

            setLoading(false);
        }
    }

    async function changeStatus(story, status) {

        if (!window.confirm(
            `Change "${story.title}" to ${status}?`
        )) return;

        try {

            await patch(`/stories/${story._id}/status`, { status });

            setSuccess(`Story marked as ${status}.`);

            await loadStories();

        }
        catch (error) {

            setError(error.message);
        }
    }

    const filteredStories = stories.filter(story => {

        const matchesStatus =
            statusFilter === "all" ||
            story.status === statusFilter;

        const matchesSearch =
            `${story.title} ${story.category} ${story.content}`
                .toLowerCase()
                .includes(search.toLowerCase());

        return matchesStatus && matchesSearch;
    });

    return (

        <div className="workspace-page">

            <header className="workspace-header">

                <div>

                    <span className="workspace-eyebrow">
                        QUALITATIVE IMPACT
                    </span>

                    <h1>Impact Stories</h1>

                    <p>
                        Document meaningful outcomes and organizational
                        contributions.
                    </p>

                </div>

                {canCreate && (

                    <button
                        className="workspace-button"
                        onClick={openNewStory}
                    >
                        <Plus size={18} />
                        New Story
                    </button>

                )}

            </header>

            {error && (
                <div className="workspace-alert error">{error}</div>
            )}

            {success && (
                <div className="workspace-alert success">{success}</div>
            )}

            {/* STORY EDITOR */}

            {showForm && (

                <section className="workspace-panel">

                    <h2>{editingId ? "Edit Story" : "Create Story"}</h2>

                    <p className="workspace-note">
                        Do not include student names, student IDs,
                        contact details or other identifying information.
                    </p>

                    <form onSubmit={saveStory}>

                        {isSystemAdmin && !editingId && (

                            <label className="workspace-field">

                                Organization

                                <select
                                    value={organizationId}
                                    onChange={e =>
                                        setOrganizationId(e.target.value)
                                    }
                                    required
                                >

                                    <option value="">
                                        Select organization
                                    </option>

                                    {organizations.map(org => (

                                        <option
                                            key={org._id}
                                            value={org._id}
                                        >
                                            {org.displayName || org.name}
                                        </option>

                                    ))}

                                </select>

                            </label>

                        )}

                        <label className="workspace-field">

                            Story Title

                            <input
                                value={form.title}
                                maxLength={150}
                                required
                                onChange={e =>
                                    updateField("title", e.target.value)
                                }
                            />

                        </label>

                        <div className="workspace-form-grid">

                            <label className="workspace-field">

                                Category

                                <input
                                    value={form.category}
                                    placeholder="Food Security, Housing..."
                                    maxLength={100}
                                    onChange={e =>
                                        updateField("category", e.target.value)
                                    }
                                />

                            </label>

                            <label className="workspace-field">

                                Impact Date

                                <input
                                    type="date"
                                    value={form.impactDate}
                                    required
                                    onChange={e =>
                                        updateField("impactDate", e.target.value)
                                    }
                                />

                            </label>

                        </div>

                        <label className="workspace-field">

                            Story Description

                            <textarea
                                rows={7}
                                value={form.content}
                                maxLength={10000}
                                required
                                onChange={e =>
                                    updateField("content", e.target.value)
                                }
                            />

                        </label>

                        <label className="workspace-field">

                            Outcome / Impact

                            <textarea
                                rows={4}
                                value={form.outcome}
                                maxLength={3000}
                                onChange={e =>
                                    updateField("outcome", e.target.value)
                                }
                            />

                        </label>

                        <div className="workspace-actions">

                            <button
                                className="workspace-button"
                                disabled={loading}
                            >
                                {loading ? "Saving..." : "Save Story"}
                            </button>

                            <button
                                type="button"
                                className="workspace-button secondary"
                                onClick={() => setShowForm(false)}
                            >
                                Cancel
                            </button>

                        </div>

                    </form>

                </section>

            )}

            {/* STORY FILTERS */}

            <section className="workspace-panel">

                <div className="workspace-form-grid">

                    <label className="workspace-field">

                        Search Stories

                        <input
                            value={search}
                            placeholder="Search by title or category..."
                            onChange={e => setSearch(e.target.value)}
                        />

                    </label>

                    <label className="workspace-field">

                        Status

                        <select
                            value={statusFilter}
                            onChange={e => setStatusFilter(e.target.value)}
                        >
                            <option value="all">All Stories</option>
                            <option value="published">Published</option>
                            <option value="draft">Draft</option>
                            <option value="archived">Archived</option>
                        </select>

                    </label>

                </div>

            </section>

            {/* STORY LIBRARY */}

            <div className="workspace-story-grid">

                {filteredStories.map(story => {

                    const authorId =
                        story.createdBy?._id || story.createdBy;

                    const canEdit = canManage || (
                        canCreate &&
                        authorId === user._id &&
                        story.status === "draft"
                    );

                    return (

                        <article
                            className="workspace-story-card"
                            key={story._id}
                        >

                            <div className="workspace-story-heading">

                                <BookOpen size={22} />

                                <span className={`story-status ${story.status}`}>
                                    {story.status}
                                </span>

                            </div>

                            <small>{story.category}</small>

                            <h2>{story.title}</h2>

                            <p>{story.content}</p>

                            {story.outcome && (

                                <div className="workspace-story-outcome">

                                    <strong>Outcome</strong>

                                    <p>{story.outcome}</p>

                                </div>

                            )}

                            <small>
                                {story.organization?.displayName ||
                                 story.organization?.name}
                                {" · "}
                                {new Date(story.impactDate)
                                    .toLocaleDateString()}
                            </small>

                            <div className="workspace-actions">

                                {canEdit && (

                                    <button
                                        className="workspace-button secondary"
                                        onClick={() => editStory(story)}
                                    >
                                        <Pencil size={15} />
                                        Edit
                                    </button>

                                )}

                                {canManage && story.status === "draft" && (

                                    <button
                                        className="workspace-button"
                                        onClick={() =>
                                            changeStatus(story, "published")
                                        }
                                    >
                                        Publish
                                    </button>

                                )}

                                {canManage && story.status !== "archived" && (

                                    <button
                                        className="workspace-button secondary"
                                        onClick={() =>
                                            changeStatus(story, "archived")
                                        }
                                    >
                                        Archive
                                    </button>

                                )}

                                {canManage && story.status === "archived" && (

                                    <button
                                        className="workspace-button secondary"
                                        onClick={() =>
                                            changeStatus(story, "draft")
                                        }
                                    >
                                        Restore Draft
                                    </button>

                                )}

                            </div>

                        </article>
                    );
                })}

            </div>

            {!filteredStories.length && (

                <div className="workspace-empty">

                    <BookOpen size={32} />

                    <p>No impact stories found.</p>

                </div>

            )}

        </div>
    );
}

export default ImpactStories;