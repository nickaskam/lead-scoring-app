"use client";
import { useMemo } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from "recharts";

type Props = {
  baselineCAC: number;              // e.g., LinkedIn Paid CAC
  sensitivityPer10Pct?: number;     // default: +5% CAC per +10% spend
  points?: number[];                // % spend-change x-axis points
  title?: string;
};

function SpendCACChart({
  baselineCAC,
  sensitivityPer10Pct = 0.05,
  points = [-20, -10, 0, 10, 20, 30],
  title = "Spend vs CAC Sensitivity (LinkedIn Paid)"
}: Props) {
  // slope: per 1% spend change
  const slope = sensitivityPer10Pct / 10;

  const data = useMemo(
    () =>
      points.map((p) => ({
        spendChange: p,
        cac: Math.round(baselineCAC * (1 + slope * p))
      })),
    [baselineCAC, slope, points]
  );

  return (
    <div className="mt-10 bg-white rounded-xl shadow p-4">
      <h3 className="text-lg font-semibold mb-2">{title}</h3>
      <p className="text-sm text-gray-600 mb-3">
        Each +10% increase in spend increases CAC by ~{Math.round(sensitivityPer10Pct * 100)}%.
      </p>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis
            dataKey="spendChange"
            tickFormatter={(v) => `${v}%`}
            label={{ value: "Spend Change (%)", position: "insideBottom", offset: -5 }}
          />
          <YAxis label={{ value: "CAC ($)", angle: -90, position: "insideLeft" }} />
          <Tooltip
            formatter={(value) => [`$${value as number}`, "CAC"]}
            labelFormatter={(label) => `Spend Change: ${label}%`}
          />
          <Line type="monotone" dataKey="cac" stroke="#2563eb" strokeWidth={2} dot />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export default SpendCACChart;
