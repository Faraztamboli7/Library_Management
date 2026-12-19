"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, BookmarkPlus, BookOpen } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader, StatusBadge, LoadingState, PillSelect } from "@/components/ui";

export default function StudentBooksPage() {
  const { ctx } = useStudentContext();
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [msg, setMsg] = useState("");
  const [activeTab, setActiveTab] = useState("catalog");
  const [issuedCirculations, setIssuedCirculations] = useState([]);
  const [issuedReservations, setIssuedReservations] = useState([]);
  const [issuedFines, setIssuedFines] = useState([]);
  const [issuedLoading, setIssuedLoading] = useState(false);
  const [issuedLoaded, setIssuedLoaded] = useState(false);

  const loadData = useCallback(async () => {
    if (!ctx?.branchId) return;
    setLoading(true);
    const supabase = createClient();
    const [bkRes, catRes] = await Promise.all([
      supabase.from("books").select("*, categories(id, name), authors(name), publishers(name), book_copies(id, branch_id, availability_status)").is("deleted_at", null).order("title"),
      supabase.from("categories").select("id, name").order("name"),
    ]);
    setBooks(bkRes.data ?? []);
    setCategories(catRes.data ?? []);
    setLoading(false);
  }, [ctx]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadIssuedData = useCallback(async () => {
    if (!ctx?.studentId || issuedLoaded) return;
    setIssuedLoading(true);
    const supabase = createClient();
    try {
      await supabase.rpc("sync_overdue_book_fines", { p_branch_id: null, p_student_id: ctx.studentId });
    } catch {}
    const [circulationsRes, reservationsRes, finesRes] = await Promise.all([
      supabase.from("book_circulations").select("*, book_copies(barcode, books(title, isbn))").eq("student_id", ctx.studentId).order("issued_at", { ascending: false }),
      supabase.from("book_reservations").select("*, books(title)").eq("student_id", ctx.studentId).order("reserved_at", { ascending: false }),
      supabase.from("book_fines").select("*").eq("student_id", ctx.studentId).order("created_at", { ascending: false }),
    ]);
    setIssuedCirculations(circulationsRes.data ?? []);
    setIssuedReservations(reservationsRes.data ?? []);
    setIssuedFines(finesRes.data ?? []);
    setIssuedLoading(false);
    setIssuedLoaded(true);
  }, [ctx, issuedLoaded]);

  useEffect(() => {
    if (activeTab === "issued") loadIssuedData();
  }, [activeTab, loadIssuedData]);

  const requestOrReserve = async (book) => {
    const supabase = createClient();
    const expires = new Date(Date.now() + 3 * 86400000).toISOString();
    const { error } = await supabase.from("book_reservations").insert({
      branch_id: ctx.branchId,
      book_id: book.id,
      student_id: ctx.studentId,
      status: "active",
      expires_at: expires,
    });
    if (error) {
      setMsg(error.message);
      return;
    }
    setMsg(`Request/Reservation placed for "${book.title}". Collect from your Librarian within 3 days.`);
  };

  const filtered = books.filter((b) => {
    const q = search.toLowerCase();
    const matchQ =
      (b.title ?? "").toLowerCase().includes(q) ||
      (b.authors?.name ?? "").toLowerCase().includes(q) ||
      (b.isbn ?? "").toLowerCase().includes(q);
    const matchC = catFilter === "all" || b.category_id === catFilter;
    return matchQ && matchC;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Library Book Catalog"
        description="Search books, check branch-wise availability, and place issue or reservation requests"
      />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Book views">
        {[["catalog", "Book Catalog"], ["issued", "Issued Books"]].map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            onClick={() => setActiveTab(id)}
            className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${activeTab === id ? "border-[#0b3d33] bg-[#0b3d33] text-white shadow-sm" : "border-[#dce8e4] bg-white text-[#526b65] hover:border-[#a9c9bc] hover:bg-[#f3f8f6] hover:text-[#0b3d33]"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === "catalog" ? (
        <>
      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">{msg}</div>}

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row">
        <div className="flex flex-1 items-center gap-2">
          <Search className="h-4 w-4 text-slate-400" />
          <input placeholder="Search by title, author, or ISBN..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full text-sm focus:outline-none" />
        </div>
        <PillSelect value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs">
          <option value="all">All Categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </PillSelect>
      </div>

      {loading ? <LoadingState /> : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((b) => {
            const branchCopies = (b.book_copies ?? []).filter((c) => c.branch_id === ctx?.branchId);
            const availInBranch = branchCopies.filter((c) => c.availability_status === "available").length;
            return (
              <div key={b.id} className="flex max-w-[440px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase text-indigo-600">{b.categories?.name ?? "General"}</span>
                    <StatusBadge status={availInBranch > 0 ? "available" : "issued"} />
                  </div>
                  <h3 className="mt-1 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <BookOpen className="h-4 w-4 shrink-0 text-slate-400" /> {b.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    By {b.authors?.name ?? "Unknown"} · {b.publishers?.name}
                  </p>
                  <p className="mt-2 text-xs text-slate-600">
                    In your branch: <strong>{availInBranch} available</strong> / {branchCopies.length} total
                  </p>
                </div>
                <button
                  onClick={() => requestOrReserve(b)}
                  className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#005F5B] py-2 text-xs font-semibold text-white hover:bg-[#004A47]"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" /> {availInBranch > 0 ? "Request Book Issue" : "Reserve Book"}
                </button>
              </div>
            );
          })}
        </div>
      )}
        </>
      ) : (
        issuedLoading ? <LoadingState /> : (
          <div className="space-y-6">
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                  <tr><th className="px-4 py-3">Book & Barcode</th><th className="px-4 py-3">Issued</th><th className="px-4 py-3">Due Date</th><th className="px-4 py-3">Returned</th><th className="px-4 py-3">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {issuedCirculations.length === 0 ? <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No book transactions yet.</td></tr> : issuedCirculations.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-semibold">{c.book_copies?.books?.title} <span className="font-mono text-slate-500">({c.book_copies?.barcode})</span></td>
                      <td className="px-4 py-3">{c.issued_at?.slice(0, 10)}</td>
                      <td className="px-4 py-3 font-medium">{c.due_date}</td>
                      <td className="px-4 py-3">{c.returned_at ? c.returned_at.slice(0, 10) : "—"}</td>
                      <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-xs">
                <h3 className="text-sm font-bold text-slate-900">Reservations & Issue Requests</h3>
                {issuedReservations.length === 0 ? <p className="text-slate-400">No reservations.</p> : issuedReservations.map((r) => (
                  <div key={r.id} className="flex justify-between border-b border-slate-100 py-2"><span className="font-medium">{r.books?.title}</span><StatusBadge status={r.status} /></div>
                ))}
              </div>
              <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-xs">
                <h3 className="text-sm font-bold text-slate-900">Book Fines</h3>
                {issuedFines.length === 0 ? <p className="text-slate-400">No fines.</p> : issuedFines.map((f) => (
                  <div key={f.id} className="flex justify-between border-b border-slate-100 py-2"><span className="capitalize">{f.fine_reason} — ₹{f.amount}</span><StatusBadge status={f.status} /></div>
                ))}
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
}
