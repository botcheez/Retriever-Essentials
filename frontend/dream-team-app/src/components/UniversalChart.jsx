import {
    ResponsiveContainer,
    BarChart,
    Bar,
    LineChart,
    Line,
    AreaChart,
    Area,
    PieChart,
    Pie,
    ScatterChart,
    Scatter,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    Legend,
    Cell
} from "recharts";

const COLORS = [
    "#fdb515",
    "#334155",
    "#3b82f6",
    "#10b981",
    "#f97316",
    "#8b5cf6",
    "#ec4899",
    "#64748b"
];

// ============================================
// CHART DATA PROCESSING
// ============================================

export function buildChartData(records, config) {

    const {
        chartType,
        xAxis,
        yAxis,
        aggregation
    } = config;

    // Scatter plots display individual numeric observations
    if (chartType === "scatter") {

        return records
            .filter(record =>
                typeof record[xAxis] === "number" &&
                typeof record[yAxis] === "number"
            )
            .map(record => ({
                x: record[xAxis],
                y: record[yAxis]
            }));
    }

    // Histograms group numeric values into intervals
    if (chartType === "histogram") {

        const values = records
            .map(record => record[xAxis])
            .filter(value =>
                typeof value === "number" &&
                Number.isFinite(value)
            );

        if (!values.length) {
            return [];
        }

        const minimum = Math.min(...values);
        const maximum = Math.max(...values);

        const binCount = Math.min(
            10,
            Math.ceil(Math.sqrt(values.length))
        );

        const width = (maximum - minimum) / binCount || 1;

        const bins = Array.from(
            { length: binCount },
            (_, index) => ({
                name: `${(minimum + index * width).toFixed(1)} – ${(minimum + (index + 1) * width).toFixed(1)}`,
                value: 0
            })
        );

        values.forEach(value => {

            const index = Math.min(
                binCount - 1,
                Math.floor((value - minimum) / width)
            );

            bins[index].value++;
        });

        return bins;
    }

    // Group records by the selected X-axis field
    const groups = new Map();

    records.forEach(record => {

        const rawLabel = record[xAxis];

        if (rawLabel === null || rawLabel === undefined) {
            return;
        }

        const label = String(rawLabel);

        if (!groups.has(label)) {

            groups.set(label, {
                count: 0,
                sum: 0,
                numericCount: 0
            });
        }

        const group = groups.get(label);

        group.count++;

        const value = record[yAxis];

        if (
            typeof value === "number" &&
            Number.isFinite(value)
        ) {

            group.sum += value;
            group.numericCount++;
        }
    });

    const result = Array.from(
        groups,
        ([name, group]) => ({

            name,

            value: aggregation === "count"
                ? group.count
                : aggregation === "average"
                    ? group.numericCount
                        ? group.sum / group.numericCount
                        : null
                    : group.numericCount
                        ? group.sum
                        : null
        })
    );

    return result.sort(
        (a, b) => a.name.localeCompare(
            b.name,
            undefined,
            { numeric: true }
        )
    );
}

// ============================================
// UNIVERSAL CHART COMPONENT
// ============================================

function UniversalChart({
    records = [],
    config,
    height = 340
}) {

    const data = buildChartData(records, config);

    const color = config.color || "#fdb515";

    const chartProps = {
        data,
        margin: {
            top: 15,
            right: 20,
            bottom: 25,
            left: 10
        }
    };

    if (!data.length) {

        return (
            <div className="workspace-empty">
                No compatible data available for this chart.
            </div>
        );
    }

    if (
        ["pie", "donut"].includes(config.chartType) &&
        (
            data.some(item => item.value < 0) ||
            !data.some(item => item.value > 0)
        )
    ) {

        return (
            <div className="workspace-empty">
                Pie and donut charts require nonnegative
                values with a positive total.
            </div>
        );
    }

    const axes = (

        <>

            {config.showGrid !== false && (
                <CartesianGrid strokeDasharray="3 3" />
            )}

            <XAxis
                dataKey="name"
                tick={{ fontSize: 11 }}
                label={{
                    value: config.xAxisLabel || "",
                    position: "insideBottom",
                    offset: -15
                }}
            />

            <YAxis
                tick={{ fontSize: 11 }}
                label={{
                    value: config.yAxisLabel || "",
                    angle: -90,
                    position: "insideLeft"
                }}
            />

            <Tooltip />

            {config.showLegend !== false && <Legend />}

        </>
    );

    let chart;

    switch (config.chartType) {

        case "line":

            chart = (
                <LineChart {...chartProps}>
                    {axes}
                    <Line
                        type="monotone"
                        dataKey="value"
                        name={config.yAxisLabel || config.aggregation}
                        stroke={color}
                        strokeWidth={3}
                    />
                </LineChart>
            );

            break;

        case "area":

            chart = (
                <AreaChart {...chartProps}>
                    {axes}
                    <Area
                        type="monotone"
                        dataKey="value"
                        name={config.yAxisLabel || config.aggregation}
                        stroke={color}
                        fill={color}
                        fillOpacity={0.25}
                    />
                </AreaChart>
            );

            break;

        case "pie":
        case "donut":

            chart = (
                <PieChart>
                    <Pie
                        data={data}
                        dataKey="value"
                        nameKey="name"
                        outerRadius="75%"
                        innerRadius={
                            config.chartType === "donut"
                                ? "45%"
                                : 0
                        }
                    >

                        {data.map((entry, index) => (
                            <Cell
                                key={entry.name}
                                fill={index === 0
                                    ? color
                                    : COLORS[index % COLORS.length]}
                            />
                        ))}

                    </Pie>

                    <Tooltip />

                    {config.showLegend !== false && <Legend />}

                </PieChart>
            );

            break;

        case "scatter":

            chart = (
                <ScatterChart>
                    {config.showGrid !== false && (
                        <CartesianGrid strokeDasharray="3 3" />
                    )}

                    <XAxis
                        type="number"
                        dataKey="x"
                        name={config.xAxisLabel || "X"}
                    />

                    <YAxis
                        type="number"
                        dataKey="y"
                        name={config.yAxisLabel || "Y"}
                    />

                    <Tooltip />

                    <Scatter data={data} fill={color} />

                </ScatterChart>
            );

            break;

        default:

            chart = (
                <BarChart {...chartProps}>
                    {axes}
                    <Bar
                        dataKey="value"
                        name={
                            config.chartType === "histogram"
                                ? "Frequency"
                                : config.yAxisLabel || config.aggregation
                        }
                        fill={color}
                        radius={[5, 5, 0, 0]}
                    />
                </BarChart>
            );
    }

    return (

        <ResponsiveContainer width="100%" height={height}>
            {chart}
        </ResponsiveContainer>
    );
}

export default UniversalChart;