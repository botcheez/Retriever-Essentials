//UPDATED 11/28/26 @ 6:30
import mongoose from "mongoose";

const uploadSchema = new mongoose.Schema({

    // Organization that owns the uploaded dataset
    organization: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Organization",
        required: true
    },

    // User responsible for uploading the dataset
    uploadedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    fileName: {
        type: String,
        required: true,
        trim: true
    },

    fileType: {
        type: String,
        required: true,
        enum: ["csv", "xlsx"]
    },

    fileSize: {
        type: Number,
        required: true
    },

    recordsUploaded: {
        type: Number,
        required: true,
        default: 0
    },

    // Determines which data structure this dataset uses
    schemaType: {
        type: String,
        enum: ["standard", "custom"],
        default: "standard"
    },

    // Dynamic column definitions for this dataset
    columns: [
        {
            _id: false,

            key: {
                type: String,
                required: true
            },

            label: {
                type: String,
                required: true,
                maxlength: 150
            },

            dataType: {
                type: String,
                enum: [
                    "string",
                    "number",
                    "date",
                    "boolean"
                ],
                required: true
            },

            required: {
                type: Boolean,
                default: false
            }
        }
    ],

    // Optional reusable dataset template
    template: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "DatasetTemplate",
        default: null
    },

    // Dataset management information
    displayName: {
        type: String,
        trim: true,
        default: "",
        maxlength: 150
    },

    description: {
        type: String,
        trim: true,
        default: "",
        maxlength: 1000
    },

    // Used to detect duplicate file uploads
    fileHash: {
        type: String,
        default: null
    },

    // Distinguishes new datasets from historical uploads
    linkedRecords: {
        type: Boolean,
        default: false
    },

    // Earliest and latest date in the dataset, used to warn about overlaps
    dateColumn: {
        type: String,
        default: ""
    },

    dateRangeStart: {
        type: Date,
        default: null
    },

    dateRangeEnd: {
        type: Date,
        default: null
    }

}, {
    timestamps: true
});

// Indexes for dataset retrieval and duplicate detection
uploadSchema.index({ organization: 1, createdAt: -1 });

uploadSchema.index(
    { organization: 1, fileHash: 1 },
    {
        unique: true,
        partialFilterExpression: {
            fileHash: { $type: "string" }
        }
    }
);

export default mongoose.model("Upload", uploadSchema);