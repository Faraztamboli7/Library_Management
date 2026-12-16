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
    </div>
  );
}
