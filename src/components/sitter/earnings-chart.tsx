import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip, Cell } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp } from "lucide-react";

interface EarningsChartProps {
  data?: { day: string; amount: number }[];
}

export function EarningsChart({ data }: EarningsChartProps) {
  const hasData = data && data.length > 0;

  const average = hasData
    ? data.reduce((sum, d) => sum + d.amount, 0) / data.length
    : 0;

  return (
    <Card className="rounded-2xl border border-pp-border shadow-sm">
      <CardHeader>
        <CardTitle className="text-base font-medium">Ganancias de la semana</CardTitle>
      </CardHeader>
      <CardContent>
        {!hasData ? (
          <div className="h-[200px] flex flex-col items-center justify-center text-pp-muted">
            <TrendingUp className="h-8 w-8 mb-2 opacity-30" />
            <p className="text-sm">Sin datos esta semana</p>
          </div>
        ) : (
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data}>
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "#64748B" }}
                />
                <YAxis hide />
                <Tooltip
                  cursor={{ fill: "rgba(0,0,0,0.05)" }}
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      return (
                        <div className="bg-white border border-pp-border rounded-xl p-2 shadow-sm text-xs font-bold">
                          ${payload[0].value}
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                  {data.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.amount > average ? "#006B54" : "#CFF5E7"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
