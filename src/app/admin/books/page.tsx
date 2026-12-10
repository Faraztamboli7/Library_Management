"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BookOpen, Search, Eye } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, StatusBadge, LoadingState, EmptyState, StatCard } from "@/components/ui";

export default function BooksMonitoringPage() {
  const [tab, setTab] = useState<"catalog" | "copies" | "circulations" | "purchases">("catalog");
  const [books, setBooks] = useState<any[]>([]);
  const [copies, setCopies] = useState<any[]>([]);
  const [circulations, setCirculations] = useState<any[]>([]);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");

  const loadData = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const [bkRes, cpRes, circRes, purRes, brRes] = await Promise.all([
      supabase.from("books").select("*, categories(name), authors(name), publishers(name), book_copies(id, branch_id, availability_status, condition)").is("deleted_at", null),
      supabase.from("book_copies").select("*, books(title, isbn), branches(code, name)").is("deleted_at", null).order("created_at", { ascending: false }),
      supabase.from("book_circulations").select("*, branches(code), students(enrollment_no, users(full_name)), book_copies(barcode, books(title))").order("issued_at", { ascending: false }).limit(50),
      supabase.from("book_purchases").select("*, branches(code), books(title)").order("purchase_date", { ascending: false }).limit(50),
      supabase.from("branches").select("id, code, name").is("deleted_at", null),
    ]);
    setBooks(bkRes.data ?? []);
    setCopies(cpRes.data ?? []);
    setCirculations(circRes.data ?? []);
    setPurchases(purRes.data ?? []);
    setBranches(brRes.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredCopies = copies.filter((c) => {
    const q = search.toLowerCase();
    const matchesQ = (c.books?.title ?? "").toLowerCase().includes(q) || (c.barcode ?? "").toLowerCase().includes(q);
    const matchesB = branchFilter === "all" || c.branch_id === branchFilter;
    return matchesQ && matchesB;
  });

  const availCount = filteredCopies.filter((c) => c.availability_status === "available").length;
  const issuedCount = filteredCopies.filter((c) => c.availability_status === "issued").length;
  const reservedCount = filteredCopies.filter((c) => c.availability_status === "reserved").length;
  const damagedLostCount = filteredCopies.filter((c) => ["damaged", "lost"].includes(c.condition)).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Book Management (Read-Only Monitoring)"
        description="Owner centralized monitoring of catalog, branch-wise stock, purchase history & circulations. Librarians manage daily issues/returns."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            <Eye className="h-3.5 w-3.5" /> Read-Only Monitoring Mode
          </span>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard title="Available Copies" value={availCount} icon={BookOpen} color="emerald" />
        <StatCard title="Issued Copies" value={issuedCount} icon={BookOpen} color="amber" />
        <StatCard title="Reserved Copies" value={reservedCount} icon={BookOpen} color="indigo" />
        <StatCard title="Damaged / Lost" value={damagedLostCount} icon={BookOpen} color="rose" />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap rounded-lg border border-slate-200 bg-white p-1">
          {(["catalog", "copies", "circulations", "purchases"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize ${tab === t ? "bg-blue-600 text-white" : "text-slate-600"}`}>
              {t === "catalog" ? "Book Catalog" : t === "copies" ? "Branch Stock" : t === "circulations" ? "Issue & Return History" : "Purchase History"}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5">
            <Search className="h-4 w-4 text-slate-400" />
            <input type="text" placeholder="Search title or barcode..." value={search} onChange={(e) => setSearch(e.target.value)} className="text-xs focus:outline-none" />
          </div>
          <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs">
            <option value="all">All Branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState />
      ) : tab === "catalog" ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Book Title & ISBN</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Author / Publisher</th>
                <th className="px-4 py-3">MPSC</th>
                <th className="px-4 py-3">Total Copies</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {books.filter((b) => b.title.toLowerCase().includes(search.toLowerCase())).map((b) => (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{b.title}</p>
                    <p className="text-slate-500">ISBN: {b.isbn ?? "—"} · {b.edition}</p>
                  </td>
                  <td className="px-4 py-3">{b.categories?.name ?? "—"}</td>
                  <td className="px-4 py-3">{b.authors?.name ?? "—"} · <span className="text-slate-500">{b.publishers?.name}</span></td>
                  <td className="px-4 py-3">{b.is_mpsc_recommended ? <StatusBadge status="approved" /> : "—"}</td>
                  <td className="px-4 py-3 font-bold">{(b.book_copies ?? []).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === "copies" ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Barcode</th>
                <th className="px-4 py-3">Book</th>
                <th className="px-4 py-3">Branch & Rack</th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3">Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredCopies.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-mono font-semibold">{c.barcode}</td>
                  <td className="px-4 py-3 font-medium">{c.books?.title}</td>
                  <td className="px-4 py-3">{c.branches?.code} · {c.rack_location ?? "—"}</td>
                  <td className="px-4 py-3"><StatusBadge status={c.condition} /></td>
                  <td className="px-4 py-3"><StatusBadge status={c.availability_status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === "circulations" ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Book & Barcode</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {circulations.map((circ) => (
                <tr key={circ.id}>
                  <td className="px-4 py-3 font-semibold">{circ.students?.users?.full_name} ({circ.students?.enrollment_no})</td>
                  <td className="px-4 py-3">{circ.book_copies?.books?.title} · <span className="font-mono">{circ.book_copies?.barcode}</span></td>
                  <td className="px-4 py-3">{circ.branches?.code}</td>
                  <td className="px-4 py-3">{circ.due_date}</td>
                  <td className="px-4 py-3"><StatusBadge status={circ.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : purchases.length === 0 ? (
        <EmptyState title="No book purchases recorded yet" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Book</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Total Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {purchases.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">{p.purchase_date}</td>
                  <td className="px-4 py-3">{p.branches?.code}</td>
                  <td className="px-4 py-3 font-semibold">{p.books?.title}</td>
                  <td className="px-4 py-3">{p.supplier_name}</td>
                  <td className="px-4 py-3">{p.quantity}</td>
                  <td className="px-4 py-3 font-bold">₹{Number(p.total_cost).toLocaleString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
