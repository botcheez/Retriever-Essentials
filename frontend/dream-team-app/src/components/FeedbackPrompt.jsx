import { useEffect, useState } from "react";
import { Star, X, MessageSquare } from "lucide-react";

import { useLocation } from "react-router-dom";
import { get, post } from "../api";

import "../styles/Workspace.css";

function FeedbackPrompt() {

    const location = useLocation();

    const [prompt, setPrompt] = useState(null);
    const [rating, setRating] = useState(0);
    const [category, setCategory] = useState("General");
    const [comment, setComment] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    // Check when navigating and after successful workspace actions.
    useEffect(() => {

        let cancelled = false;

        async function checkFeedback() {

            try {

                const result = await get("/feedback/prompt");

                if (!cancelled && result.due) {

                    setPrompt(previous => previous || result);
                }

            }
            catch (error) {

                console.error("Feedback check failed:", error);
            }
        }

        checkFeedback();

        window.addEventListener(
            "workspace-action-completed",
            checkFeedback
        );

        return () => {

            cancelled = true;

            window.removeEventListener(
                "workspace-action-completed",
                checkFeedback
            );
        };

    }, [location.pathname]);

    function resetPrompt() {

        setPrompt(null);
        setRating(0);
        setCategory("General");
        setComment("");
        setError("");
    }

    async function dismissPrompt() {

        try {

            setLoading(true);

            await post("/feedback/dismiss", {
                source: prompt.source
            });

            resetPrompt();

        }
        catch (error) {

            setError(error.message);

        }
        finally {

            setLoading(false);
        }
    }

    async function submitFeedback(event) {

        event.preventDefault();

        if (!rating) {

            setError("Please select a rating.");
            return;
        }

        try {

            setLoading(true);

            await post("/feedback", {
                source: prompt.source,
                rating,
                category,
                comment
            });

            resetPrompt();

        }
        catch (error) {

            setError(error.message);

        }
        finally {

            setLoading(false);
        }
    }

    if (!prompt) return null;

    return (

        <div className="feedback-overlay">

            <section
                className="feedback-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="feedback-title"
            >

                <div className="workspace-header">

                    <MessageSquare size={26} />

                    <button
                        className="workspace-icon-button"
                        onClick={dismissPrompt}
                        disabled={loading}
                        aria-label="Dismiss feedback"
                    >
                        <X size={22} />
                    </button>

                </div>

                <h2 id="feedback-title">
                    How is your experience?
                </h2>

                <p>

                    {prompt.source === "upload"
                        ? "You've recently uploaded multiple datasets."
                        : prompt.source === "visit"
                            ? "You've been using the dashboard for a while."
                            : "You've recently created multiple visualizations."}

                    {" "}We would love to hear your feedback.

                </p>

                <form onSubmit={submitFeedback}>

                    <div className="feedback-stars">

                        {[1, 2, 3, 4, 5].map(value => (

                            <button
                                type="button"
                                key={value}
                                onClick={() => setRating(value)}
                                aria-label={`Rate ${value} out of 5`}
                                aria-pressed={value === rating}
                            >

                                <Star
                                    size={32}
                                    fill={value <= rating
                                        ? "#fdb515"
                                        : "none"}
                                    color={value <= rating
                                        ? "#b8860b"
                                        : "#94a3b8"}
                                />

                            </button>

                        ))}

                    </div>

                    <label className="workspace-field">

                        Category

                        <select
                            value={category}
                            onChange={e => setCategory(e.target.value)}
                        >

                            {[
                                "General",
                                "Usability",
                                "Performance",
                                "Bug",
                                "Feature Request"
                            ].map(item => (

                                <option key={item}>{item}</option>

                            ))}

                        </select>

                    </label>

                    <label className="workspace-field">

                        Additional Feedback

                        <textarea
                            rows={4}
                            maxLength={3000}
                            value={comment}
                            placeholder="What could we improve?"
                            onChange={e => setComment(e.target.value)}
                        />

                    </label>

                    {error && (

                        <div className="workspace-alert error">
                            {error}
                        </div>

                    )}

                    <div className="workspace-actions">

                        <button
                            className="workspace-button"
                            disabled={!rating || loading}
                        >
                            Submit Feedback
                        </button>

                        <button
                            type="button"
                            className="workspace-button secondary"
                            disabled={loading}
                            onClick={dismissPrompt}
                        >
                            Not Now
                        </button>

                    </div>

                </form>

            </section>

        </div>
    );
}

export default FeedbackPrompt;