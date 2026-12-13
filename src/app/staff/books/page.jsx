"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, BookMarked, RotateCcw, ShoppingCart, ChevronDown, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { logAudit } from "@/lib/audit";
import { StatusBadge, Modal, LoadingState, EmptyState } from "@/components/ui";
export default function StaffBooksPage() {
    const { branchId, ctx } = useStaffContext();
    const [tab, setTab] = useState("copies");
    const [copies, setCopies] = useState([]);
    const [books, setBooks] = useState([]);
    const [circulations, setCirculations] = useState([]);
    const [purchases, setPurchases] = useState([]);
    const [reservations, setReservations] = useState([]);
    const [students, setStudents] = useState([]);
    const [dailyFine, setDailyFine] = useState(10);
    const [loanDays, setLoanDays] = useState(14);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [errorMsg, setErrorMsg] = useState("");
    const [expandedBooks, setExpandedBooks] = useState(() => new Set());
    const [showAddBook, setShowAddBook] = useState(false);
    const [showIssue, setShowIssue] = useState(false);
    const [showPurchase, setShowPurchase] = useState(false);
    const [bookForm, setBookForm] = useState({ title: "", isbn: "", edition: "1st", language: "Marathi", barcode_prefix: "BK-", copy_count: "1", rack: "Rack A1" });
    const [issueForm, setIssueForm] = useState({ student_id: "", book_copy_id: "", circulation_type: "issue", due_date: "" });
    const [purForm, setPurForm] = useState({ book_id: "", supplier_name: "", quantity: "5", unit_cost: "350", barcode_prefix: "PUR-" });
    const loadData = useCallback(async () => {
        if (!branchId)
            return;
        setLoading(true);
        const supabase = createClient();
        const [cpRes, bkRes, ciRes, puRes, reRes, stRes, bsRes] = await Promise.all([
            supabase.from("book_copies").select("*, books(id, title, isbn, authors(name))").eq("branch_id", branchId).is("deleted_at", null).order("created_at", { ascending: false }),
            supabase.from("books").select("id, title, isbn").is("deleted_at", null).order("title"),
            supabase.from("book_circulations").select("*, students(enrollment_no, users(full_name)), book_copies(barcode, books(title))").eq("branch_id", branchId).order("issued_at", { ascending: false }),
            supabase.from("book_purchases").select("*, books(title)").eq("branch_id", branchId).order("purchase_date", { ascending: false }),
            supabase.from("book_reservations").select("*, books(title), students(enrollment_no, users(full_name))").eq("branch_id", branchId).order("reserved_at", { ascending: false }),
            supabase.from("students").select("id, enrollment_no, users(full_name), memberships(status, end_date)").eq("branch_id", branchId).eq("status", "approved").is("deleted_at", null),
            supabase.from("branch_settings").select("daily_fine_amount, loan_duration_days").eq("branch_id", branchId).maybeSingle(),
        ]);
        setCopies(cpRes.data ?? []);
        const bks = bkRes.data ?? [];
        setBooks(bks);
        setCirculations(ciRes.data ?? []);
        setPurchases(puRes.data ?? []);
        setReservations(reRes.data ?? []);
        setStudents(stRes.data ?? []);
        const lDays = bsRes.data?.loan_duration_days ?? 14;
        setDailyFine(Number(bsRes.data?.daily_fine_amount ?? 10));
        setLoanDays(lDays);
        const due = new Date();
        due.setDate(due.getDate() + lDays);
        setIssueForm((f) => ({ ...f, due_date: f.due_date || due.toISOString().slice(0, 10) }));
        if (bks.length > 0 && !purForm.book_id)
            setPurForm((p) => ({ ...p, book_id: bks[0].id }));
        setLoading(false);
    }, [branchId, purForm.book_id]);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const addBookAndCopies = async (e) => {
        e.preventDefault();
        const supabase = createClient();
        const { data: bk } = await supabase
            .from("books")
            .insert({ title: bookForm.title, isbn: bookForm.isbn || null, edition: bookForm.edition, language: bookForm.language })
            .select()
            .single();
        if (bk) {
            const count = Number(bookForm.copy_count);
            const copyRows = Array.from({ length: count }, (_, i) => ({
                book_id: bk.id,
                branch_id: branchId,
                barcode: `${bookForm.barcode_prefix}${Date.now().toString().slice(-4)}-${i + 1}`,
                rack_location: bookForm.rack,
                condition: "new",
                availability_status: "available",
            }));
            await supabase.from("book_copies").insert(copyRows);
            await logAudit({ branchId, action: "INSERT", tableName: "books", recordId: bk.id });
        }
        setShowAddBook(false);
        loadData();
    };
    const issueBook = async (e) => {
        e.preventDefault();
        setErrorMsg("");
        const stu = students.find((s) => s.id === issueForm.student_id);
        const hasActiveMem = (stu?.memberships ?? []).some((m) => m.status === "active" && m.end_date >= new Date().toISOString().slice(0, 10));
        if (!hasActiveMem) {
            setErrorMsg("Cannot issue book: Student does not have an active membership.");
            return;
        }
        const supabase = createClient();
        const { data: copy } = await supabase.from("book_copies").select("availability_status").eq("id", issueForm.book_copy_id).single();
        if (!copy || copy.availability_status !== "available") {
            setErrorMsg("Book copy is not available.");
            return;
        }
        const { data: circ } = await supabase
            .from("book_circulations")
            .insert({
            branch_id: branchId,
            book_copy_id: issueForm.book_copy_id,
            student_id: issueForm.student_id,
            circulation_type: issueForm.circulation_type,
            due_date: issueForm.due_date,
            status: "issued",
            issued_by: ctx?.userId,
        })
            .select()
            .single();
        if (circ) {
            await supabase
                .from("book_copies")
                .update({ availability_status: issueForm.circulation_type === "rental" ? "rented" : "issued" })
                .eq("id", issueForm.book_copy_id);
            await logAudit({ branchId, action: "INSERT", tableName: "book_circulations", recordId: circ.id });
        }
        setShowIssue(false);
        loadData();
    };
    const returnBook = async (c) => {
        const supabase = createClient();
        const today = new Date();
        const due = new Date(c.due_date);
        const daysLate = Math.max(0, Math.floor((today.getTime() - due.getTime()) / 86400000));
        const fine = daysLate * dailyFine;
        await supabase.from("book_circulations").update({ returned_at: new Date().toISOString(), status: "returned", returned_to: ctx?.userId }).eq("id", c.id);
        await supabase.from("book_copies").update({ availability_status: "available" }).eq("id", c.book_copy_id);
        if (fine > 0) {
            await supabase.from("book_fines").insert({
                branch_id: branchId,
                circulation_id: c.id,
                student_id: c.student_id,
                fine_reason: "overdue",
                amount: fine,
                status: "unpaid",
            });
        }
        await logAudit({ branchId, action: "UPDATE", tableName: "book_circulations", recordId: c.id, newValues: { fine } });
        loadData();
    };
    const recordPurchase = async (e) => {
        e.preventDefault();
        const supabase = createClient();
        const qty = Number(purForm.quantity);
        await supabase.from("book_purchases").insert({
            branch_id: branchId,
            book_id: purForm.book_id,
            supplier_name: purForm.supplier_name,
            quantity: qty,
            unit_cost: Number(purForm.unit_cost),
            recorded_by: ctx?.userId,
        });
        const copyRows = Array.from({ length: qty }, (_, i) => ({
            book_id: purForm.book_id,
            branch_id: branchId,
            barcode: `${purForm.barcode_prefix}${Date.now().toString().slice(-4)}-${i + 1}`,
            condition: "new",
            availability_status: "available",
        }));
        await supabase.from("book_copies").insert(copyRows);
        setShowPurchase(false);
        loadData();
    };
    const query = search.trim().toLowerCase();
    const filteredCopies = copies.filter((c) => {
        return (c.books?.title ?? "").toLowerCase().includes(query) || (c.barcode ?? "").toLowerCase().includes(query) || (c.books?.isbn ?? "").toLowerCase().includes(query);
    });
    const groupedCopies = filteredCopies.reduce((groups, copy) => {
        const rawTitle = copy.books?.title?.trim();
        const title = rawTitle || "Untitled book";
        const key = rawTitle ? rawTitle.toLowerCase() : `untitled:${copy.book_id ?? copy.id}`;
        const group = groups.get(key) ?? { title, copies: [] };
        group.copies.push(copy);
        groups.set(key, group);
        return groups;
    }, new Map());
    const filteredCirculations = circulations.filter((circulation) => [
        circulation.students?.users?.full_name,
        circulation.students?.enrollment_no,
        circulation.book_copies?.books?.title,
        circulation.book_copies?.barcode,
        circulation.status,
    ].some((value) => String(value ?? "").toLowerCase().includes(query)));
    const filteredPurchases = purchases.filter((purchase) => [
        purchase.books?.title,
        purchase.supplier_name,
        purchase.purchase_date,
    ].some((value) => String(value ?? "").toLowerCase().includes(query)));
    const filteredReservations = reservations.filter((reservation) => [
        reservation.books?.title,
        reservation.students?.users?.full_name,
        reservation.students?.enrollment_no,
        reservation.status,
    ].some((value) => String(value ?? "").toLowerCase().includes(query)));
    const tabLabels = { copies: "Branch Stock", circulations: "Circulations", purchases: "Purchases", reservations: "Reservations" };
    const tabCounts = {
        copies: groupedCopies.size,
        circulations: filteredCirculations.length,
        purchases: filteredPurchases.length,
        reservations: filteredReservations.length,
    };
    const sectionTitle = tab === "copies" ? "Books" : tabLabels[tab];
    const toggleBook = (key) => {
        setExpandedBooks((current) => {
            const next = new Set(current);
            if (next.has(key))
                next.delete(key);
            else
                next.add(key);
            return next;
        });
    };
    return (<div className="min-w-0">
      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-100 p-4 sm:p-5">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold text-slate-800">{sectionTitle} <span className="font-normal text-slate-400">({tabCounts[tab]})</span></h2>
              <label className="flex w-full items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm sm:w-64">
                <Search className="h-4 w-4 shrink-0 text-slate-400"/>
                <input type="search" placeholder="Search title, ISBN, barcode..." value={search} onChange={(e) => setSearch(e.target.value)} className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none" aria-label="Search book records"/>
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1" role="tablist" aria-label="Book operations">
                {["copies", "circulations", "purchases", "reservations"].map((t) => (<button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${tab === t ? "bg-[#233044] text-white" : "text-slate-600 hover:bg-gray-100"}`}>
                    {tabLabels[t]}
                  </button>))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setShowPurchase(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-gray-50">
                  <ShoppingCart className="h-3.5 w-3.5"/> Record Purchase
                </button>
                <button type="button" onClick={() => setShowAddBook(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-gray-50">
                  <Plus className="h-3.5 w-3.5"/> Add Book & Copies
                </button>
                <button type="button" onClick={() => { setErrorMsg(""); setShowIssue(true); }} className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E293B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                  <BookMarked className="h-3.5 w-3.5"/> Issue Book
                </button>
              </div>
            </div>
          </div>
        </div>
      {loading ? <div className="p-5"><LoadingState /></div> : tab === "copies" ? groupedCopies.size === 0 ? (<div className="p-5"><EmptyState title="No books found" description={query ? "Try a different title, ISBN, or barcode." : "Books added to this branch will appear here."}/></div>) : (<div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-9 px-2 py-1.5"><span className="sr-only">Expand copies</span></th>
                <th className="px-3 py-1.5">Book Title</th>
                <th className="px-3 py-1.5">Total Copies</th>
                <th className="px-3 py-1.5">Available</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {Array.from(groupedCopies, ([key, group]) => {
                const expanded = expandedBooks.has(key);
                const availableCount = group.copies.filter((copy) => copy.availability_status === "available").length;
                const toggle = () => toggleBook(key);
                return (<React.Fragment key={key}>
                  <tr onClick={toggle} className="cursor-pointer transition-colors hover:bg-gray-50/50">
                    <td className="px-2 py-1.5">
                      <button type="button" onClick={(event) => { event.stopPropagation(); toggle(); }} aria-expanded={expanded} aria-label={`${expanded ? "Collapse" : "Expand"} ${group.title} copies`} className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800">
                        {expanded ? <ChevronDown className="h-4 w-4"/> : <ChevronRight className="h-4 w-4"/>}
                      </button>
                    </td>
                    <td className="px-3 py-1.5">
                      <button type="button" onClick={(event) => { event.stopPropagation(); toggle(); }} aria-expanded={expanded} className="text-left font-semibold text-slate-900 hover:text-[#01526D]">{group.title}</button>
                    </td>
                    <td className="px-3 py-1.5 font-medium text-slate-700">{group.copies.length}</td>
                    <td className="px-3 py-1.5">
                      <span className={`inline-flex rounded-full border px-2 py-0.5 font-medium ${availableCount ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
                        {availableCount} Available
                      </span>
                    </td>
                  </tr>
                  {expanded && <tr>
                    <td colSpan={4} className="bg-slate-50/70 px-4 py-2">
                      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                        <table className="min-w-full divide-y divide-slate-100 text-left text-[11px]">
                          <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                            <tr>
                              <th className="px-3 py-1.5">Barcode</th>
                              <th className="px-3 py-1.5">Condition</th>
                              <th className="px-3 py-1.5">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {group.copies.map((copy) => (<tr key={copy.id}>
                              <td className="px-3 py-1.5 font-mono font-medium text-slate-800">{copy.barcode}</td>
                              <td className="px-3 py-1.5"><StatusBadge status={copy.condition}/></td>
                              <td className="px-3 py-1.5"><StatusBadge status={copy.availability_status}/></td>
                            </tr>))}
                          </tbody>
                        </table>
                      </div>
                    </td>
                  </tr>}
                </React.Fragment>);
              })}
            </tbody>
          </table>
        </div>) : tab === "circulations" ? filteredCirculations.length === 0 ? <div className="p-5"><EmptyState title="No circulation records found"/></div> : (<div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3 py-1.5">Student</th>
                <th className="px-3 py-1.5">Book & Barcode</th>
                <th className="px-3 py-1.5">Due Date</th>
                <th className="px-3 py-1.5">Status</th>
                <th className="px-3 py-1.5 text-right">Return</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {filteredCirculations.map((c) => (<tr key={c.id} className="transition-colors hover:bg-gray-50/50">
                  <td className="px-3 py-1.5 font-semibold">{c.students?.users?.full_name} ({c.students?.enrollment_no})</td>
                  <td className="px-3 py-1.5">{c.book_copies?.books?.title} · <span className="font-mono">{c.book_copies?.barcode}</span></td>
                  <td className="px-3 py-1.5">{c.due_date}</td>
                  <td className="px-3 py-1.5"><StatusBadge status={c.status}/></td>
                  <td className="px-3 py-1.5 text-right">
                    {c.status !== "returned" && (<button onClick={() => returnBook(c)} className="inline-flex items-center gap-1 rounded bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100">
                        <RotateCcw className="h-3 w-3"/> Return Book
                      </button>)}
                  </td>
                </tr>))}
            </tbody>
          </table>
        </div>) : tab === "purchases" ? filteredPurchases.length === 0 ? <div className="p-5"><EmptyState title="No purchase records found"/></div> : (<div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3 py-1.5">Date</th>
                <th className="px-3 py-1.5">Book</th>
                <th className="px-3 py-1.5">Supplier</th>
                <th className="px-3 py-1.5">Qty</th>
                <th className="px-3 py-1.5">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {filteredPurchases.map((p) => (<tr key={p.id} className="transition-colors hover:bg-gray-50/50">
                  <td className="px-3 py-1.5">{p.purchase_date}</td>
                  <td className="px-3 py-1.5 font-semibold">{p.books?.title}</td>
                  <td className="px-3 py-1.5">{p.supplier_name}</td>
                  <td className="px-3 py-1.5">{p.quantity}</td>
                  <td className="px-3 py-1.5 font-bold">₹{p.total_cost}</td>
                </tr>))}
            </tbody>
          </table>
        </div>) : (<div className="p-5">
          {filteredReservations.length === 0 ? <EmptyState title="No reservations found"/> : filteredReservations.map((r) => (<div key={r.id} className="flex justify-between border-b border-gray-100 py-2 text-sm hover:bg-gray-50/50">
              <span>{r.books?.title} — {r.students?.users?.full_name}</span>
              <StatusBadge status={r.status}/>
            </div>))}
        </div>)}
      </section>

      <Modal open={showIssue} onClose={() => setShowIssue(false)} title="Issue / Rent Book" maxWidth="max-w-md">
        <form onSubmit={issueBook} className="space-y-3 text-sm">
          {errorMsg && <div className="rounded bg-rose-50 p-2 text-xs text-rose-700">{errorMsg}</div>}
          <select required value={issueForm.student_id} onChange={(e) => setIssueForm({ ...issueForm, student_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            <option value="">Select Approved Student...</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.users?.full_name} ({s.enrollment_no})</option>)}
          </select>
          <select required value={issueForm.book_copy_id} onChange={(e) => setIssueForm({ ...issueForm, book_copy_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            <option value="">Select Available Book Copy...</option>
            {copies.filter((c) => c.availability_status === "available").map((c) => (<option key={c.id} value={c.id}>{c.barcode} — {c.books?.title}</option>))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <select value={issueForm.circulation_type} onChange={(e) => setIssueForm({ ...issueForm, circulation_type: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
              <option value="issue">Standard Issue</option>
              <option value="rental">Paid Rental</option>
            </select>
            <input type="date" required value={issueForm.due_date} onChange={(e) => setIssueForm({ ...issueForm, due_date: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <button type="submit" className="w-full rounded-lg bg-[#01526D] py-2 text-xs font-semibold text-white">Issue Book</button>
        </form>
      </Modal>

      <Modal open={showAddBook} onClose={() => setShowAddBook(false)} title="Add New Book & Branch Copies" maxWidth="max-w-md">
        <form onSubmit={addBookAndCopies} className="space-y-3 text-sm">
          <input required placeholder="Book Title *" value={bookForm.title} onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="ISBN" value={bookForm.isbn} onChange={(e) => setBookForm({ ...bookForm, isbn: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
            <input placeholder="Language" value={bookForm.language} onChange={(e) => setBookForm({ ...bookForm, language: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
            <input placeholder="Barcode Prefix" value={bookForm.barcode_prefix} onChange={(e) => setBookForm({ ...bookForm, barcode_prefix: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
            <input type="number" min="1" max="50" placeholder="Copies" value={bookForm.copy_count} onChange={(e) => setBookForm({ ...bookForm, copy_count: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <button type="submit" className="w-full rounded-lg bg-[#01526D] py-2 text-xs font-semibold text-white">Save Book & Copies</button>
        </form>
      </Modal>

      <Modal open={showPurchase} onClose={() => setShowPurchase(false)} title="Record Book Purchase (Auto-Updates Stock)" maxWidth="max-w-md">
        <form onSubmit={recordPurchase} className="space-y-3 text-sm">
          <select required value={purForm.book_id} onChange={(e) => setPurForm({ ...purForm, book_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            {books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
          </select>
          <input required placeholder="Supplier Name *" value={purForm.supplier_name} onChange={(e) => setPurForm({ ...purForm, supplier_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <div className="grid grid-cols-2 gap-3">
            <input type="number" min="1" required placeholder="Quantity" value={purForm.quantity} onChange={(e) => setPurForm({ ...purForm, quantity: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
            <input type="number" min="0" required placeholder="Unit Cost (₹)" value={purForm.unit_cost} onChange={(e) => setPurForm({ ...purForm, unit_cost: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <button type="submit" className="w-full rounded-lg bg-[#01526D] py-2 text-xs font-semibold text-white">Save Purchase & Generate Stock</button>
        </form>
      </Modal>
    </div>);
}
