"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, Bookmark, CheckCircle2, FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader, LoadingState, EmptyState, PillSelect } from "@/components/ui";

export default function StudentStudyMaterialsPage() {
  const { ctx } = useStudentContext();
  const [materials, setMaterials] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [bookmarks, setBookmarks] = useState([]);
  const [completed, setCompleted] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!ctx?.branchId) return;
    setLoading(true);
    const supabase = createClient();
    const [mRes, sRes] = await Promise.all([
      supabase.from("study_materials").select("*, subjects(name)").is("deleted_at", null).or(`branch_id.is.null,branch_id.eq.${ctx.branchId}`).order("created_at", { ascending: false }),
      supabase.from("subjects").select("id, name").order("name"),
    ]);
    setMaterials(mRes.data ?? []);
    setSubjects(sRes.data ?? []);
    setBookmarks(JSON.parse(localStorage.getItem(`bm_${ctx.studentId}`) || "[]"));
    setCompleted(JSON.parse(localStorage.getItem(`cmp_${ctx.studentId}`) || "[]"));
    setLoading(false);
  }, [ctx]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleBookmark = (id) => {
    const next = bookmarks.includes(id) ? bookmarks.filter((x) => x !== id) : [...bookmarks, id];
    setBookmarks(next);
    localStorage.setItem(`bm_${ctx.studentId}`, JSON.stringify(next));
  };

  const toggleComplete = (id) => {
    const next = completed.includes(id) ? completed.filter((x) => x !== id) : [...completed, id];
    setCompleted(next);
    localStorage.setItem(`cmp_${ctx.studentId}`, JSON.stringify(next));
  };

  const filtered = materials.filter((m) => {
    const matchQ = (m.title ?? "").toLowerCase().includes(search.toLowerCase());
    const matchS = subjectFilter === "all" || m.subject_id === subjectFilter;
    return matchQ && matchS;
  });

  return (
    <div className="space-y-6">
      <PageHeader title="MPSC Study Materials" description="Access subject-wise notes, PDFs, mindmaps, and lectures" />

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row">
        <div className="flex flex-1 items-center gap-2">
          <Search className="h-4 w-4 text-slate-400" />
          <input placeholder="Search materials..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full text-sm focus:outline-none" />
        </div>
        <PillSelect value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs">
          <option value="all">All Subjects</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </PillSelect>
      </div>

      {loading ? <LoadingState /> : filtered.length === 0 ? <EmptyState title="No study materials available yet" /> : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((m) => {
            const isBm = bookmarks.includes(m.id);
            const isCmp = completed.includes(m.id);
            return (
              <div key={m.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-indigo-600">
                    <span className="flex items-center gap-1"><FileText className="h-3.5 w-3.5" /> {m.subjects?.name} · {m.material_type.toUpperCase()}</span>
                    <div className="flex gap-1.5">
                      <button onClick={() => toggleBookmark(m.id)} className={isBm ? "text-amber-500" : "text-slate-300"} title="Bookmark">
                        <Bookmark className="h-4 w-4 fill-current" />
                      </button>
                      <button onClick={() => toggleComplete(m.id)} className={isCmp ? "text-emerald-600" : "text-slate-300"} title="Mark Completed">
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-slate-900">{m.title}</h3>
                </div>
                <a href={m.file_url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-xs font-semibold text-indigo-600 hover:underline">
                  Open / Download Material →
                </a>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
