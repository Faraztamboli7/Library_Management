"use client";

import React, { useEffect, useState } from "react";
import { TrendingUp, Award, Target } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader, StatusBadge, LoadingState } from "@/components/ui";
import DashboardKpiCard from "@/components/DashboardKpiCard";

export default function StudentPerformancePage() {
  const { ctx } = useStudentContext();
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ctx?.studentId) return;
    const supabase = createClient();
    supabase
      .from("test_attempts")
      .select("*, tests(title, subjects(name))")
      .eq("student_id", ctx.studentId)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setAttempts(data ?? []);
        setLoading(false);
      });
  }, [ctx]);

  const evaluated = attempts.filter((a) => a.status === "evaluated");
  const avgPct = evaluated.length > 0 ? (evaluated.reduce((s, a) => s + Number(a.percentage ?? 0), 0) / evaluated.length).toFixed(1) : "0";
  const bestScore = evaluated.length > 0 ? Math.max(...evaluated.map((a) => Number(a.total_score ?? 0))) : 0;

  const chartData = evaluated.slice(0, 8).reverse().map((a) => ({
    name: (a.tests?.title ?? "Test").slice(0, 14),
    pct: Number(a.percentage ?? 0),
  }));

  return (
    <div className="space-y-6">
      <PageHeader title="My Exam Performance" description="Track mock test scores, accuracy, and subject-wise progress" />

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardKpiCard title="Tests Attempted" value={attempts.length} subtitle="Mock tests started" icon={Target} tone="teal" />
        <DashboardKpiCard title="Average Accuracy" value={`${avgPct}%`} subtitle="Across evaluated tests" icon={TrendingUp} tone="mint" />
        <DashboardKpiCard title="Best Score" value={bestScore} subtitle="Highest score recorded" icon={Award} tone="amber" />
      </div>

      {loading ? <LoadingState /> : (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-4 text-sm font-bold text-slate-900">Score Trend (%)</h2>
            <div className="h-56">
              {chartData.length === 0 ? (
                <div className="flex h-full items-center justify-center text-xs text-slate-400">Attempt mock tests to see your performance chart.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} domain={[0, 100]} />
                    <Tooltip />
                    <Bar dataKey="pct" name="Score %" fill="#005F5B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Test</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Correct / Wrong</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-semibold">{a.tests?.title}</td>
                    <td className="px-4 py-3">{a.tests?.subjects?.name ?? "General"}</td>
                    <td className="px-4 py-3 font-bold text-indigo-700">{a.total_score ?? 0} ({a.percentage ?? 0}%)</td>
                    <td className="px-4 py-3">{a.correct_count ?? 0} / {a.wrong_count ?? 0}</td>
                    <td className="px-4 py-3"><StatusBadge status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
