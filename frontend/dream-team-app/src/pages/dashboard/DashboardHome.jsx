import { useState, useEffect, useRef } from "react";
import { FileSpreadsheet, X } from "lucide-react";
import { upload, get } from "../../api";
import Loading from "../../components/Loading";
import ErrorMessage from "../../components/ErrorMessage";
import Button from "../../components/Button";
import "../../styles/Workspace.css";

// Columns the backend requires (see backend/routes/dataRoutes.js).
// Keep this list in sync with the backend if it changes.
const REQUIRED_COLUMNS = [
  "organization_ID", "term_code", "activity_date", "unit_code",
  "activity_type", "event_name", "quantity", "level", "class_standing",
  "enrollment_status", "race", "gender", "pell_eligible", "first_gen",
  "transfer", "housing", "college",
];

const MAX_SIZE_MB = 5; // the backend rejects bigger files

// File types the form lets users pick. NOTE: the backend currently only
// accepts .csv, so Excel files will be sent but rejected with a message.
// Remove ".xlsx" and ".xls" here if you want the browser to block them instead.
const ALLOWED_EXTENSIONS = [".csv", ".xlsx", ".xls"];

function DashboardHome({ embedded = false }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [missingColumns, setMissingColumns] = useState([]);
  const [success, setSuccess] = useState("");

  // Changing this key makes React rebuild the file input, which clears it.
  const [inputKey, setInputKey] = useState(0);
  const fileInputRef = useRef(null);

  //upload history
  const [uploadHistory, setUploadHistory] = useState([]);

  async function loadUploadHistory() {

    try {

        const result = await get("/data/uploads");

        setUploadHistory(result.uploads);

    }

    catch (err) {

        console.log("Error loading upload history:", err);
    }
  }

  //load upload history when the page opens
  useEffect(() => {

    loadUploadHistory();

  }, []);

  function handleFileChange(e) {
    setFile(e.target.files[0] || null);
    setError("");
    setMissingColumns([]);
    setSuccess("");
  }

  // Clear the selected file so another one (or the same one, fixed) can be chosen
  function removeFile() {
    setFile(null);
    setError("");
    setMissingColumns([]);
    setSuccess("");
    setInputKey((k) => k + 1);
    requestAnimationFrame(() => fileInputRef.current?.focus());
  }

  async function handleSubmit(e) {
    e.preventDefault();

    // Quick checks in the browser, before sending anything.
    if (!file) {
      setError("Please choose a file first.");
      return;
    }
    const name = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => name.endsWith(ext))) {
      setError("Please choose a CSV or Excel file (.csv, .xlsx, .xls).");
      return;
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setError(`File is too large (max ${MAX_SIZE_MB} MB).`);
      return;
    }

    setLoading(true);
    setError("");
    setMissingColumns([]);
    setSuccess("");

    try {
      // The backend reads the file from a form field named "file".
      const formData = new FormData();
      formData.append("file", file);

      const result = await upload("/data/upload", formData);

      setSuccess(`${result.message}: ${result.recordsSaved} records saved from ${result.fileName}.`);
      await loadUploadHistory();
      
      window.dispatchEvent(
          new Event("workspace-action-completed")
      );
      setFile(null);
      setInputKey((k) => k + 1); // clear the file picker
    } catch (err) {
      setError(err.message);
      setMissingColumns(err.data?.missingColumns || []);
    } finally {
      setLoading(false); // runs whether it worked or failed
    }
  }

  return (
    <div>
      {!embedded && <h1>Uploads</h1>}

      <h2>Upload data</h2>
      <form className="upload-form" onSubmit={handleSubmit}>
        <input
          key={inputKey}
          ref={fileInputRef}
          type="file"
          accept={ALLOWED_EXTENSIONS.join(",")}
          onChange={handleFileChange}
          disabled={loading}
        />

        {file && (
          <div className="workspace-file">
            <FileSpreadsheet size={22} />
            <div>
              <strong>{file.name}</strong>
              <p>{(file.size / 1024).toFixed(1)} KB</p>
            </div>
            <button
              type="button"
              className="workspace-file-remove"
              onClick={removeFile}
              disabled={loading}
              aria-label={`Remove ${file.name}`}
              title="Remove file"
            >
              <X size={18} />
            </button>
          </div>
        )}

        <Button type="submit" disabled={loading}>
          Upload
        </Button>

        {loading && <Loading message="Uploading..." />}

        <ErrorMessage message={error} />

        {missingColumns.length > 0 && (
          <div className="error-message">
            Missing columns: {missingColumns.join(", ")}
          </div>
        )}

        {success && <div className="success-message">{success}</div>}
      </form>

      {/* History table */}
      <h2 style={{ marginTop: "40px" }}>Recent Uploads</h2>

      {uploadHistory.length === 0 ? (

          <p>No files have been uploaded yet.</p>

      ) : (

          <div style={{ overflowX: "auto" }}>

              <table style={{ width: "100%", borderCollapse: "collapse" }}>

                  <thead>
                      <tr>
                          <th style={uploadCellStyle}>File</th>
                          <th style={uploadCellStyle}>Type</th>
                          <th style={uploadCellStyle}>Records</th>
                          <th style={uploadCellStyle}>Size</th>
                          <th style={uploadCellStyle}>Uploaded By</th>
                          <th style={uploadCellStyle}>Date</th>
                      </tr>
                  </thead>

                  <tbody>

                      {uploadHistory.map((item) => (

                          <tr key={item._id}>

                              <td style={uploadCellStyle}>
                                  {item.fileName}
                              </td>

                              <td style={uploadCellStyle}>
                                  {item.fileType.toUpperCase()}
                              </td>

                              <td style={uploadCellStyle}>
                                  {item.recordsUploaded}
                              </td>

                              <td style={uploadCellStyle}>
                                  {(item.fileSize / 1024).toFixed(1)} KB
                              </td>

                              <td style={uploadCellStyle}>
                                  {item.uploadedBy?.email || "Unknown"}
                              </td>

                              <td style={uploadCellStyle}>
                                  {new Date(item.createdAt).toLocaleString()}
                              </td>

                          </tr>

                      ))}

                  </tbody>

              </table>

          </div>

      )}

      <details className="upload-help">
        <summary>Which columns does my CSV need?</summary>
        <p>{REQUIRED_COLUMNS.join(", ")}</p>
      </details>
    </div>
  );
}

const uploadCellStyle = {
    border: "1px solid #ddd",
    padding: "10px",
    textAlign: "left"
};

export default DashboardHome;
