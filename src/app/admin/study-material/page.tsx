"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, FileText, BookMarked } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, Modal, LoadingState, EmptyState } from "@/components/ui";

export default function StudyMaterialPage() {
  const [tab, setTab] = useState<"materials" | "subjects" | "syllabus" | "pyp">("materials");
  const [subjects, setSubjects] = useState<any[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);
  const [syllabusList, setSyllabusList] = useState<any[]>([]);
  const [papers, setPapers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [showSubModal, setShowSubModal] = useState(false);
  const [showMatModal, setShowMatModal] = useState(false);
  const [showSylModal, setShowSylModal] = useState(false);
  const [showPypModal, setShowPypModal] = useState(false);

  const [subForm, setSubForm] = useState({ name: "", exam_category: "Both", description: "" });
  const [matForm, setMatForm] = useState({ subject_id: "", title: "", material_type: "pdf", file_url: "" });
  const [sylForm, setSylForm] = useState({ subject_id: "", title: "", exam_stage: "Prelims", topic_title: "" });
  const [pypForm, setPypForm] = useState({ subject_id: "", exam_name: "MPSC Rajyaseva Prelims", exam_year: "2025", paper_number: "GS-1", file_url: "" });

  const loadData = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const [subRes, matRes, sylRes, pypRes] = await Promise.all([
      supabase.from("subjects").select("*").order("name"),
      supabase.from("study_materials").select("*, subjects(name)").is("deleted_at", null).order("created_at", { ascending: false }),
      supabase.from("syllabus").select("*, subjects(name), syllabus_topics(*)").order("created_at", { ascending: false }),
      supabase.from("previous_year_papers").select("*, subjects(name)").order("exam_year", { ascending: false }),
    ]);
    const subs = subRes.data ?? [];
    setSubjects(subs);
    setMaterials(matRes.data ?? []);
    setSyllabusList(sylRes.data ?? []);
    setPapers(pypRes.data ?? []);
    if (subs.length > 0 && !matForm.subject_id) {
      setMatForm((f) => ({ ...f, subject_id: subs[0].id }));
      setSylForm((f) => ({ ...f, subject_id: subs[0].id }));
      setPypForm((f) => ({ ...f, subject_id: subs[0].id }));
    }
    setLoading(false);
  }, [matForm.subject_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const addSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    await supabase.from("subjects").insert(subForm);
    setShowSubModal(false);
    setSubForm({ name: "", exam_category: "Both", description: "" });
    loadData();
  };

  const addMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    await supabase.from("study_materials").insert(matForm);
    setShowMatModal(false);
    loadData();
  };

  const addSyllabus = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    const { data: syl } = await supabase
      .from("syllabus")
      .insert({ subject_id: sylForm.subject_id, title: sylForm.title, exam_stage: sylForm.exam_stage })
      .select()
      .single();
    if (syl && sylForm.topic_title) {
      await supabase.from("syllabus_topics").insert({ syllabus_id: syl.id, title: sylForm.topic_title });
    }
    setShowSylModal(false);
    loadData();
  };

  const addPyp = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    await supabase.from("previous_year_papers").insert({
      ...pypForm,
      exam_year: Number(pypForm.exam_year),
    });
    setShowPypModal(false);
    loadData();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="MPSC Study Material & Syllabus"
        description="Manage History, Geography, Polity & Economics notes, Prelims/Mains syllabus, and Previous Year Papers"
        actions={
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setShowSubModal(true)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Plus className="h-3.5 w-3.5" /> Subject
            </button>
            <button onClick={() => setShowSylModal(true)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Plus className="h-3.5 w-3.5" /> Syllabus
            </button>
            <button onClick={() => setShowPypModal(true)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Plus className="h-3.5 w-3.5" /> PYQ Paper
            </button>
            <button onClick={() => setShowMatModal(true)} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700">
              <Plus className="h-3.5 w-3.5" /> Upload Material
            </button>
          </div>
        }
      />

      <div className="flex flex-wrap rounded-lg border border-slate-200 bg-white p-1 w-fit">
        {(["materials", "subjects", "syllabus", "pyp"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize ${tab === t ? "bg-blue-600 text-white" : "text-slate-600"}`}>
            {t === "pyp" ? "Previous Year Papers" : t}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingState />
      ) : tab === "materials" ? (
        materials.length === 0 ? <EmptyState title="No study materials uploaded yet" /> : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {materials.map((m) => (
              <div key={m.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-600">
                  <FileText className="h-4 w-4" /> {m.subjects?.name} · {m.material_type.toUpperCase()}
                </div>
                <h3 className="mt-1 text-sm font-bold text-slate-900">{m.title}</h3>
                <a href={m.file_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-medium text-blue-600 hover:underline">
                  Open Resource →
                </a>
              </div>
            ))}
          </div>
        )
      ) : tab === "subjects" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {subjects.map((s) => (
            <div key={s.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 font-bold text-slate-900"><BookMarked className="h-4 w-4 text-blue-600" /> {s.name}</div>
              <p className="mt-1 text-xs text-slate-500">{s.exam_category}</p>
            </div>
          ))}
        </div>
      ) : tab === "syllabus" ? (
        syllabusList.length === 0 ? <EmptyState title="No syllabus entries yet" /> : (
          <div className="space-y-3">
            {syllabusList.map((sy) => (
              <div key={sy.id} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-blue-600">{sy.subjects?.name} · {sy.exam_stage}</p>
                <h3 className="text-sm font-bold text-slate-900">{sy.title}</h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(sy.syllabus_topics ?? []).map((tp: any) => (
                    <span key={tp.id} className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{tp.title}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      ) : papers.length === 0 ? <EmptyState title="No previous year papers uploaded yet" /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Exam</th>
                <th className="px-4 py-3">Year</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Paper</th>
                <th className="px-4 py-3">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {papers.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-semibold">{p.exam_name}</td>
                  <td className="px-4 py-3">{p.exam_year}</td>
                  <td className="px-4 py-3">{p.subjects?.name ?? "General"}</td>
                  <td className="px-4 py-3">{p.paper_number}</td>
                  <td className="px-4 py-3"><a href={p.file_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">Download</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modals */}
      <Modal open={showSubModal} onClose={() => setShowSubModal(false)} title="Add Subject" maxWidth="max-w-sm">
        <form onSubmit={addSubject} className="space-y-3 text-sm">
          <input required placeholder="Subject Name (e.g. Economics)" value={subForm.name} onChange={(e) => setSubForm({ ...subForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <select value={subForm.exam_category} onChange={(e) => setSubForm({ ...subForm, exam_category: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            <option value="Both">Both (Rajyaseva & Combine)</option>
            <option value="MPSC Rajyaseva">MPSC Rajyaseva</option>
            <option value="MPSC Combine">MPSC Combine</option>
          </select>
          <button type="submit" className="w-full rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white">Save Subject</button>
        </form>
      </Modal>

      <Modal open={showMatModal} onClose={() => setShowMatModal(false)} title="Upload Study Material" maxWidth="max-w-md">
        <form onSubmit={addMaterial} className="space-y-3 text-sm">
          <select required value={matForm.subject_id} onChange={(e) => setMatForm({ ...matForm, subject_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <input required placeholder="Material Title" value={matForm.title} onChange={(e) => setMatForm({ ...matForm, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <select value={matForm.material_type} onChange={(e) => setMatForm({ ...matForm, material_type: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            <option value="pdf">PDF Notes</option>
            <option value="notes">Text Notes</option>
            <option value="video_link">Video Lecture Link</option>
            <option value="mindmap">Mindmap</option>
          </select>
          <input required placeholder="File URL / Drive Link" value={matForm.file_url} onChange={(e) => setMatForm({ ...matForm, file_url: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <button type="submit" className="w-full rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white">Save Material</button>
        </form>
      </Modal>

      <Modal open={showSylModal} onClose={() => setShowSylModal(false)} title="Add Syllabus & Topic" maxWidth="max-w-md">
        <form onSubmit={addSyllabus} className="space-y-3 text-sm">
          <select required value={sylForm.subject_id} onChange={(e) => setSylForm({ ...sylForm, subject_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={sylForm.exam_stage} onChange={(e) => setSylForm({ ...sylForm, exam_stage: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            <option value="Prelims">Prelims</option>
            <option value="Mains">Mains</option>
          </select>
          <input required placeholder="Syllabus Title" value={sylForm.title} onChange={(e) => setSylForm({ ...sylForm, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <input placeholder="Initial Topic Name" value={sylForm.topic_title} onChange={(e) => setSylForm({ ...sylForm, topic_title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <button type="submit" className="w-full rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white">Save Syllabus</button>
        </form>
      </Modal>

      <Modal open={showPypModal} onClose={() => setShowPypModal(false)} title="Upload Previous Year Paper" maxWidth="max-w-md">
        <form onSubmit={addPyp} className="space-y-3 text-sm">
          <input required placeholder="Exam Name" value={pypForm.exam_name} onChange={(e) => setPypForm({ ...pypForm, exam_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <div className="grid grid-cols-2 gap-3">
            <input required type="number" placeholder="Year" value={pypForm.exam_year} onChange={(e) => setPypForm({ ...pypForm, exam_year: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="Paper #" value={pypForm.paper_number} onChange={(e) => setPypForm({ ...pypForm, paper_number: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <input required placeholder="PDF URL" value={pypForm.file_url} onChange={(e) => setPypForm({ ...pypForm, file_url: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <button type="submit" className="w-full rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white">Save Paper</button>
        </form>
      </Modal>
    </div>
  );
}
