"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, ClipboardCheck, Globe, EyeOff, Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState } from "@/components/ui";
export default function MockTestsPage() {
    const [tests, setTests] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [attempts, setAttempts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState("tests");
    const [showTestModal, setShowTestModal] = useState(false);
    const [showQModal, setShowQModal] = useState(null);
    const [testForm, setTestForm] = useState({
        title: "",
        subject_id: "",
        duration_minutes: "60",
        total_marks: "100",
        negative_marking: "0.25",
        passing_marks: "40",
    });
    const [qForm, setQForm] = useState({
        question_text: "",
        marks: "2",
        optA: "",
        optB: "",
        optC: "",
        optD: "",
        correct: "A",
    });
    const loadData = useCallback(async () => {
        setLoading(true);
        const supabase = createClient();
        const [tRes, sRes, aRes] = await Promise.all([
            supabase.from("tests").select("*, subjects(name), questions(id)").is("deleted_at", null).order("created_at", { ascending: false }),
            supabase.from("subjects").select("id, name"),
            supabase.from("test_attempts").select("*, tests(title), branches(code), students(enrollment_no, users(full_name))").order("total_score", { ascending: false }),
        ]);
        setTests(tRes.data ?? []);
        const subs = sRes.data ?? [];
        setSubjects(subs);
        setAttempts(aRes.data ?? []);
        if (subs.length > 0 && !testForm.subject_id) {
            setTestForm((f) => ({ ...f, subject_id: subs[0].id }));
        }
        setLoading(false);
    }, [testForm.subject_id]);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const createTest = async (e) => {
        e.preventDefault();
        const supabase = createClient();
        await supabase.from("tests").insert({
            title: testForm.title,
            subject_id: testForm.subject_id || null,
            duration_minutes: Number(testForm.duration_minutes),
            total_marks: Number(testForm.total_marks),
            negative_marking: Number(testForm.negative_marking),
            passing_marks: Number(testForm.passing_marks),
            is_published: false,
        });
        setShowTestModal(false);
        loadData();
    };
    const togglePublish = async (t) => {
        const supabase = createClient();
        await supabase.from("tests").update({ is_published: !t.is_published }).eq("id", t.id);
        loadData();
    };
    const addQuestion = async (e) => {
        e.preventDefault();
        if (!showQModal)
            return;
        const supabase = createClient();
        const { data: q } = await supabase
            .from("questions")
            .insert({
            test_id: showQModal.id,
            subject_id: showQModal.subject_id,
            question_text: qForm.question_text,
            marks: Number(qForm.marks),
        })
            .select()
            .single();
        if (q) {
            await supabase.from("options").insert([
                { question_id: q.id, option_label: "A", option_text: qForm.optA, is_correct: qForm.correct === "A" },
                { question_id: q.id, option_label: "B", option_text: qForm.optB, is_correct: qForm.correct === "B" },
                { question_id: q.id, option_label: "C", option_text: qForm.optC, is_correct: qForm.correct === "C" },
                { question_id: q.id, option_label: "D", option_text: qForm.optD, is_correct: qForm.correct === "D" },
            ]);
        }
        setShowQModal(null);
        setQForm({ question_text: "", marks: "2", optA: "", optB: "", optC: "", optD: "", correct: "A" });
        loadData();
    };
    return (<div className="space-y-6">
      <PageHeader title="MPSC Mock Tests & Leaderboards" description="Create tests, add MCQs, configure negative marking, publish tests, and track student performance" actions={<button onClick={() => setShowTestModal(true)} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
            <Plus className="h-4 w-4"/> Create Mock Test
          </button>}/>

      <div className="flex rounded-lg border border-slate-200 bg-white p-1 w-fit">
        <button onClick={() => setTab("tests")} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "tests" ? "bg-blue-600 text-white" : "text-slate-600"}`}>
          Mock Tests ({tests.length})
        </button>
        <button onClick={() => setTab("results")} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "results" ? "bg-blue-600 text-white" : "text-slate-600"}`}>
          Student Results & Leaderboard
        </button>
      </div>

      {loading ? (<LoadingState />) : tab === "tests" ? (<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {tests.map((t) => (<div key={t.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs font-semibold text-blue-600">{t.subjects?.name ?? "General"}</span>
                    <h3 className="text-base font-bold text-slate-900">{t.title}</h3>
                  </div>
                  <StatusBadge status={t.is_published ? "published" : "draft"}/>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-slate-600">
                  <div>Duration: <strong>{t.duration_minutes}m</strong></div>
                  <div>Marks: <strong>{t.total_marks}</strong></div>
                  <div>Neg: <strong>-{t.negative_marking}</strong></div>
                  <div>Questions: <strong>{(t.questions ?? []).length}</strong></div>
                  <div>Passing: <strong>{t.passing_marks}</strong></div>
                </div>
              </div>

              <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button onClick={() => setShowQModal(t)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <ClipboardCheck className="h-3.5 w-3.5"/> Add Question
                </button>
                <button onClick={() => togglePublish(t)} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">
                  {t.is_published ? <><EyeOff className="h-3.5 w-3.5"/> Unpublish</> : <><Globe className="h-3.5 w-3.5"/> Publish</>}
                </button>
              </div>
            </div>))}
        </div>) : attempts.length === 0 ? (<EmptyState title="No student test attempts yet" description="Student scores and branch leaderboards will appear here once tests are attempted."/>) : (<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Test</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attempts.map((a, idx) => (<tr key={a.id}>
                  <td className="px-4 py-3 font-bold"><Trophy className="mr-1 inline h-3.5 w-3.5 text-amber-500"/>#{idx + 1}</td>
                  <td className="px-4 py-3 font-semibold">{a.students?.users?.full_name} ({a.branches?.code})</td>
                  <td className="px-4 py-3">{a.tests?.title}</td>
                  <td className="px-4 py-3 font-bold text-emerald-700">{a.total_score ?? 0} ({a.percentage ?? 0}%)</td>
                  <td className="px-4 py-3"><StatusBadge status={a.status}/></td>
                </tr>))}
            </tbody>
          </table>
        </div>)}

      {/* Create Test Modal */}
      <Modal open={showTestModal} onClose={() => setShowTestModal(false)} title="Create Mock Test" maxWidth="max-w-md">
        <form onSubmit={createTest} className="space-y-3 text-sm">
          <input required placeholder="Test Title *" value={testForm.title} onChange={(e) => setTestForm({ ...testForm, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <select value={testForm.subject_id} onChange={(e) => setTestForm({ ...testForm, subject_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs">Duration (Min)</label>
              <input type="number" required value={testForm.duration_minutes} onChange={(e) => setTestForm({ ...testForm, duration_minutes: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
            <div>
              <label className="mb-1 block text-xs">Total Marks</label>
              <input type="number" required value={testForm.total_marks} onChange={(e) => setTestForm({ ...testForm, total_marks: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
            <div>
              <label className="mb-1 block text-xs">Negative Marking</label>
              <input type="number" step="0.05" required value={testForm.negative_marking} onChange={(e) => setTestForm({ ...testForm, negative_marking: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
            <div>
              <label className="mb-1 block text-xs">Passing Marks</label>
              <input type="number" required value={testForm.passing_marks} onChange={(e) => setTestForm({ ...testForm, passing_marks: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
          </div>
          <button type="submit" className="w-full rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white">Create Test</button>
        </form>
      </Modal>

      {/* Add Question Modal */}
      <Modal open={!!showQModal} onClose={() => setShowQModal(null)} title={`Add Question to ${showQModal?.title}`} maxWidth="max-w-lg">
        <form onSubmit={addQuestion} className="space-y-3 text-sm">
          <textarea required rows={2} placeholder="Question Text *" value={qForm.question_text} onChange={(e) => setQForm({ ...qForm, question_text: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Option A" value={qForm.optA} onChange={(e) => setQForm({ ...qForm, optA: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs"/>
            <input required placeholder="Option B" value={qForm.optB} onChange={(e) => setQForm({ ...qForm, optB: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs"/>
            <input required placeholder="Option C" value={qForm.optC} onChange={(e) => setQForm({ ...qForm, optC: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs"/>
            <input required placeholder="Option D" value={qForm.optD} onChange={(e) => setQForm({ ...qForm, optD: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs"/>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs">Correct Option</label>
              <select value={qForm.correct} onChange={(e) => setQForm({ ...qForm, correct: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option value="A">A</option>
                <option value="B">B</option>
                <option value="C">C</option>
                <option value="D">D</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs">Marks</label>
              <input type="number" required value={qForm.marks} onChange={(e) => setQForm({ ...qForm, marks: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"/>
            </div>
          </div>
          <button type="submit" className="w-full rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white">Save Question</button>
        </form>
      </Modal>
    </div>);
}
