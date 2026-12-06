import mongoose from "mongoose";

// Reusable data structures for individual organizations
const datasetTemplateSchema = new mongoose.Schema({

    organization: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Organization",
        required: true
    },

    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 150
    },

    description: {
        type: String,
        trim: true,
        default: "",
        maxlength: 1000
    },

    // Expected spreadsheet columns and validation rules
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

    active: {
        type: Boolean,
        default: true
    }

}, {
    timestamps: true
});

// Prevent duplicate template names within an organization
datasetTemplateSchema.index(
    { organization: 1, name: 1 },
    { unique: true }
);

export default mongoose.model(
    "DatasetTemplate",
    datasetTemplateSchema
);