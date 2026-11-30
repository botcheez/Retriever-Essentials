import mongoose, {mongo, Mongoose} from "mongoose";
import Organization from "./Organization.js";

const dataSchema = new mongoose.Schema({
    organization: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Organization",
        required: true,
    },

    // Connect each record to the dataset it was uploaded with.
    // Older records may not have an associated upload.
    uploadId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Upload",
        default: null,
        index: true,
    },

    uploadedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },

    fileName: {
        type: String,
        required: true,
        trim: true,
    },

    fileType: {
        type: String,
        required: true,
        enum: ["csv", "xlsx"],
    },

    // Determines whether this record uses the original basic needs
    // data structure or a custom organization-specific structure.
    schemaType: {
        type: String,
        enum: ["standard", "custom"],
        default: "standard",
    },

    // Dynamic values for organization-specific datasets.
    // Column identifiers and data types are defined in the Upload model.
    values: {
        type: mongoose.Schema.Types.Mixed,
        default: undefined,
    },

    //term & year that the activity or code is happening
    term_code: {
        type: String,
        required: function () {
            return this.schemaType !== "custom";
        },
        trim: true,
    },

    activity_date: {
        type: Date,
        required: function () {
            return this.schemaType !== "custom";
        },
    },

    unit_code: {
        type: String,
        required: function () {
            return this.schemaType !== "custom";
        },
        trim: true,
    },

    activity_type: {
        type: String,
        required: function () {
            return this.schemaType !== "custom";
        },
        trim: true,
    },

    event_name: {
        type: String,
        required: function () {
            return this.schemaType !== "custom";
        },
        trim: true,
    },

    quantity: {
        type: Number,
        default: 0,
        min: 0,
    },

    //student academic level
    level: {
        type: String,
        trim: true,
    },

    //student class standing
    class_standing: {
        type: String,
        trim: true,
    },

    enrollment_status: {
        type: String,
        trim: true,
    },

    race: {
        type: String,
        trim: true,
    },

    gender: {
        type: String,
        trim: true,
    },

    pell_eligible: {
        type: Boolean,
        default: false,
    },

    //is this a first generation student
    first_gen: {
        type: Boolean,
        default: false,
    },

    //is this a transfer student
    transfer_student: {
        type: Boolean,
        default: false,
    },

    //housing status of the student
    housing: {
        type: String,
        trim: true,
    },

    //college the student is attending
    college: {
        type: String,
        trim: true,
    },
}, {timestamps: true},);

// Indexes for dataset retrieval and dashboard filtering
dataSchema.index({ organization: 1, activity_date: 1 });
dataSchema.index({ organization: 1, uploadId: 1 });

const Data = mongoose.model("Data", dataSchema);

export default Data;
