"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Play, Clock, Flag, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { triggerNotificationEvent } from "@/lib/notifications/client";
import { PageHeader, StatusBadge, LoadingState, EmptyState } from "@/components/ui";

export default function StudentMockTestsPage() {
  const { ctx } = useStudentContext();
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState("");

  const [activeTest, setActiveTest] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [attemptId, setAttemptId] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [markedReview, setMarkedReview] = useState([]);
  const [timeLeft, setTimeLeft] = useState(0);
  const [result, setResult] = useState(null);

  const loadTests = useCallback(async () => {
    if (!ctx?.branchId) return;
    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("tests")
      .select("*, subjects(name)")
      .eq("is_published", true)
      .is("deleted_at", null)
      .or(`branch_id.is.null,branch_id.eq.${ctx.branchId}`)
      .order("created_at", { ascending: false });
    if (error) setActionError(error.message);
    const now = Date.now();
    setTests((data ?? []).filter((test) => !test.scheduled_at || new Date(test.scheduled_at).getTime() <= now));
    setLoading(false);
  }, [ctx]);

  useEffect(() => {
    loadTests();
  }, [loadTests]);

  const submitTest = useCallback(async () => {
    if (!activeTest || !attemptId) return;
    const supabase = createClient();
    const { data, error } = await supabase.rpc("submit_mock_test", {
      p_attempt_id: attemptId,
      p_answers: questions.map((question) => ({
        question_id: question.id,
        selected_option_id: answers[question.id] ?? null,
      })),
    });
    if (error) {
      setActionError(error.message);
      return;
    }

    setActionError("");
    setResult(data);
    setTimeLeft(0);
    await triggerNotificationEvent({
      eventType: "mock_test_submitted",
      title: `Mock test completed – ${activeTest.title}`,
      message: `You scored ${data?.total_score ?? 0} (${data?.percentage ?? 0}%). View detailed performance analytics.`,
      branchId: ctx?.branchId ?? null,
      studentId: ctx?.studentId ?? null,
      targetRoleCode: "student",
    });
  }, [activeTest, attemptId, answers, questions, ctx]);

  useEffect(() => {
    if (!activeTest || result || timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          submitTest();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [activeTest, result, timeLeft, submitTest]);

  const startTest = async (test) => {
    const supabase = createClient();
    setActionError("");
    const { data: qData, error: questionError } = await supabase.rpc("get_available_test_questions", { p_test_id: test.id });

    if (questionError) {
      setActionError(questionError.message);
      return;
    }
    if (!qData?.length) {
      setActionError("This test does not have any questions yet.");
      return;
    }
    const { data: att, error: attemptError } = await supabase.rpc("start_mock_test", { p_test_id: test.id });
    if (attemptError || !att) {
      setActionError(attemptError?.message ?? "Could not start this test.");
      return;
    }

    setActionError("");
    setQuestions(qData ?? []);
    setAttemptId(att);
    setAnswers({});
    setMarkedReview([]);
    setCurrentIdx(0);
    setResult(null);
    setTimeLeft(Number(test.duration_minutes) * 60);
    setActiveTest(test);
  };

  const formatTime = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  if (activeTest) {
    const q = questions[currentIdx];
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div>
            <h1 className="text-base font-bold text-slate-900">{activeTest.title}</h1>
            <p className="text-xs text-slate-500">Questions: {questions.length} · Negative: -{activeTest.negative_marking}</p>
          </div>
          {!result && (
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-1.5 text-sm font-bold text-rose-700">
                <Clock className="h-4 w-4" /> {formatTime(timeLeft)}
              </span>
              <button onClick={submitTest} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700">
                Submit Test
              </button>
            </div>
          )}
        </div>

        {result ? (
          <div className="space-y-6">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <h2 className="mt-2 text-xl font-bold text-emerald-900">Test Submitted & Evaluated!</h2>
              <p className="mt-1 text-sm text-emerald-800">
                Score: <strong>{result.score}</strong> ({result.pct}%) · Correct: <strong>{result.correct}</strong> · Wrong: <strong>{result.wrong}</strong> · Unattempted: <strong>{result.unattempted}</strong>
              </p>
              <button onClick={() => setActiveTest(null)} className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white">
                Back to Mock Tests
              </button>
            </div>
            <div className="space-y-3">
              {questions.map((item, idx) => {
                const review = result.answers?.find((answer) => answer.question_id === item.id);
                return <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
                  <p className="font-bold text-slate-900">Q{idx + 1}. {item.question_text}</p>
                  <div className="mt-2 space-y-1">
                    {(item.options ?? []).map((opt) => (
                      <div key={opt.id} className={`rounded px-2.5 py-1 ${review?.correct_option_id === opt.id ? "bg-emerald-50 font-semibold text-emerald-800" : answers[item.id] === opt.id ? "bg-rose-50 text-rose-700" : "text-slate-600"}`}>
                        {opt.option_label}. {opt.option_text}{answers[item.id] === opt.id ? " · Your answer" : ""}
                      </div>
                    ))}
                  </div>
                  {review?.explanation && <p className="mt-2 text-slate-500">Explanation: {review.explanation}</p>}
                </div>;
              })}
            </div>
          </div>
        ) : questions.length === 0 ? (
          <EmptyState title="No questions added to this test yet" action={<button onClick={() => setActiveTest(null)} className="rounded bg-slate-900 px-3 py-1.5 text-xs text-white">Back</button>} />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
            <div className="lg:col-span-3 rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Question {currentIdx + 1} of {questions.length}</span>
                <button
                  onClick={() => setMarkedReview((prev) => prev.includes(q.id) ? prev.filter((x) => x !== q.id) : [...prev, q.id])}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 font-semibold ${markedReview.includes(q.id) ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}
                >
                  <Flag className="h-3 w-3" /> {markedReview.includes(q.id) ? "Marked for Review" : "Mark for Review"}
                </button>
              </div>
              <p className="text-base font-semibold text-slate-900">{q.question_text}</p>
              <div className="space-y-2">
                {(q.options ?? []).map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setAnswers({ ...answers, [q.id]: opt.id })}
                    className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors ${
                      answers[q.id] === opt.id ? "border-indigo-600 bg-indigo-50 font-semibold text-indigo-900" : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold">{opt.option_label}</span>
                    <span>{opt.option_text}</span>
                  </button>
                ))}
              </div>
              <div className="flex justify-between pt-3">
                <button disabled={currentIdx === 0} onClick={() => setCurrentIdx((i) => i - 1)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-40">
                  Previous
                </button>
                <button disabled={currentIdx === questions.length - 1} onClick={() => setCurrentIdx((i) => i + 1)} className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">
                  Next
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <h3 className="mb-3 text-xs font-bold uppercase text-slate-500">Question Palette</h3>
              <div className="grid grid-cols-5 gap-2">
                {questions.map((item, idx) => {
                  const isAns = !!answers[item.id];
                  const isRev = markedReview.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      onClick={() => setCurrentIdx(idx)}
                      className={`rounded-lg py-2 text-xs font-bold ${
                        idx === currentIdx ? "ring-2 ring-indigo-600 " : ""
                      }${isRev ? "bg-amber-200 text-amber-900" : isAns ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        {actionError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{actionError}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="MPSC Mock Tests" description="Attempt timed online mock tests with automatic evaluation and detailed explanations" />
      {actionError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{actionError}</p>}
      {loading ? <LoadingState /> : tests.length === 0 ? <EmptyState title="No published mock tests available" /> : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {tests.map((t) => (
            <div key={t.id} className="flex max-w-[460px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <div className="flex items-start justify-between">
                  <span className="text-xs font-semibold text-indigo-600">{t.subjects?.name ?? "MPSC"}</span>
                  <StatusBadge status="published" />
                </div>
                <h3 className="mt-1 text-base font-bold text-slate-900">{t.title}</h3>
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-slate-600">
                  <div>Duration: <strong>{t.duration_minutes}m</strong></div>
                  <div>Marks: <strong>{t.total_marks}</strong></div>
                </div>
              </div>
              <button onClick={() => startTest(t)} className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#005F5B] py-2 text-xs font-semibold text-white hover:bg-[#004A47]">
                <Play className="h-3.5 w-3.5" /> Start Mock Test
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
