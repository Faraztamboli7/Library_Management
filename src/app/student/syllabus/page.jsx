"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckSquare, Square } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader, LoadingState, EmptyState } from "@/components/ui";

export default function StudentSyllabusPage() {
  const { ctx } = useStudentContext();
  const [syllabus, setSyllabus] = useState([]);
  const [stageFilter, setStageFilter] = useState("all");
  const [doneTopics, setDoneTopics] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!ctx?.studentId) return;
    setLoading(true);
    const supabase = createClient();
    const { data } = await supabase.from("syllabus").select("*, subjects(name), syllabus_topics(*)").eq("is_active", true).order("created_at");
    setSyllabus(data ?? []);
    setDoneTopics(JSON.parse(localStorage.getItem(`syl_${ctx.studentId}`) || "[]"));
    setLoading(false);
  }, [ctx]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleTopic = (id) => {
    const next = doneTopics.includes(id) ? doneTopics.filter((x) => x !== id) : [...doneTopics, id];
    setDoneTopics(next);
    localStorage.setItem(`syl_${ctx.studentId}`, JSON.stringify(next));
  };

  const filtered = syllabus.filter((s) => stageFilter === "all" || s.exam_stage === stageFilter);
  const totalTopics = filtered.reduce((sum, s) => sum + (s.syllabus_topics ?? []).length, 0);
  const completedCount = filtered.reduce((sum, s) => sum + (s.syllabus_topics ?? []).filter((t) => doneTopics.includes(t.id)).length, 0);
  const pct = totalTopics > 0 ? Math.round((completedCount / totalTopics) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="MPSC Prelims & Mains Syllabus"
        description="Track your topic-by-topic preparation progress"
        actions={
          <div className="flex rounded-lg border border-slate-200 bg-white p-1">
            {["all", "Prelims", "Mains"].map((st) => (
              <button key={st} onClick={() => setStageFilter(st)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${stageFilter === st ? "bg-indigo-600 text-white" : "text-slate-600"}`}>
                {st === "all" ? "All Stages" : st}
              </button>
            ))}
          </div>
        }
      />

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex justify-between text-xs font-semibold mb-1.5">
          <span>Overall Syllabus Completion</span>
          <span>{completedCount} / {totalTopics} Topics ({pct}%)</span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-slate-100">
          <div className="h-2.5 rounded-full bg-indigo-600 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {loading ? <LoadingState /> : filtered.length === 0 ? <EmptyState title="No syllabus configured yet" /> : (
        <div className="space-y-4">
          {filtered.map((sy) => (
            <div key={sy.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-semibold text-indigo-600">{sy.subjects?.name} · {sy.exam_stage}</p>
              <h3 className="text-sm font-bold text-slate-900 mb-3">{sy.title}</h3>
              <div className="space-y-2">
                {(sy.syllabus_topics ?? []).map((t) => {
                  const done = doneTopics.includes(t.id);
                  return (
                    <button key={t.id} onClick={() => toggleTopic(t.id)} className="flex w-full items-center gap-2.5 rounded-lg border border-slate-100 p-2.5 text-left text-xs hover:bg-slate-50">
                      {done ? <CheckSquare className="h-4 w-4 text-emerald-600" /> : <Square className="h-4 w-4 text-slate-400" />}
                      <span className={done ? "line-through text-slate-400" : "font-medium text-slate-800"}>{t.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
