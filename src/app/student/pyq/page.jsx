"use client";

import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, LoadingState, EmptyState, PillSelect } from "@/components/ui";

export default function StudentPyqPage() {
  const [papers, setPapers] = useState([]);
  const [yearFilter, setYearFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = createClient();
    supabase.from("previous_year_papers").select("*, subjects(name)").order("exam_year", { ascending: false }).then(({ data }) => {
      setPapers(data ?? []);
      setLoading(false);
    });
  }, []);

  const years = Array.from(new Set(papers.map((p) => String(p.exam_year))));
  const filtered = papers.filter((p) => yearFilter === "all" || String(p.exam_year) === yearFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Previous Year Question Papers"
        description="Download MPSC Rajyaseva & Combine previous year papers and answer keys"
        actions={
          <PillSelect value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
            <option value="all">All Years</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </PillSelect>
        }
      />

      {loading ? <LoadingState /> : filtered.length === 0 ? <EmptyState title="No previous year papers uploaded yet" /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Exam</th>
                <th className="px-4 py-3">Year</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Paper</th>
                <th className="px-4 py-3 text-right">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-semibold">{p.exam_name}</td>
                  <td className="px-4 py-3">{p.exam_year}</td>
                  <td className="px-4 py-3">{p.subjects?.name ?? "General"}</td>
                  <td className="px-4 py-3">{p.paper_number ?? "—"}</td>
                  <td className="px-4 py-3 text-right">
                    <a href={p.file_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 hover:bg-indigo-100">
                      <Download className="h-3 w-3" /> Paper
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
