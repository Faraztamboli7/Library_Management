"use client";
import React, { useCallback, useEffect, useState } from "react";
import { BookOpen, BookCopy, BookCheck, TriangleAlert, Search, Eye } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, StatusBadge, LoadingState, EmptyState, StatCard, PillSelect } from "@/components/ui";

const TABS = [
  { id: "catalog", label: "Book catalog" },
  { id: "copies", label: "Branch stock" },
  { id: "circulations", label: "Issue & return history" },
  { id: "purchases", label: "Purchase history" },
];

const TABLE_HEAD = "bg-[#f6faf9] text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500";
const TABLE_CELL = "px-4 py-3.5";

export default function BooksMonitoringPage() {
  const [tab, setTab] = useState("catalog");
  const [books, setBooks] = useState([]);
  const [copies, setCopies] = useState([]);
  const [circulations, setCirculations] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [branches, setBranches] = useState([]);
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

  const query = search.trim().toLowerCase();
  const scopedCopies = copies.filter((copy) => branchFilter === "all" || copy.branch_id === branchFilter);
  const filteredCopies = scopedCopies.filter((copy) =>
    (copy.books?.title ?? "").toLowerCase().includes(query) ||
    (copy.barcode ?? "").toLowerCase().includes(query)
  );
  const availCount = scopedCopies.filter((copy) => copy.availability_status === "available").length;
  const issuedCount = scopedCopies.filter((copy) => copy.availability_status === "issued").length;
  const reservedCount = scopedCopies.filter((copy) => copy.availability_status === "reserved").length;
  const damagedLostCount = scopedCopies.filter((copy) => ["damaged", "lost"].includes(copy.condition)).length;
  const filteredBooks = books.filter((book) =>
    [book.title, book.isbn, book.authors?.name, book.categories?.name]
      .some((value) => (value ?? "").toLowerCase().includes(query))
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Book collection"
        description="A clear view of the catalog, branch stock, and circulation across your library."
        actions={
          <span className="inline-flex items-center gap-2 rounded-full border border-[#C6DCD7] bg-white px-3 py-1.5 text-xs font-medium text-[#124F48]">
            <Eye className="h-3.5 w-3.5" />
            Owner view · Read only
          </span>
        }
      />

      <section aria-label="Inventory summary" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard title="Available copies" value={availCount.toLocaleString("en-IN")} subtitle="Ready to borrow" icon={BookOpen} color="emerald" />
        <StatCard title="Currently issued" value={issuedCount.toLocaleString("en-IN")} subtitle="With library members" icon={BookCheck} color="blue" />
        <StatCard title="Reserved copies" value={reservedCount.toLocaleString("en-IN")} subtitle="Awaiting collection" icon={BookCopy} color="amber" />
        <StatCard title="Needs attention" value={damagedLostCount.toLocaleString("en-IN")} subtitle="Damaged or lost" icon={TriangleAlert} color="rose" />
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
        <div className="border-b border-slate-100 px-4 pt-4 sm:px-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex gap-1 overflow-x-auto" role="tablist" aria-label="Book records">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`shrink-0 rounded-t-lg border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors sm:px-4 ${
                    tab === item.id
                      ? "border-[#01526D] text-[#01526D]"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2 pb-3 sm:flex-row lg:pb-2">
              <label className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-[#fbfdfc] px-3 py-2 sm:w-64">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="search"
                  placeholder={tab === "copies" ? "Search title or barcode" : "Search title, author or ISBN"}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none"
                  aria-label="Search book records"
                />
              </label>
              <PillSelect
                value={branchFilter}
                onChange={(event) => setBranchFilter(event.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600"
                aria-label="Filter by branch"
              >
                <option value="all">All branches</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>{branch.code} · {branch.name}</option>
                ))}
              </PillSelect>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-4"><LoadingState /></div>
        ) : tab === "catalog" ? (
          filteredBooks.length === 0 ? (
            <div className="p-4"><EmptyState title="No books found" description={query ? "Try a different title, author, category, or ISBN." : "Books added to the catalog will appear here."} /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[760px] w-full text-left text-sm">
                <thead className={TABLE_HEAD}>
                  <tr>
                    <th className={TABLE_CELL}>Title & ISBN</th>
                    <th className={TABLE_CELL}>Category</th>
                    <th className={TABLE_CELL}>Author / Publisher</th>
                    <th className={TABLE_CELL}>Collection</th>
                    <th className={TABLE_CELL}>Copies</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredBooks.map((book) => (
                    <tr key={book.id} className="transition-colors hover:bg-[#fbfdfc]">
                      <td className={TABLE_CELL}>
                        <p className="font-semibold text-slate-800">{book.title}</p>
                        <p className="mt-1 text-[11px] text-slate-400">ISBN {book.isbn ?? "—"}{book.edition ? ` · ${book.edition}` : ""}</p>
                      </td>
                      <td className={TABLE_CELL}>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600">{book.categories?.name ?? "Uncategorized"}</span>
                      </td>
                      <td className={TABLE_CELL}>
                        <p className="font-medium text-slate-700">{book.authors?.name ?? "—"}</p>
                        <p className="mt-1 text-[11px] text-slate-400">{book.publishers?.name ?? "Publisher not listed"}</p>
                      </td>
                      <td className={TABLE_CELL}>
                        {book.is_mpsc_recommended
                          ? <StatusBadge status="approved" />
                          : <span className="text-slate-400">General</span>}
                      </td>
                      <td className={`${TABLE_CELL} font-semibold text-slate-700`}>{(book.book_copies ?? []).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === "copies" ? (
          filteredCopies.length === 0 ? (
            <div className="p-4"><EmptyState title="No copies found" description={query ? "Try another title or barcode." : "Branch inventory will appear here once copies are added."} /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[700px] w-full text-left text-sm">
                <thead className={TABLE_HEAD}>
                  <tr>
                    <th className={TABLE_CELL}>Barcode</th>
                    <th className={TABLE_CELL}>Book</th>
                    <th className={TABLE_CELL}>Branch & shelf</th>
                    <th className={TABLE_CELL}>Condition</th>
                    <th className={TABLE_CELL}>Availability</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredCopies.map((copy) => (
                    <tr key={copy.id} className="transition-colors hover:bg-[#fbfdfc]">
                      <td className={`${TABLE_CELL} font-mono font-semibold text-slate-700`}>{copy.barcode}</td>
                      <td className={`${TABLE_CELL} font-medium text-slate-700`}>{copy.books?.title ?? "Untitled book"}</td>
                      <td className={TABLE_CELL}>{copy.branches?.code ?? "—"} <span className="text-slate-400">· {copy.rack_location ?? "Shelf not set"}</span></td>
                      <td className={TABLE_CELL}><StatusBadge status={copy.condition} /></td>
                      <td className={TABLE_CELL}><StatusBadge status={copy.availability_status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === "circulations" ? (
          circulations.length === 0 ? (
            <div className="p-4"><EmptyState title="No circulation history yet" description="Recent book issues and returns will appear here." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[720px] w-full text-left text-sm">
                <thead className={TABLE_HEAD}>
                  <tr>
                    <th className={TABLE_CELL}>Member</th>
                    <th className={TABLE_CELL}>Book & barcode</th>
                    <th className={TABLE_CELL}>Branch</th>
                    <th className={TABLE_CELL}>Due date</th>
                    <th className={TABLE_CELL}>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {circulations.map((circulation) => (
                    <tr key={circulation.id} className="transition-colors hover:bg-[#fbfdfc]">
                      <td className={`${TABLE_CELL} font-semibold text-slate-700`}>
                        {circulation.students?.users?.full_name ?? "Member"}
                        <span className="mt-1 block font-normal text-slate-400">{circulation.students?.enrollment_no ?? "—"}</span>
                      </td>
                      <td className={TABLE_CELL}>
                        <p className="font-medium text-slate-700">{circulation.book_copies?.books?.title ?? "—"}</p>
                        <p className="mt-1 font-mono text-[11px] text-slate-400">{circulation.book_copies?.barcode ?? "—"}</p>
                      </td>
                      <td className={TABLE_CELL}>{circulation.branches?.code ?? "—"}</td>
                      <td className={TABLE_CELL}>{circulation.due_date ?? "—"}</td>
                      <td className={TABLE_CELL}><StatusBadge status={circulation.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : purchases.length === 0 ? (
          <div className="p-4"><EmptyState title="No purchase history yet" description="Book orders recorded by your branches will appear here." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[760px] w-full text-left text-sm">
              <thead className={TABLE_HEAD}>
                <tr>
                  <th className={TABLE_CELL}>Date</th>
                  <th className={TABLE_CELL}>Branch</th>
                  <th className={TABLE_CELL}>Book</th>
                  <th className={TABLE_CELL}>Supplier</th>
                  <th className={TABLE_CELL}>Quantity</th>
                  <th className={TABLE_CELL}>Total cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {purchases.map((purchase) => (
                  <tr key={purchase.id} className="transition-colors hover:bg-[#fbfdfc]">
                    <td className={TABLE_CELL}>{purchase.purchase_date ?? "—"}</td>
                    <td className={TABLE_CELL}>{purchase.branches?.code ?? "—"}</td>
                    <td className={`${TABLE_CELL} font-semibold text-slate-700`}>{purchase.books?.title ?? "—"}</td>
                    <td className={TABLE_CELL}>{purchase.supplier_name ?? "—"}</td>
                    <td className={TABLE_CELL}>{purchase.quantity ?? "—"}</td>
                    <td className={`${TABLE_CELL} font-semibold text-slate-700`}>₹{Number(purchase.total_cost || 0).toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
