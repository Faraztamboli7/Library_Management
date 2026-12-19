"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, BookMarked, RotateCcw, ShoppingCart, ChevronDown, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { logAudit } from "@/lib/audit";
import { triggerNotificationEvent } from "@/lib/notifications/client";
import { PageHeader, StatusBadge, Modal, LoadingState, PillSelect, StyledDropdown } from "@/components/ui";
export default function StaffBooksPage() {
    const { branchId, ctx } = useStaffContext();
    const [tab, setTab] = useState("copies");
    const [copies, setCopies] = useState([]);
    const [books, setBooks] = useState([]);
    const [circulations, setCirculations] = useState([]);
    const [purchases, setPurchases] = useState([]);
    const [reservations, setReservations] = useState([]);
    const [students, setStudents] = useState([]);
    const [dailyFine, setDailyFine] = useState(200);
    const [loanDays, setLoanDays] = useState(14);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [errorMsg, setErrorMsg] = useState("");
    const [expandedBooks, setExpandedBooks] = useState(() => new Set());
    const [showAddBook, setShowAddBook] = useState(false);
    const [showIssue, setShowIssue] = useState(false);
    const [showPurchase, setShowPurchase] = useState(false);
    const [returningCirculation, setReturningCirculation] = useState(null);
    const [returnCondition, setReturnCondition] = useState("good");
    const [returnError, setReturnError] = useState("");
    const [returnSaving, setReturnSaving] = useState(false);
    const [returnNotice, setReturnNotice] = useState("");
    const [bookForm, setBookForm] = useState({ title: "", isbn: "", edition: "1st", language: "Marathi", barcode_prefix: "BK-", copy_count: "1", rack: "Rack A1" });
    const [issueForm, setIssueForm] = useState({ student_id: "", book_copy_id: "", circulation_type: "issue", due_date: "" });
    const [purForm, setPurForm] = useState({ book_id: "", supplier_name: "", quantity: "5", unit_cost: "350", barcode_prefix: "PUR-" });
    const loadData = useCallback(async () => {
        if (!branchId)
            return;
        setLoading(true);
        const supabase = createClient();
        try {
            await supabase.rpc("sync_overdue_book_fines", { p_branch_id: branchId, p_student_id: null });
        } catch {
            // Ignore if migration 025 has not been applied yet
        }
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
        setDailyFine(Number(bsRes.data?.daily_fine_amount ?? 200));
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
            await triggerNotificationEvent({
                eventType: "book_issued",
                title: "Book issued to your account",
                message: `Due date: ${issueForm.due_date}. Please return on time to avoid overdue fines.`,
                branchId,
                studentId: issueForm.student_id,
                targetRoleCode: "student",
            });
        }
        setShowIssue(false);
        loadData();
    };
    const openReturnDialog = (circulation) => {
        setReturningCirculation(circulation);
        setReturnCondition("good");
        setReturnError("");
        setReturnNotice("");
    };
    const returnBook = async (e) => {
        e.preventDefault();
        if (!returningCirculation) return;

        setReturnSaving(true);
        setReturnError("");
        try {
            const supabase = createClient();
            const { data: fine, error } = await supabase.rpc("return_book_tx", {
                p_circulation_id: returningCirculation.id,
                p_condition: returnCondition,
            });
            if (error) {
                setReturnError(error.message);
                return;
            }

            const returnedBook = returningCirculation;
            const condition = returnCondition;
            const fineAmount = Number(fine ?? 0);
            await logAudit({
                branchId,
                action: "UPDATE",
                tableName: "book_circulations",
                recordId: returnedBook.id,
                newValues: { return_condition: condition, fine: fineAmount },
            });
            await triggerNotificationEvent({
                eventType: fineAmount > 0 ? "fine_imposed" : "book_returned",
                title: fineAmount > 0 ? `Book returned with overdue fine (₹${fineAmount})` : "Book returned successfully",
                message: fineAmount > 0
                    ? `${returnedBook.book_copies?.books?.title ?? "Book"} returned (${condition}). Overdue fine of ₹${fineAmount} recorded.`
                    : `${returnedBook.book_copies?.books?.title ?? "Book"} returned and marked ${condition}.`,
                branchId,
                studentId: returnedBook.student_id,
                targetRoleCode: "student",
            });
            setReturningCirculation(null);
            setReturnNotice(fineAmount > 0
                ? `Book returned. An unpaid overdue fine of ₹${fineAmount.toLocaleString("en-IN")} was recorded.`
                : `Book returned and marked ${condition}.`);
            await loadData();
        } catch (error) {
            setReturnError(error.message ?? "Could not complete the book return.");
        } finally {
            setReturnSaving(false);
        }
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
    const filteredCopies = copies.filter((c) => {
        const q = search.toLowerCase();
        return (c.books?.title ?? "").toLowerCase().includes(q) || (c.barcode ?? "").toLowerCase().includes(q) || (c.books?.isbn ?? "").toLowerCase().includes(q);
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
    return (<div className="space-y-4">
      <PageHeader title="Book Operations" description={`Manage inventory, purchases, issues & returns with automatic ₹${dailyFine}/day overdue fine (${loanDays}d loan)`} actions={<div className="flex flex-wrap gap-2">
            <button onClick={() => setShowPurchase(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <ShoppingCart className="h-3.5 w-3.5"/> Record Purchase
            </button>
            <button onClick={() => setShowAddBook(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Plus className="h-3.5 w-3.5"/> Add Book & Copies
            </button>
            <button onClick={() => { setErrorMsg(""); setShowIssue(true); }} className="inline-flex items-center gap-1.5 rounded-lg bg-[#005F5B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#004A47]">
              <BookMarked className="h-3.5 w-3.5"/> Issue Book
            </button>
          </div>}/>
      {returnNotice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{returnNotice}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-lg border border-slate-200 bg-white p-1">
          {["copies", "circulations", "purchases", "reservations"].map((t) => (<button key={t} onClick={() => setTab(t)} className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize ${tab === t ? "bg-[#005F5B] text-white" : "text-slate-600"}`}>
              {t === "copies" ? "Branch Stock" : t}
            </button>))}
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1">
          <Search className="h-4 w-4 text-slate-400"/>
          <input placeholder="Search title, ISBN, barcode..." value={search} onChange={(e) => setSearch(e.target.value)} className="text-xs focus:outline-none"/>
        </div>
      </div>

      {loading ? <LoadingState /> : tab === "copies" ? (<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="w-9 px-2 py-1.5"><span className="sr-only">Expand copies</span></th>
                <th className="px-3 py-1.5">Book Title</th>
                <th className="px-3 py-1.5">Total Copies</th>
                <th className="px-3 py-1.5">Available</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {Array.from(groupedCopies, ([key, group]) => {
                const expanded = expandedBooks.has(key);
                const availableCount = group.copies.filter((copy) => copy.availability_status === "available").length;
                const toggle = () => toggleBook(key);
                return (<React.Fragment key={key}>
                  <tr onClick={toggle} className="cursor-pointer hover:bg-slate-50">
                    <td className="px-2 py-1.5">
                      <button type="button" onClick={(event) => { event.stopPropagation(); toggle(); }} aria-expanded={expanded} aria-label={`${expanded ? "Collapse" : "Expand"} ${group.title} copies`} className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800">
                        {expanded ? <ChevronDown className="h-4 w-4"/> : <ChevronRight className="h-4 w-4"/>}
                      </button>
                    </td>
                    <td className="px-3 py-1.5">
                      <button type="button" onClick={(event) => { event.stopPropagation(); toggle(); }} aria-expanded={expanded} className="text-left font-semibold text-slate-900 hover:text-[#005F5B]">{group.title}</button>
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
        </div>) : tab === "circulations" ? (<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-1.5">Student</th>
                <th className="px-3 py-1.5">Book & Barcode</th>
                <th className="px-3 py-1.5">Due Date</th>
                <th className="px-3 py-1.5">Status</th>
                <th className="px-3 py-1.5 text-right">Return</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {circulations.map((c) => (<tr key={c.id}>
                  <td className="px-3 py-1.5 font-semibold">{c.students?.users?.full_name} ({c.students?.enrollment_no})</td>
                  <td className="px-3 py-1.5">{c.book_copies?.books?.title} · <span className="font-mono">{c.book_copies?.barcode}</span></td>
                  <td className="px-3 py-1.5">{c.due_date}</td>
                  <td className="px-3 py-1.5"><StatusBadge status={c.status}/></td>
                  <td className="px-3 py-1.5 text-right">
                    {c.status !== "returned" && (<button onClick={() => openReturnDialog(c)} className="inline-flex items-center gap-1 rounded bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100">
                        <RotateCcw className="h-3 w-3"/> Return Book
                      </button>)}
                  </td>
                </tr>))}
            </tbody>
          </table>
        </div>) : tab === "purchases" ? (<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-1.5">Date</th>
                <th className="px-3 py-1.5">Book</th>
                <th className="px-3 py-1.5">Supplier</th>
                <th className="px-3 py-1.5">Qty</th>
                <th className="px-3 py-1.5">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchases.map((p) => (<tr key={p.id}>
                  <td className="px-3 py-1.5">{p.purchase_date}</td>
                  <td className="px-3 py-1.5 font-semibold">{p.books?.title}</td>
                  <td className="px-3 py-1.5">{p.supplier_name}</td>
                  <td className="px-3 py-1.5">{p.quantity}</td>
                  <td className="px-3 py-1.5 font-bold">₹{p.total_cost}</td>
                </tr>))}
            </tbody>
          </table>
        </div>) : (<div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          {reservations.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-slate-400">No active reservations.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Book</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Reserved At</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reservations.map((reservation) => (
                    <tr key={reservation.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">{reservation.books?.title ?? "—"}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{reservation.students?.users?.full_name ?? "—"}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">{reservation.students?.enrollment_no ?? ""}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {reservation.reserved_at ? new Date(reservation.reserved_at).toLocaleString() : "—"}
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={reservation.status}/></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>)}

      <Modal open={showIssue} onClose={() => setShowIssue(false)} title="Issue / Rent Book" maxWidth="max-w-md">
        <form onSubmit={issueBook} className="space-y-4 text-sm">
          {errorMsg && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-700">{errorMsg}</div>}
          <label className="block min-w-0 space-y-1.5 text-xs font-medium text-slate-600">
            Approved student
            <StyledDropdown
              required
              label="Approved student"
              value={issueForm.student_id}
              onChange={(value) => {
                setErrorMsg("");
                setIssueForm({ ...issueForm, student_id: value });
              }}
              className="w-full"
              options={[
                { value: "", label: "Select approved student..." },
                ...students.map((student) => ({
                  value: student.id,
                  label: `${student.users?.full_name ?? "Student"} — ${student.enrollment_no}`,
                })),
              ]}
            />
          </label>
          <label className="block min-w-0 space-y-1.5 text-xs font-medium text-slate-600">
            Available book copy
            <StyledDropdown
              required
              label="Available book copy"
              value={issueForm.book_copy_id}
              onChange={(value) => setIssueForm({ ...issueForm, book_copy_id: value })}
              className="w-full"
              options={[
                { value: "", label: "Select available book copy..." },
                ...copies
                  .filter((copy) => copy.availability_status === "available")
                  .map((copy) => ({
                    value: copy.id,
                    label: `${copy.barcode} — ${copy.books?.title ?? "Untitled book"}`,
                  })),
              ]}
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block min-w-0 space-y-1.5 text-xs font-medium text-slate-600">
              Issue type
              <StyledDropdown
                label="Issue type"
                value={issueForm.circulation_type}
                onChange={(value) => setIssueForm({ ...issueForm, circulation_type: value })}
                className="w-full"
                options={[
                  { value: "issue", label: "Standard Issue" },
                  { value: "rental", label: "Paid Rental" },
                ]}
              />
            </label>
            <label className="block min-w-0 space-y-1.5 text-xs font-medium text-slate-600">
              Due date
              <input type="date" required value={issueForm.due_date} onChange={(e) => setIssueForm({ ...issueForm, due_date: e.target.value })} className="min-h-11 w-full rounded-xl border border-[#d5e2dd] bg-white px-3 py-2 text-sm text-[#0B3D33]"/>
            </label>
          </div>
          <button type="submit" className="w-full rounded-xl bg-[#005F5B] py-3 text-sm font-semibold text-white transition hover:bg-[#004A47]">Issue Book</button>
        </form>
      </Modal>

      <Modal
        open={!!returningCirculation}
        onClose={() => { if (!returnSaving) setReturningCirculation(null); }}
        title="Complete Book Return"
        maxWidth="max-w-md"
      >
        {returningCirculation && (() => {
          const [year, month, day] = returningCirculation.due_date.split("-").map(Number);
          const dueTimestamp = Date.UTC(year, month - 1, day);
          const now = new Date();
          const todayTimestamp = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
          const daysLate = Math.max(0, Math.floor((todayTimestamp - dueTimestamp) / 86400000));
          const fineEstimate = daysLate * dailyFine;
          return (
            <form onSubmit={returnBook} className="space-y-4 text-sm">
              {returnError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{returnError}</p>}
              <div className="rounded-lg bg-slate-50 p-3 text-xs">
                <p><span className="text-slate-500">Student:</span> <strong>{returningCirculation.students?.users?.full_name} ({returningCirculation.students?.enrollment_no})</strong></p>
                <p className="mt-1"><span className="text-slate-500">Book:</span> <strong>{returningCirculation.book_copies?.books?.title}</strong></p>
                <p className="mt-1"><span className="text-slate-500">Barcode:</span> <strong className="font-mono">{returningCirculation.book_copies?.barcode}</strong></p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Returned condition *</label>
                <PillSelect required value={returnCondition} onChange={(event) => setReturnCondition(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                  <option value="good">Good — ready to lend</option>
                  <option value="fair">Fair — worn but usable</option>
                  <option value="damaged">Damaged — send to maintenance</option>
                  <option value="lost">Lost — keep out of circulation</option>
                </PillSelect>
                {(returnCondition === "damaged" || returnCondition === "lost") && (
                  <p className="mt-1.5 text-xs text-amber-700">This copy will be marked unavailable and won’t be offered for another issue.</p>
                )}
              </div>
              <div className="rounded-lg border border-slate-200 p-3 text-xs">
                <p className="flex justify-between"><span className="text-slate-500">Due date</span><strong>{returningCirculation.due_date}</strong></p>
                {daysLate > 0 ? (
                  <>
                    <p className="mt-1 flex justify-between"><span className="text-slate-500">Days overdue</span><strong>{daysLate}</strong></p>
                    <p className="mt-1 flex justify-between"><span className="text-slate-500">Estimated overdue fine</span><strong>₹{fineEstimate.toLocaleString("en-IN")}</strong></p>
                  </>
                ) : <p className="mt-1 text-emerald-700">Returned on time — no overdue fine.</p>}
              </div>
              <p className="text-[11px] text-slate-500">The final overdue fine uses the branch’s daily fine setting. Damage or loss charges are not added automatically.</p>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" disabled={returnSaving} onClick={() => setReturningCirculation(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 disabled:opacity-50">Cancel</button>
                <button type="submit" disabled={returnSaving} className="rounded-lg bg-[#005F5B] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
                  {returnSaving ? "Processing..." : "Confirm Return"}
                </button>
              </div>
            </form>
          );
        })()}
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
          <button type="submit" className="w-full rounded-lg bg-[#005F5B] py-2 text-xs font-semibold text-white">Save Book & Copies</button>
        </form>
      </Modal>

      <Modal open={showPurchase} onClose={() => setShowPurchase(false)} title="Record Book Purchase (Auto-Updates Stock)" maxWidth="max-w-md">
        <form onSubmit={recordPurchase} className="space-y-3 text-sm">
          <PillSelect required value={purForm.book_id} onChange={(e) => setPurForm({ ...purForm, book_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            {books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
          </PillSelect>
          <input required placeholder="Supplier Name *" value={purForm.supplier_name} onChange={(e) => setPurForm({ ...purForm, supplier_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <div className="grid grid-cols-2 gap-3">
            <input type="number" min="1" required placeholder="Quantity" value={purForm.quantity} onChange={(e) => setPurForm({ ...purForm, quantity: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
            <input type="number" min="0" required placeholder="Unit Cost (₹)" value={purForm.unit_cost} onChange={(e) => setPurForm({ ...purForm, unit_cost: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <button type="submit" className="w-full rounded-lg bg-[#005F5B] py-2 text-xs font-semibold text-white">Save Purchase & Generate Stock</button>
        </form>
      </Modal>
    </div>);
}
