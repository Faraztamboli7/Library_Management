"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, ClipboardCheck, Globe, EyeOff, Trophy, Edit2, Trash2, Search, Eye, Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { triggerNotificationEvent } from "@/lib/notifications/client";
import { StatusBadge, Modal, LoadingState, EmptyState, ConfirmDialog, StyledDropdown } from "@/components/ui";
export default function AdminMockTestsManagement() {
    const [tests, setTests] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [topics, setTopics] = useState([]);
    const [attempts, setAttempts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState("tests");
    const [search, setSearch] = useState("");
    const [actionError, setActionError] = useState("");
    const [actionNotice, setActionNotice] = useState("");
    const [saving, setSaving] = useState(false);
    const [editingTest, setEditingTest] = useState(null);
    const [showTestModal, setShowTestModal] = useState(false);
    const [showQModal, setShowQModal] = useState(null);
    const [showQuestionForm, setShowQuestionForm] = useState(false);
    const [editingQuestion, setEditingQuestion] = useState(null);
    const [selectedAttempt, setSelectedAttempt] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [testForm, setTestForm] = useState({
        title: "",
        description: "",
        subject_id: "",
        duration_minutes: "60",
        total_marks: "100",
        negative_marking: "0.25",
        passing_marks: "40",
        scheduled_at: "",
    });
    const [qForm, setQForm] = useState({
        question_text: "",
        marks: "2",
        negative_marks: "0.5",
        explanation: "",
        topic_id: "",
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
            supabase.from("tests").select("*, subjects(name, exam_category), questions(id, question_text, marks, negative_marks, explanation, topic_id, options(*))").is("deleted_at", null).order("created_at", { ascending: false }),
            supabase.from("subjects").select("id, name, exam_category"),
            supabase.from("test_attempts").select("*, tests(title, subject_id, passing_marks, subjects(name)), branches(code), students(enrollment_no, users(full_name, email))").order("created_at", { ascending: false }),
        ]);
        const loadError = tRes.error ?? sRes.error ?? aRes.error;
        if (loadError) setActionError(loadError.message);
        setTests(tRes.data ?? []);
        const subs = sRes.data ?? [];
        setSubjects(subs);
        setAttempts(aRes.data ?? []);
        const { data: topicRows, error: topicError } = await supabase.from("syllabus_topics").select("id, title, syllabus(subject_id, title)");
        if (topicError) setActionError(topicError.message);
        setTopics(topicRows ?? []);
        if (subs.length > 0 && !testForm.subject_id) {
            setTestForm((f) => ({ ...f, subject_id: subs[0].id }));
        }
        setLoading(false);
    }, [testForm.subject_id]);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const saveTest = async (e) => {
        e.preventDefault();
        setSaving(true);
        setActionError("");
        setActionNotice("");
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        const { data: appUser } = await supabase.from("users").select("id").eq("auth_user_id", user?.id).maybeSingle();
        const payload = {
            title: testForm.title.trim(),
            description: testForm.description.trim() || null,
            subject_id: testForm.subject_id || null,
            duration_minutes: Number(testForm.duration_minutes),
            total_marks: Number(testForm.total_marks),
            negative_marking: Number(testForm.negative_marking),
            passing_marks: Number(testForm.passing_marks),
            scheduled_at: testForm.scheduled_at ? new Date(testForm.scheduled_at).toISOString() : null,
        };
        const result = editingTest
            ? await supabase.from("tests").update(payload).eq("id", editingTest.id)
            : await supabase.from("tests").insert({ ...payload, created_by: appUser?.id, is_published: false });
        if (result.error) {
            setActionError(result.error.message);
        } else {
            setShowTestModal(false);
            setEditingTest(null);
            setTestForm({ title: "", description: "", subject_id: subjects[0]?.id ?? "", duration_minutes: "60", total_marks: "100", negative_marking: "0.25", passing_marks: "40", scheduled_at: "" });
            setActionNotice(editingTest ? "Mock test updated." : "Mock test created.");
            await loadData();
        }
        setSaving(false);
    };
    const togglePublish = async (t) => {
        const supabase = createClient();
        if (!t.is_published && (t.questions ?? []).length === 0) {
            setActionError("Add at least one question before publishing this test.");
            return;
        }
        const { error } = await supabase.from("tests").update({ is_published: !t.is_published }).eq("id", t.id);
        if (error) setActionError(error.message);
        else {
            setActionError("");
            setActionNotice(t.is_published ? "Test unpublished." : "Test published.");
            if (!t.is_published) {
                await triggerNotificationEvent({
                    eventType: "mock_test_published",
                    title: `New MPSC Mock Test published – ${t.title}`,
                    message: `${t.title} (${t.duration_minutes} mins, ${t.total_marks} marks) is now available in Mock Tests.`,
                    targetRoleCode: "student",
                });
            }
            await loadData();
        }
    };
    const addQuestion = async (e) => {
        e.preventDefault();
        if (!showQModal)
            return;
        setSaving(true);
        setActionError("");
        const supabase = createClient();
        const questionPayload = {
            test_id: showQModal.id,
            subject_id: showQModal.subject_id || null,
            topic_id: qForm.topic_id || null,
            question_text: qForm.question_text.trim(),
            marks: Number(qForm.marks),
            negative_marks: Number(qForm.negative_marks),
            explanation: qForm.explanation.trim() || null,
        };
        let questionId = editingQuestion?.id;
        if (editingQuestion) {
            const { error } = await supabase.from("questions").update(questionPayload).eq("id", editingQuestion.id);
            if (error) {
                setActionError(error.message);
                setSaving(false);
                return;
            }
        } else {
            const { data, error } = await supabase.from("questions").insert(questionPayload).select("id").single();
            if (error) {
                setActionError(error.message);
                setSaving(false);
                return;
            }
            questionId = data.id;
        }
        const optionRows = ["A", "B", "C", "D"].map((label) => ({
            question_id: questionId,
            option_label: label,
            option_text: qForm[`opt${label}`].trim(),
            is_correct: qForm.correct === label,
        }));
        const { error: optionError } = await supabase.from("options").upsert(optionRows, { onConflict: "question_id,option_label" });
        if (optionError) {
            setActionError(optionError.message);
            setSaving(false);
            return;
        }
        setShowQuestionForm(false);
        setEditingQuestion(null);
        setQForm({ question_text: "", marks: "2", negative_marks: String(showQModal?.negative_marking ?? 0.5), explanation: "", topic_id: "", optA: "", optB: "", optC: "", optD: "", correct: "A" });
        setActionNotice(editingQuestion ? "Question updated." : "Question added.");
        await loadData();
        const { data: updatedTest, error: detailError } = await supabase
            .from("tests")
            .select("*, subjects(name, exam_category), questions(id, question_text, marks, negative_marks, explanation, topic_id, options(*))")
            .eq("id", showQModal.id)
            .single();
        if (detailError) setActionError(detailError.message);
        else setShowQModal(updatedTest);
        setSaving(false);
    };
    const openEditTest = (test) => {
        setEditingTest(test);
        setTestForm({
            title: test.title,
            description: test.description ?? "",
            subject_id: test.subject_id ?? "",
            duration_minutes: String(test.duration_minutes),
            total_marks: String(test.total_marks),
            negative_marking: String(test.negative_marking ?? 0),
            passing_marks: String(test.passing_marks),
            scheduled_at: test.scheduled_at ? new Date(test.scheduled_at).toISOString().slice(0, 16) : "",
        });
        setShowTestModal(true);
    };
    const openAddQuestion = () => {
        setEditingQuestion(null);
        setQForm({ question_text: "", marks: "2", negative_marks: String(showQModal?.negative_marking ?? 0.5), explanation: "", topic_id: "", optA: "", optB: "", optC: "", optD: "", correct: "A" });
        setShowQuestionForm(true);
    };
    const openEditQuestion = (question) => {
        const correctOption = question.options?.find((option) => option.is_correct)?.option_label ?? "A";
        setEditingQuestion(question);
        setQForm({
            question_text: question.question_text,
            marks: String(question.marks),
            negative_marks: String(question.negative_marks ?? 0),
            explanation: question.explanation ?? "",
            topic_id: question.topic_id ?? "",
            optA: question.options?.find((option) => option.option_label === "A")?.option_text ?? "",
            optB: question.options?.find((option) => option.option_label === "B")?.option_text ?? "",
            optC: question.options?.find((option) => option.option_label === "C")?.option_text ?? "",
            optD: question.options?.find((option) => option.option_label === "D")?.option_text ?? "",
            correct: correctOption,
        });
        setShowQuestionForm(true);
    };
    const deleteRecord = async () => {
        if (!confirmDelete) return;
        const supabase = createClient();
        const result = confirmDelete.type === "test"
            ? await supabase.from("tests").update({ deleted_at: new Date().toISOString(), is_published: false }).eq("id", confirmDelete.record.id)
            : await supabase.from("questions").delete().eq("id", confirmDelete.record.id);
        if (result.error) {
            setActionError(result.error.message);
        } else {
            setConfirmDelete(null);
            setActionError("");
            setActionNotice(confirmDelete.type === "test" ? "Test archived; attempts are retained." : "Question and its associated answers were deleted.");
            await loadData();
            if (confirmDelete.type === "question" && showQModal) {
                const { data, error } = await supabase
                    .from("tests")
                    .select("*, subjects(name, exam_category), questions(id, question_text, marks, negative_marks, explanation, topic_id, options(*))")
                    .eq("id", showQModal.id)
                    .single();
                if (error) setActionError(error.message);
                else setShowQModal(data);
            }
        }
    };
    const openAttempt = async (attempt) => {
        setSelectedAttempt({ ...attempt, answers: null });
        const { data, error } = await createClient()
            .from("student_answers")
            .select("id, is_correct, marks_awarded, questions(question_text, marks), selected_option:options!student_answers_selected_option_id_fkey(option_label, option_text)")
            .eq("attempt_id", attempt.id);
        if (error) {
            setActionError(error.message);
            setSelectedAttempt(null);
            return;
        }
        setSelectedAttempt({ ...attempt, answers: data ?? [] });
    };
    const visibleTests = tests.filter((test) => {
        const textMatches = `${test.title} ${test.subjects?.name ?? ""}`.toLowerCase().includes(search.trim().toLowerCase());
        return textMatches;
    });
    const subjectPerformance = attempts.reduce((summary, attempt) => {
        const key = attempt.tests?.subjects?.name ?? "General";
        if (!summary[key]) summary[key] = { subject: key, attempts: 0, evaluated: 0, totalPercentage: 0 };
        summary[key].attempts += 1;
        if (attempt.status === "evaluated") {
            summary[key].evaluated += 1;
            summary[key].totalPercentage += Number(attempt.percentage ?? 0);
        }
        return summary;
    }, {});
    return (<div className="mock-tests-management space-y-2">
      {tab === "tests" && <div className="flex justify-end">
        <button onClick={() => { setEditingTest(null); setTestForm({ title: "", description: "", subject_id: subjects[0]?.id ?? "", duration_minutes: "60", total_marks: "100", negative_marking: "0.25", passing_marks: "40", scheduled_at: "" }); setShowTestModal(true); }} className="inline-flex items-center gap-2 rounded-xl bg-[#0b3d33] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#125548]"><Plus className="h-4 w-4"/>Create Mock Test</button>
      </div>}
      {actionError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{actionError}</p>}
      {actionNotice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{actionNotice}</p>}
      <div role="tablist" aria-label="Mock test management sections" className="flex w-fit max-w-full flex-wrap gap-2">
        <button type="button" role="tab" aria-selected={tab === "tests"} onClick={() => setTab("tests")} className={`rounded-full border px-4 py-2.5 text-xs font-semibold transition-colors ${tab === "tests" ? "border-[#0b3d33] bg-[#0b3d33] text-white shadow-sm" : "border-[#dce8e4] bg-white text-[#526b65] hover:bg-[#f3f8f6]"}`}>Tests ({tests.length})</button>
        <button type="button" role="tab" aria-selected={tab === "results"} onClick={() => setTab("results")} className={`rounded-full border px-4 py-2.5 text-xs font-semibold transition-colors ${tab === "results" ? "border-[#0b3d33] bg-[#0b3d33] text-white shadow-sm" : "border-[#dce8e4] bg-white text-[#526b65] hover:bg-[#f3f8f6]"}`}>Test Results & Performance</button>
      </div>

      {tab === "tests" && <div className="flex min-h-12 items-center gap-2 rounded-xl border border-[#dce8e4] bg-white px-3 shadow-[0_3px_14px_rgba(27,65,58,0.035)]"><Search className="h-4 w-4 text-[#0b6b57]"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tests or subjects..." className="w-full bg-transparent text-sm outline-none"/></div>}
      {loading ? <LoadingState /> : tab === "tests" ? visibleTests.length === 0 ? <EmptyState title="No mock tests found" description="Create a test or adjust your search."/> : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{visibleTests.map((test) => <article key={test.id} className="mock-test-card rounded-2xl border border-[#dce8e4] bg-white p-5 shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold text-[#0b6b57]">{test.subjects?.exam_category ?? "All exams"} · {test.subjects?.name ?? "General"}</p><h3 className="mt-1 text-base font-bold text-slate-900">{test.title}</h3>{test.description && <p className="mt-1 text-sm text-slate-600">{test.description}</p>}</div><StatusBadge status={test.is_published ? "published" : "draft"}/></div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-600 sm:grid-cols-3"><div>Questions: <strong>{test.questions?.length ?? 0}</strong></div><div>Duration: <strong>{test.duration_minutes} min</strong></div><div>Total marks: <strong>{test.total_marks}</strong></div><div>Passing marks: <strong>{test.passing_marks}</strong></div><div>Negative: <strong>{test.negative_marking}</strong></div><div className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5"/>{test.scheduled_at ? new Date(test.scheduled_at).toLocaleString() : "Available now"}</div></div>
          <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[#e4ede9] pt-3">
            <button onClick={() => setShowQModal(test)} className="inline-flex items-center gap-1 rounded-lg border border-[#d5e2dd] px-3 py-2 text-xs font-semibold text-[#405e55] transition hover:bg-[#f3f8f6]"><ClipboardCheck className="h-3.5 w-3.5"/>Questions</button>
            <button onClick={() => openEditTest(test)} className="inline-flex items-center gap-1 rounded-lg border border-[#d5e2dd] px-3 py-2 text-xs font-semibold text-[#405e55] transition hover:bg-[#f3f8f6]"><Edit2 className="h-3.5 w-3.5"/>Edit</button>
            <button onClick={() => togglePublish(test)} className="inline-flex items-center gap-1 rounded-lg bg-[#0b3d33] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#125548]">{test.is_published ? <><EyeOff className="h-3.5 w-3.5"/>Unpublish</> : <><Globe className="h-3.5 w-3.5"/>Publish</>}</button>
            <button onClick={() => setConfirmDelete({ type: "test", record: test })} aria-label="Delete test" className="rounded-lg border border-slate-200 p-2 text-rose-600 hover:bg-rose-50"><Trash2 className="h-4 w-4"/></button>
          </div>
        </article>)}</div>
      ) : (
        <div className="space-y-5">
          <div className="grid max-w-[820px] grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="mock-test-stat rounded-2xl border border-[#dce8e4] bg-white p-4"><p className="text-xs uppercase text-slate-500">Attempts</p><p className="mt-1 text-2xl font-bold text-[#102a43]">{attempts.length}</p></div>
            <div className="mock-test-stat rounded-2xl border border-[#dce8e4] bg-white p-4"><p className="text-xs uppercase text-slate-500">Completed</p><p className="mt-1 text-2xl font-bold text-[#0b6b57]">{attempts.filter((attempt) => attempt.status === "evaluated").length}</p></div>
            <div className="mock-test-stat rounded-2xl border border-[#dce8e4] bg-white p-4"><p className="text-xs uppercase text-slate-500">Average Score</p><p className="mt-1 text-2xl font-bold text-[#102a43]">{attempts.filter((attempt) => attempt.status === "evaluated").length ? `${(attempts.filter((attempt) => attempt.status === "evaluated").reduce((sum, attempt) => sum + Number(attempt.percentage ?? 0), 0) / attempts.filter((attempt) => attempt.status === "evaluated").length).toFixed(1)}%` : "—"}</p></div>
          </div>
          <section className="mock-test-table overflow-x-auto rounded-2xl border border-[#dce8e4] bg-white shadow-[0_3px_14px_rgba(27,65,58,0.045)]"><h3 className="border-b border-[#e4ede9] px-4 py-3 text-sm font-semibold text-[#0b3d33]">Subject-wise Performance</h3><table className="min-w-full text-left text-xs"><thead className="bg-slate-50 font-semibold uppercase text-slate-500"><tr><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Attempts</th><th className="px-4 py-3">Average result</th></tr></thead><tbody className="divide-y divide-slate-100">{Object.values(subjectPerformance).map((summary) => <tr key={summary.subject}><td className="px-4 py-3 font-medium">{summary.subject}</td><td className="px-4 py-3">{summary.attempts}</td><td className="px-4 py-3">{summary.evaluated ? `${(summary.totalPercentage / summary.evaluated).toFixed(1)}%` : "Not evaluated"}</td></tr>)}</tbody></table></section>
          {attempts.length === 0 ? <EmptyState title="No student test attempts yet" description="Student results will appear here after they attempt a published test."/> : <section className="mock-test-table overflow-x-auto rounded-2xl border border-[#dce8e4] bg-white shadow-[0_3px_14px_rgba(27,65,58,0.045)]"><h3 className="border-b border-[#e4ede9] px-4 py-3 text-sm font-semibold text-[#0b3d33]">Student Attempts</h3><table className="min-w-full text-left text-xs"><thead className="bg-slate-50 font-semibold uppercase text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Test / Subject</th><th className="px-4 py-3">Score</th><th className="px-4 py-3">Correct / Incorrect</th><th className="px-4 py-3">Completion</th><th className="px-4 py-3">Details</th></tr></thead><tbody className="divide-y divide-slate-100">{attempts.map((attempt) => <tr key={attempt.id}><td className="px-4 py-3"><p className="font-semibold">{attempt.students?.users?.full_name ?? "Student"}</p><p className="text-slate-500">{attempt.branches?.code} · {attempt.students?.enrollment_no}</p></td><td className="px-4 py-3">{attempt.tests?.title}<p className="text-slate-500">{attempt.tests?.subjects?.name ?? "General"}</p></td><td className="px-4 py-3 font-semibold">{attempt.total_score ?? "—"} {attempt.percentage != null && `(${attempt.percentage}%)`}</td><td className="px-4 py-3">{attempt.correct_count ?? 0} / {attempt.wrong_count ?? 0}</td><td className="px-4 py-3"><StatusBadge status={attempt.status}/><p className="mt-1 text-slate-500">{attempt.submitted_at ? new Date(attempt.submitted_at).toLocaleString() : "Not submitted"}</p></td><td className="px-4 py-3"><button onClick={() => openAttempt(attempt)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-[#0b6b57]"><Eye className="h-3.5 w-3.5"/>View</button></td></tr>)}</tbody></table></section>}
        </div>
      )}

      <Modal open={showTestModal} onClose={() => setShowTestModal(false)} title={editingTest ? "Edit Mock Test" : "Create Mock Test"} maxWidth="max-w-xl" className="mock-test-modal">
        <form onSubmit={saveTest} className="mock-test-form space-y-4 text-sm">
          <input required maxLength={200} placeholder="Test name *" value={testForm.title} onChange={(event) => setTestForm({ ...testForm, title: event.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <textarea rows={2} placeholder="Description" value={testForm.description} onChange={(event) => setTestForm({ ...testForm, description: event.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <StyledDropdown
            label="Subject"
            value={testForm.subject_id}
            onChange={(value) => setTestForm({ ...testForm, subject_id: value })}
            className="w-full"
            options={[
              { value: "", label: "All subjects" },
              ...subjects.map((subject) => ({ value: subject.id, label: `${subject.exam_category} · ${subject.name}` })),
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs">Duration (minutes)<input type="number" required min="1" value={testForm.duration_minutes} onChange={(event) => setTestForm({ ...testForm, duration_minutes: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"/></label>
            <label className="text-xs">Total marks<input type="number" required min="0.01" step="0.01" value={testForm.total_marks} onChange={(event) => setTestForm({ ...testForm, total_marks: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"/></label>
            <label className="text-xs">Passing marks<input type="number" required min="0" step="0.01" value={testForm.passing_marks} onChange={(event) => setTestForm({ ...testForm, passing_marks: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"/></label>
            <label className="text-xs">Negative marks per wrong answer<input type="number" min="0" step="0.01" value={testForm.negative_marking} onChange={(event) => setTestForm({ ...testForm, negative_marking: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"/></label>
          </div>
          <label className="block text-xs">Available from (optional)<input type="datetime-local" value={testForm.scheduled_at} onChange={(event) => setTestForm({ ...testForm, scheduled_at: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"/></label>
          <p className="text-xs text-slate-500">Question count is calculated from saved questions; manage questions after saving the test.</p>
          {actionError && <p role="alert" className="text-sm text-rose-700">{actionError}</p>}
          <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#0b3d33] py-2.5 font-semibold text-white transition hover:bg-[#125548] disabled:opacity-50">{saving ? "Saving..." : editingTest ? "Update Test" : "Create Test"}</button>
        </form>
      </Modal>

      <Modal open={!!showQModal} onClose={() => setShowQModal(null)} title={`Questions · ${showQModal?.title ?? ""}`} maxWidth="max-w-2xl" className="mock-test-modal">
        {showQModal && <div className="space-y-4">
          <div className="flex items-center justify-between"><p className="text-xs text-slate-500">{showQModal.questions?.length ?? 0} questions · {showQModal.total_marks} total marks</p><button onClick={openAddQuestion} className="inline-flex items-center gap-1 rounded-lg bg-[#0b3d33] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#125548]"><Plus className="h-3.5 w-3.5"/>Add Question</button></div>
          {(showQModal.questions ?? []).length === 0 ? <EmptyState title="No questions added yet"/> : <div className="space-y-2">{(showQModal.questions ?? []).map((question, index) => <article key={question.id} className="rounded-lg border border-slate-200 p-3"><div className="flex items-start justify-between gap-2"><div><p className="text-xs font-semibold text-slate-500">Question {index + 1} · {question.marks} marks · −{question.negative_marks}</p><p className="mt-1 text-sm font-medium">{question.question_text}</p><ul className="mt-2 grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">{(question.options ?? []).map((option) => <li key={option.id} className={option.is_correct ? "font-semibold text-emerald-700" : "text-slate-600"}>{option.option_label}. {option.option_text}{option.is_correct ? " · Correct" : ""}</li>)}</ul>{question.explanation && <p className="mt-2 text-xs text-slate-500">Explanation: {question.explanation}</p>}</div><div className="flex gap-1"><button onClick={() => openEditQuestion(question)} aria-label="Edit question" className="rounded border border-slate-200 p-1.5"><Edit2 className="h-3.5 w-3.5"/></button><button onClick={() => setConfirmDelete({ type: "question", record: question })} aria-label="Delete question" className="rounded border border-slate-200 p-1.5 text-rose-600"><Trash2 className="h-3.5 w-3.5"/></button></div></div></article>)}</div>}
        </div>}
      </Modal>

      <Modal open={showQuestionForm} onClose={() => setShowQuestionForm(false)} title={editingQuestion ? "Edit Question" : "Add Question"} maxWidth="max-w-xl" className="mock-test-modal">
        <form onSubmit={addQuestion} className="mock-test-form space-y-4 text-sm">
          <textarea required rows={3} placeholder="Question text *" value={qForm.question_text} onChange={(event) => setQForm({ ...qForm, question_text: event.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <StyledDropdown
            label="Topic"
            value={qForm.topic_id}
            onChange={(value) => setQForm({ ...qForm, topic_id: value })}
            className="w-full"
            options={[
              { value: "", label: "No topic" },
              ...topics.filter((topic) => topic.syllabus?.subject_id === showQModal?.subject_id).map((topic) => ({ value: topic.id, label: `${topic.syllabus?.title} · ${topic.title}` })),
            ]}
          />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{["A", "B", "C", "D"].map((label) => <input key={label} required placeholder={`Option ${label}`} value={qForm[`opt${label}`]} onChange={(event) => setQForm({ ...qForm, [`opt${label}`]: event.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs"/>)}</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3"><label className="text-xs">Correct option<StyledDropdown label="Correct option" value={qForm.correct} onChange={(value) => setQForm({ ...qForm, correct: value })} className="mt-1 w-full" options={["A", "B", "C", "D"].map((option) => ({ value: option, label: option }))}/></label><label className="text-xs">Marks<input required type="number" min="0.01" step="0.01" value={qForm.marks} onChange={(event) => setQForm({ ...qForm, marks: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"/></label><label className="text-xs">Negative marks<input type="number" min="0" step="0.01" value={qForm.negative_marks} onChange={(event) => setQForm({ ...qForm, negative_marks: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"/></label></div>
          <textarea rows={2} placeholder="Answer explanation (optional)" value={qForm.explanation} onChange={(event) => setQForm({ ...qForm, explanation: event.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          {actionError && <p role="alert" className="text-sm text-rose-700">{actionError}</p>}
          <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#0b3d33] py-2.5 font-semibold text-white transition hover:bg-[#125548] disabled:opacity-50">{saving ? "Saving..." : editingQuestion ? "Update Question" : "Save Question"}</button>
        </form>
      </Modal>

      <Modal open={!!selectedAttempt} onClose={() => setSelectedAttempt(null)} title={`Attempt details · ${selectedAttempt?.students?.users?.full_name ?? "Student"}`} maxWidth="max-w-2xl" className="mock-test-modal">
        {selectedAttempt && <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-4"><p>Test: <strong>{selectedAttempt.tests?.title}</strong></p><p>Score: <strong>{selectedAttempt.total_score ?? "—"}</strong></p><p>Correct: <strong>{selectedAttempt.correct_count ?? 0}</strong></p><p>Incorrect: <strong>{selectedAttempt.wrong_count ?? 0}</strong></p></div>
          {selectedAttempt.answers === null ? <LoadingState label="Loading answer details..."/> : selectedAttempt.answers.length === 0 ? <EmptyState title="No answer details saved for this attempt"/> : <div className="max-h-[55vh] space-y-2 overflow-y-auto">{selectedAttempt.answers.map((answer, index) => <div key={answer.id} className="rounded-lg border border-slate-200 p-3 text-xs"><p className="font-semibold">Q{index + 1}. {answer.questions?.question_text}</p><p className="mt-1 text-slate-600">Selected: {answer.selected_option ? `${answer.selected_option.option_label}. ${answer.selected_option.option_text}` : "Unanswered"} · Marks: {answer.marks_awarded}</p><StatusBadge status={answer.is_correct ? "correct" : answer.selected_option ? "incorrect" : "unattempted"}/></div>)}</div>}
        </div>}
      </Modal>

      <ConfirmDialog open={!!confirmDelete} onClose={() => setConfirmDelete(null)} onConfirm={deleteRecord} title={confirmDelete?.type === "test" ? "Archive mock test?" : "Delete question?"} message={confirmDelete?.type === "test" ? "This hides the test from students and retains attempt history." : "Deleting a question also removes its saved student answers and may change historical result detail."} confirmLabel={confirmDelete?.type === "test" ? "Archive test" : "Delete question"} className="mock-test-confirm"/>
    </div>);
}
