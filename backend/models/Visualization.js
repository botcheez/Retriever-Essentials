import mongoose from "mongoose";

// Saved visualization configuration
const visualizationSchema = new mongoose.Schema({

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

    dataset: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Upload",
        default: null
    },

    title: {
        type: String,
        required: true,
        trim: true,
        maxlength: 150
    },

    description: {
        type: String,
        default: "",
        maxlength: 1000
    },

    // Chart appearance
    chartType: {
        type: String,
        enum: [
            "bar",
            "line",
            "pie",
            "donut",
            "area",
            "scatter",
            "histogram"
        ],
        default: "bar"
    },

    color: {
        type: String,
        default: "#fdb515",
        match: /^#[0-9a-fA-F]{6}$/
    },

    // Chart variables and aggregation method
    // Dynamic chart variables selected from the dataset
    xAxis: {
        type: String,
        required: true,
        trim: true,
        maxlength: 150
    },

    yAxis: {
        type: String,
        trim: true,
        default: "",
        maxlength: 150
    },

    aggregation: {
        type: String,
        enum: ["count", "sum", "average"],
        default: "sum"
    },

    // Optional reporting filters
    // Dynamic filters based on the selected dataset
    filters: [
        {
            _id: false,

            field: {
                type: String,
                required: true
            },

            operator: {
                type: String,
                enum: [
                    "equals",
                    "not_equals",
                    "contains",
                    "greater_than",
                    "less_than",
                    "greater_or_equal",
                    "less_or_equal"
                ],
                default: "equals"
            },

            value: {
                type: mongoose.Schema.Types.Mixed
            }
        }
    ],

    // Display this visualization on the dashboard
    pinned: {
        type: Boolean,
        default: false
    },

    // Optional custom axis labels
    xAxisLabel: {
        type: String,
        default: "",
        maxlength: 150
    },

    yAxisLabel: {
        type: String,
        default: "",
        maxlength: 150
    },

    // Visualization display preferences
    showLegend: {
        type: Boolean,
        default: true
    },

    showGrid: {
        type: Boolean,
        default: true
    },

}, {
    timestamps: true
});

visualizationSchema.index({
    organization: 1,
    pinned: 1
});

export default mongoose.model(
    "Visualization",
    visualizationSchema
);