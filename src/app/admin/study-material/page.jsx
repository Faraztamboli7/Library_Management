"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, FileText, BookMarked, Search, Edit2, Trash2, Download, ExternalLink, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, Modal, LoadingState, EmptyState, StatusBadge, ConfirmDialog, StyledDropdown } from "@/components/ui";
import AdminMockTestsManagement from "@/components/AdminMockTestsManagement";
const RESOURCE_TABS = [
    { id: "materials", label: "Study Materials" },
    { id: "subjects", label: "Subjects" },
    { id: "syllabus", label: "Syllabus" },
    { id: "pyp", label: "Previous Year Papers" },
    { id: "mock-tests", label: "Mock Tests" },
];
export default function StudyMaterialPage() {
    const [tab, setTab] = useState("materials");
    const [subjects, setSubjects] = useState([]);
    const [materials, setMaterials] = useState([]);
    const [syllabusList, setSyllabusList] = useState([]);
    const [papers, setPapers] = useState([]);
    const [search, setSearch] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("all");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [actionError, setActionError] = useState("");
    const [actionNotice, setActionNotice] = useState("");
    const [showSubModal, setShowSubModal] = useState(false);
    const [showMatModal, setShowMatModal] = useState(false);
    const [showSylModal, setShowSylModal] = useState(false);
    const [showPypModal, setShowPypModal] = useState(false);
    const [editingSubject, setEditingSubject] = useState(null);
    const [editingMaterial, setEditingMaterial] = useState(null);
    const [editingSyllabus, setEditingSyllabus] = useState(null);
    const [editingPaper, setEditingPaper] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [matFile, setMatFile] = useState(null);
    const [sylFile, setSylFile] = useState(null);
    const [pypFile, setPypFile] = useState(null);
    const [subForm, setSubForm] = useState({ name: "", exam_category: "Both", description: "" });
    const [matForm, setMatForm] = useState({ subject_id: "", topic_id: "", title: "", material_type: "pdf", file_url: "" });
    const [sylForm, setSylForm] = useState({ subject_id: "", title: "", exam_stage: "Prelims", version_year: "2026", topic_title: "", syllabus_url: "", is_active: true });
    const [pypForm, setPypForm] = useState({ subject_id: "", exam_name: "MPSC Rajyaseva Prelims", exam_year: "2025", paper_number: "GS-1", file_url: "" });
    useEffect(() => {
        const requestedTab = new URLSearchParams(window.location.search).get("tab");
        if (RESOURCE_TABS.some((resourceTab) => resourceTab.id === requestedTab)) setTab(requestedTab);
    }, []);
    const loadData = useCallback(async () => {
        setLoading(true);
        const supabase = createClient();
        const [subRes, matRes, sylRes, pypRes] = await Promise.all([
            supabase.from("subjects").select("*").order("name"),
            supabase.from("study_materials").select("*, subjects(name, exam_category), syllabus_topics(title)").is("deleted_at", null).order("created_at", { ascending: false }),
            supabase.from("syllabus").select("*, subjects(name, exam_category), syllabus_topics(*)").order("created_at", { ascending: false }),
            supabase.from("previous_year_papers").select("*, subjects(name, exam_category)").order("exam_year", { ascending: false }),
        ]);
        const loadError = subRes.error ?? matRes.error ?? sylRes.error ?? pypRes.error;
        if (loadError) setActionError(loadError.message);
        const subs = subRes.data ?? [];
        setSubjects(subs);
        setMaterials(matRes.data ?? []);
        setSyllabusList(sylRes.data ?? []);
        setPapers(pypRes.data ?? []);
        setLoading(false);
    }, []);
    useEffect(() => {
        loadData();
    }, [loadData]);
    useEffect(() => {
        if (subjects.length === 0) return;
        const firstSubjectId = subjects[0].id;
        if (!matForm.subject_id) setMatForm((form) => ({ ...form, subject_id: firstSubjectId }));
        if (!sylForm.subject_id) setSylForm((form) => ({ ...form, subject_id: firstSubjectId }));
        if (!pypForm.subject_id) setPypForm((form) => ({ ...form, subject_id: firstSubjectId }));
    }, [subjects, matForm.subject_id, sylForm.subject_id, pypForm.subject_id]);
    const uploadFile = async (file, folder) => {
        if (!file) return null;
        const supabase = createClient();
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${folder}/${crypto.randomUUID()}-${safeName}`;
        const { error } = await supabase.storage.from("learning-resources").upload(path, file, {
            contentType: file.type || "application/octet-stream",
            upsert: false,
        });
        if (error) throw new Error(error.message);
        return supabase.storage.from("learning-resources").getPublicUrl(path).data.publicUrl;
    };
    const removeStoredFile = async (fileUrl) => {
        const marker = "/storage/v1/object/public/learning-resources/";
        const markerIndex = (fileUrl ?? "").indexOf(marker);
        if (markerIndex < 0) return;
        const path = decodeURIComponent(fileUrl.slice(markerIndex + marker.length));
        if (!path) return;
        const { error } = await createClient().storage.from("learning-resources").remove([path]);
        if (error) throw new Error(error.message);
    };
    const addSubject = async (e) => {
        e.preventDefault();
        setSaving(true);
        setActionError("");
        setActionNotice("");
        const supabase = createClient();
        const result = editingSubject
            ? await supabase.from("subjects").update({ ...subForm, name: subForm.name.trim() }).eq("id", editingSubject.id)
            : await supabase.from("subjects").insert({ ...subForm, name: subForm.name.trim() });
        if (result.error) {
            setActionError(result.error.message);
        } else {
            setShowSubModal(false);
            setEditingSubject(null);
            setSubForm({ name: "", exam_category: "Both", description: "" });
            setActionNotice(editingSubject ? "Subject updated." : "Subject created.");
            await loadData();
        }
        setSaving(false);
    };
    const addMaterial = async (e) => {
        e.preventDefault();
        setSaving(true);
        setActionError("");
        setActionNotice("");
        const supabase = createClient();
        try {
            const fileUrl = await uploadFile(matFile, "materials");
            const payload = {
                subject_id: matForm.subject_id,
                topic_id: matForm.topic_id || null,
                title: matForm.title.trim(),
                material_type: matForm.material_type,
                file_url: fileUrl ?? matForm.file_url.trim(),
            };
            const result = editingMaterial
                ? await supabase.from("study_materials").update(payload).eq("id", editingMaterial.id)
                : await supabase.from("study_materials").insert(payload);
            if (result.error) throw new Error(result.error.message);
            if (fileUrl && editingMaterial && editingMaterial.file_url !== fileUrl) {
                try {
                    await removeStoredFile(editingMaterial.file_url);
                } catch (error) {
                    setActionError(`Material saved, but the previous file could not be removed: ${error.message}`);
                }
            }
            setShowMatModal(false);
            setEditingMaterial(null);
            setMatFile(null);
            setMatForm({ subject_id: subjects[0]?.id ?? "", topic_id: "", title: "", material_type: "pdf", file_url: "" });
            setActionNotice(editingMaterial ? "Study material updated." : "Study material uploaded.");
            await loadData();
        } catch (error) {
            setActionError(error.message ?? "Could not save study material.");
        } finally {
            setSaving(false);
        }
    };
    const addSyllabus = async (e) => {
        e.preventDefault();
        setSaving(true);
        setActionError("");
        setActionNotice("");
        const supabase = createClient();
        try {
            const syllabusUrl = await uploadFile(sylFile, "syllabus");
            const payload = {
                subject_id: sylForm.subject_id,
                title: sylForm.title.trim(),
                exam_stage: sylForm.exam_stage,
                version_year: Number(sylForm.version_year),
                syllabus_url: syllabusUrl ?? (sylForm.syllabus_url.trim() || null),
                is_active: sylForm.is_active,
            };
            let syllabusId = editingSyllabus?.id;
            if (editingSyllabus) {
                const { error } = await supabase.from("syllabus").update(payload).eq("id", editingSyllabus.id);
                if (error) throw new Error(error.message);
            } else {
                const { data, error } = await supabase.from("syllabus").insert(payload).select("id").single();
                if (error) throw new Error(error.message);
                syllabusId = data.id;
            }
            if (sylForm.topic_title.trim()) {
                const { error } = await supabase.from("syllabus_topics").insert({ syllabus_id: syllabusId, title: sylForm.topic_title.trim() });
                if (error) throw new Error(error.message);
            }
            if (syllabusUrl && editingSyllabus && editingSyllabus.syllabus_url !== syllabusUrl) {
                try {
                    await removeStoredFile(editingSyllabus.syllabus_url);
                } catch (error) {
                    setActionError(`Syllabus saved, but the previous file could not be removed: ${error.message}`);
                }
            }
            setShowSylModal(false);
            setEditingSyllabus(null);
            setSylFile(null);
            setSylForm({ subject_id: subjects[0]?.id ?? "", title: "", exam_stage: "Prelims", version_year: "2026", topic_title: "", syllabus_url: "", is_active: true });
            setActionNotice(editingSyllabus ? "Syllabus updated." : "Syllabus added.");
            await loadData();
        } catch (error) {
            setActionError(error.message ?? "Could not save syllabus.");
        } finally {
            setSaving(false);
        }
    };
    const addPyp = async (e) => {
        e.preventDefault();
        setSaving(true);
        setActionError("");
        setActionNotice("");
        const supabase = createClient();
        try {
            const fileUrl = await uploadFile(pypFile, "previous-year-papers");
            const payload = {
                ...pypForm,
                subject_id: pypForm.subject_id || null,
                exam_name: pypForm.exam_name.trim(),
                exam_year: Number(pypForm.exam_year),
                file_url: fileUrl ?? pypForm.file_url.trim(),
            };
            const result = editingPaper
                ? await supabase.from("previous_year_papers").update(payload).eq("id", editingPaper.id)
                : await supabase.from("previous_year_papers").insert(payload);
            if (result.error) throw new Error(result.error.message);
            if (fileUrl && editingPaper && editingPaper.file_url !== fileUrl) {
                try {
                    await removeStoredFile(editingPaper.file_url);
                } catch (error) {
                    setActionError(`Paper saved, but the previous file could not be removed: ${error.message}`);
                }
            }
            setShowPypModal(false);
            setEditingPaper(null);
            setPypFile(null);
            setPypForm({ subject_id: subjects[0]?.id ?? "", exam_name: "MPSC Rajyaseva Prelims", exam_year: "2025", paper_number: "GS-1", file_url: "" });
            setActionNotice(editingPaper ? "Previous year paper updated." : "Previous year paper uploaded.");
            await loadData();
        } catch (error) {
            setActionError(error.message ?? "Could not save previous year paper.");
        } finally {
            setSaving(false);
        }
    };
    const openEditSubject = (subject) => {
        setEditingSubject(subject);
        setSubForm({ name: subject.name, exam_category: subject.exam_category, description: subject.description ?? "" });
        setShowSubModal(true);
    };
    const openEditMaterial = (material) => {
        setEditingMaterial(material);
        setMatFile(null);
        setMatForm({ subject_id: material.subject_id, topic_id: material.topic_id ?? "", title: material.title, material_type: material.material_type, file_url: material.file_url });
        setShowMatModal(true);
    };
    const openEditSyllabus = (syllabus) => {
        setEditingSyllabus(syllabus);
        setSylFile(null);
        setSylForm({ subject_id: syllabus.subject_id, title: syllabus.title, exam_stage: syllabus.exam_stage, version_year: String(syllabus.version_year), topic_title: "", syllabus_url: syllabus.syllabus_url ?? "", is_active: syllabus.is_active });
        setShowSylModal(true);
    };
    const openEditPaper = (paper) => {
        setEditingPaper(paper);
        setPypFile(null);
        setPypForm({ subject_id: paper.subject_id ?? "", exam_name: paper.exam_name, exam_year: String(paper.exam_year), paper_number: paper.paper_number ?? "", file_url: paper.file_url });
        setShowPypModal(true);
    };
    const removeResource = async () => {
        if (!confirmDelete) return;
        const supabase = createClient();
        const { table, record } = confirmDelete;
        const result = table === "study_materials"
            ? await supabase.from(table).update({ deleted_at: new Date().toISOString() }).eq("id", record.id)
            : await supabase.from(table).delete().eq("id", record.id);
        if (result.error) {
            setActionError(result.error.message);
        } else {
            try {
                await removeStoredFile(record.file_url ?? record.syllabus_url);
                setActionError("");
            } catch (error) {
                setActionError(`Record deleted, but its stored file could not be removed: ${error.message}`);
            }
            setActionNotice("Record deleted.");
            setConfirmDelete(null);
            await loadData();
        }
    };
    const query = search.trim().toLowerCase();
    const matchesText = (...values) => values.some((value) => String(value ?? "").toLowerCase().includes(query));
    const matchesCategory = (category) => categoryFilter === "all" || category === categoryFilter || category === "Both";
    const filteredMaterials = materials.filter((item) => matchesText(item.title, item.subjects?.name, item.material_type) && matchesCategory(item.subjects?.exam_category));
    const filteredSubjects = subjects.filter((item) => matchesText(item.name, item.description) && matchesCategory(item.exam_category));
    const filteredSyllabus = syllabusList.filter((item) => matchesText(item.title, item.subjects?.name, item.exam_stage, item.version_year) && matchesCategory(item.subjects?.exam_category));
    const filteredPapers = papers.filter((item) => matchesText(item.exam_name, item.exam_year, item.paper_number, item.subjects?.name) && matchesCategory(item.subjects?.exam_category));
    return (<div className="learning-resources-page space-y-5">
      <PageHeader title="Learning Resources & Exam Preparation" dashboardStyle actions={tab === "materials"
        ? <button onClick={() => { setEditingMaterial(null); setMatFile(null); setMatForm({ subject_id: subjects[0]?.id ?? "", topic_id: "", title: "", material_type: "pdf", file_url: "" }); setShowMatModal(true); }} className="inline-flex items-center gap-2 rounded-xl bg-[#0b3d33] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#125548]"><Upload className="h-4 w-4"/> Upload Material</button>
        : tab === "subjects"
          ? <button onClick={() => { setEditingSubject(null); setSubForm({ name: "", exam_category: "Both", description: "" }); setShowSubModal(true); }} className="inline-flex items-center gap-2 rounded-xl bg-[#0b3d33] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#125548]"><Plus className="h-4 w-4"/> Add Subject</button>
          : tab === "syllabus"
            ? <button onClick={() => { setEditingSyllabus(null); setSylFile(null); setSylForm({ subject_id: subjects[0]?.id ?? "", title: "", exam_stage: "Prelims", version_year: "2026", topic_title: "", syllabus_url: "", is_active: true }); setShowSylModal(true); }} className="inline-flex items-center gap-2 rounded-xl bg-[#0b3d33] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#125548]"><Plus className="h-4 w-4"/> Add Syllabus</button>
            : tab === "pyp"
              ? <button onClick={() => { setEditingPaper(null); setPypFile(null); setPypForm({ subject_id: subjects[0]?.id ?? "", exam_name: "MPSC Rajyaseva Prelims", exam_year: "2025", paper_number: "GS-1", file_url: "" }); setShowPypModal(true); }} className="inline-flex items-center gap-2 rounded-xl bg-[#0b3d33] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#125548]"><Plus className="h-4 w-4"/> Upload Paper</button>
              : null}/>

      <div role="tablist" aria-label="Learning resource sections" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-[#dce8e4] bg-white p-1 shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
        {RESOURCE_TABS.map((resourceTab) => <button key={resourceTab.id} type="button" role="tab" aria-selected={tab === resourceTab.id} onClick={() => { setTab(resourceTab.id); setSearch(""); setCategoryFilter("all"); }} className={`shrink-0 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors sm:px-4 ${tab === resourceTab.id ? "bg-[#0b3d33] text-white shadow-sm" : "text-[#526b65] hover:bg-[#f3f8f6] hover:text-[#0b3d33]"}`}>{resourceTab.label}</button>)}
      </div>

      {actionError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{actionError}</p>}
      {actionNotice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">{actionNotice}</p>}

      {tab === "mock-tests" ? <AdminMockTestsManagement /> : <>
        <div className="resource-filter-bar flex flex-col gap-3 rounded-2xl border border-[#dce8e4] bg-white p-3 shadow-[0_3px_14px_rgba(27,65,58,0.035)] sm:flex-row">
          <div className="flex min-h-11 flex-1 items-center gap-2 rounded-xl border border-[#d5e2dd] bg-[#fbfdfc] px-3"><Search className="h-4 w-4 text-[#0b6b57]"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${RESOURCE_TABS.find((item) => item.id === tab)?.label.toLowerCase()}...`} className="w-full bg-transparent text-sm outline-none"/></div>
          <StyledDropdown
            label="Filter by exam category"
            value={categoryFilter}
            onChange={setCategoryFilter}
            className="w-full sm:w-[240px]"
            options={[
              { value: "all", label: "All Exam Categories" },
              { value: "MPSC Rajyaseva", label: "MPSC Rajyaseva" },
              { value: "MPSC Combine", label: "MPSC Combine" },
              { value: "Both", label: "Both" },
            ]}
          />
        </div>
        {loading ? <LoadingState /> : tab === "materials" ? filteredMaterials.length === 0 ? <EmptyState title="No study materials found" description="Upload a resource or adjust your search and filters."/> : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredMaterials.map((material) => <article key={material.id} className="resource-card rounded-2xl border border-[#dce8e4] bg-white p-4 shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
              <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-2 text-xs font-semibold text-[#0b6b57]"><FileText className="h-4 w-4"/>{material.subjects?.name} · {material.material_type.toUpperCase()}</div><StatusBadge status={material.subjects?.exam_category}/></div>
              <h3 className="mt-2 text-sm font-bold text-slate-900">{material.title}</h3>
              {material.syllabus_topics?.title && <p className="mt-1 text-xs text-slate-500">Topic: {material.syllabus_topics.title}</p>}
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <a href={material.file_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0b6b57] hover:underline"><Download className="h-3.5 w-3.5"/>Open / Download</a>
                <div className="flex gap-1"><button onClick={() => openEditMaterial(material)} aria-label="Edit material" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><Edit2 className="h-3.5 w-3.5"/></button><button onClick={() => setConfirmDelete({ table: "study_materials", record: material, label: material.title })} aria-label="Delete material" className="rounded-lg border border-slate-200 p-2 text-rose-600 hover:bg-rose-50"><Trash2 className="h-3.5 w-3.5"/></button></div>
              </div>
            </article>)}
          </div>
        ) : tab === "subjects" ? filteredSubjects.length === 0 ? <EmptyState title="No subjects found" description="Add a subject or adjust the search and category filter."/> : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{filteredSubjects.map((subject) => <article key={subject.id} className="resource-card rounded-2xl border border-[#dce8e4] bg-white p-4 shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
            <div className="flex items-start justify-between gap-2"><div className="flex items-center gap-2 font-bold text-slate-900"><BookMarked className="h-4 w-4 text-[#0b6b57]"/>{subject.name}</div><StatusBadge status={subject.exam_category}/></div>
            <p className="mt-2 min-h-8 text-xs text-slate-500">{subject.description || "No description"}</p>
            <div className="mt-3 flex justify-end gap-1 border-t border-slate-100 pt-3"><button onClick={() => openEditSubject(subject)} aria-label="Edit subject" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><Edit2 className="h-3.5 w-3.5"/></button><button onClick={() => setConfirmDelete({ table: "subjects", record: subject, label: subject.name })} aria-label="Delete subject" className="rounded-lg border border-slate-200 p-2 text-rose-600 hover:bg-rose-50"><Trash2 className="h-3.5 w-3.5"/></button></div>
          </article>)}</div>
        ) : tab === "syllabus" ? filteredSyllabus.length === 0 ? <EmptyState title="No syllabus entries found" description="Add syllabus items or adjust the filters."/> : (
          <div className="space-y-3">{filteredSyllabus.map((syllabus) => <article key={syllabus.id} className="resource-card rounded-2xl border border-[#dce8e4] bg-white p-4 shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold text-[#0b6b57]">{syllabus.subjects?.exam_category} · {syllabus.subjects?.name} · {syllabus.exam_stage} · {syllabus.version_year}</p><h3 className="mt-1 text-sm font-bold text-slate-900">{syllabus.title}</h3></div><StatusBadge status={syllabus.is_active ? "active" : "inactive"}/></div>
            <div className="mt-3 flex flex-wrap gap-1.5">{(syllabus.syllabus_topics ?? []).map((topic) => <span key={topic.id} className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-700">{topic.title}</span>)}</div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">{syllabus.syllabus_url ? <a href={syllabus.syllabus_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0b6b57]"><Download className="h-3.5 w-3.5"/>View / Download PDF</a> : <span className="text-xs text-slate-400">No PDF attached</span>}<div className="flex gap-1"><button onClick={() => openEditSyllabus(syllabus)} aria-label="Edit syllabus" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><Edit2 className="h-3.5 w-3.5"/></button><button onClick={() => setConfirmDelete({ table: "syllabus", record: syllabus, label: syllabus.title })} aria-label="Delete syllabus" className="rounded-lg border border-slate-200 p-2 text-rose-600 hover:bg-rose-50"><Trash2 className="h-3.5 w-3.5"/></button></div></div>
          </article>)}</div>
        ) : filteredPapers.length === 0 ? <EmptyState title="No previous year papers found" description="Upload a paper or adjust the search and filters."/> : (
          <div className="resource-table overflow-x-auto rounded-2xl border border-[#dce8e4] bg-white shadow-[0_3px_14px_rgba(27,65,58,0.045)]"><table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500"><tr><th className="px-4 py-3">Exam</th><th className="px-4 py-3">Year</th><th className="px-4 py-3">Exam Category</th><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Paper</th><th className="px-4 py-3">File</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{filteredPapers.map((paper) => <tr key={paper.id} className="hover:bg-slate-50"><td className="px-4 py-3 font-semibold">{paper.exam_name}</td><td className="px-4 py-3">{paper.exam_year}</td><td className="px-4 py-3">{paper.subjects?.exam_category ?? "—"}</td><td className="px-4 py-3">{paper.subjects?.name ?? "General"}</td><td className="px-4 py-3">{paper.paper_number || "—"}</td><td className="px-4 py-3"><a href={paper.file_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#0b6b57] hover:underline"><ExternalLink className="h-3.5 w-3.5"/>Open</a></td><td className="px-4 py-3 text-right"><div className="inline-flex gap-1"><button onClick={() => openEditPaper(paper)} aria-label="Edit paper" className="rounded-lg border border-slate-200 p-2"><Edit2 className="h-3.5 w-3.5"/></button><button onClick={() => setConfirmDelete({ table: "previous_year_papers", record: paper, label: paper.exam_name })} aria-label="Delete paper" className="rounded-lg border border-slate-200 p-2 text-rose-600"><Trash2 className="h-3.5 w-3.5"/></button></div></td></tr>)}</tbody>
          </table></div>
        )}
      </>}

      {/* Modals */}
      <Modal open={showSubModal} onClose={() => setShowSubModal(false)} title={editingSubject ? "Edit Subject" : "Add Subject"} maxWidth="max-w-sm" className="resource-modal">
        <form onSubmit={addSubject} className="resource-form space-y-4 text-sm">
          <input required placeholder="Subject Name (e.g. Economics)" value={subForm.name} onChange={(e) => setSubForm({ ...subForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <StyledDropdown
            label="Exam Category"
            value={subForm.exam_category}
            onChange={(value) => setSubForm({ ...subForm, exam_category: value })}
            className="w-full"
            options={[
              { value: "Both", label: "Both (Rajyaseva & Combine)" },
              { value: "MPSC Rajyaseva", label: "MPSC Rajyaseva" },
              { value: "MPSC Combine", label: "MPSC Combine" },
            ]}
          />
          <textarea rows={3} placeholder="Description (optional)" value={subForm.description} onChange={(e) => setSubForm({ ...subForm, description: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          {actionError && <p role="alert" className="text-sm text-rose-700">{actionError}</p>}
          <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#0b3d33] py-2.5 text-xs font-semibold text-white transition hover:bg-[#125548] disabled:opacity-50">{saving ? "Saving..." : editingSubject ? "Update Subject" : "Save Subject"}</button>
        </form>
      </Modal>

      <Modal open={showMatModal} onClose={() => setShowMatModal(false)} title={editingMaterial ? "Edit Study Material" : "Upload Study Material"} maxWidth="max-w-md" className="resource-modal">
        <form onSubmit={addMaterial} className="resource-form space-y-4 text-sm">
          <StyledDropdown
            label="Subject"
            required
            value={matForm.subject_id}
            onChange={(value) => setMatForm({ ...matForm, subject_id: value })}
            className="w-full"
            options={subjects.map((subject) => ({ value: subject.id, label: subject.name }))}
          />
          <StyledDropdown
            label="Topic"
            value={matForm.topic_id}
            onChange={(value) => setMatForm({ ...matForm, topic_id: value })}
            className="w-full"
            options={[
              { value: "", label: "No topic" },
              ...syllabusList.filter((syllabus) => syllabus.subject_id === matForm.subject_id).flatMap((syllabus) => syllabus.syllabus_topics ?? []).map((topic) => ({ value: topic.id, label: topic.title })),
            ]}
          />
          <input required placeholder="Material Title" value={matForm.title} onChange={(e) => setMatForm({ ...matForm, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <StyledDropdown
            label="Material Type"
            value={matForm.material_type}
            onChange={(value) => setMatForm({ ...matForm, material_type: value })}
            className="w-full"
            options={[
              { value: "pdf", label: "PDF Notes" },
              { value: "notes", label: "Text Notes" },
              { value: "video_link", label: "Video Lecture Link" },
              { value: "mindmap", label: "Mindmap" },
            ]}
          />
          {matForm.material_type !== "video_link" && <label className="block text-xs font-medium text-slate-700">Upload document (PDF, DOC, DOCX, PPT, PPTX, TXT)
            <input type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain" onChange={(event) => setMatFile(event.target.files?.[0] ?? null)} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-xs"/>
          </label>}
          <input required={!matFile && !matForm.file_url} placeholder="File URL / Drive / video link (or upload above)" value={matForm.file_url} onChange={(e) => setMatForm({ ...matForm, file_url: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          {actionError && <p role="alert" className="text-sm text-rose-700">{actionError}</p>}
          <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#0b3d33] py-2.5 text-xs font-semibold text-white transition hover:bg-[#125548] disabled:opacity-50">{saving ? "Saving..." : editingMaterial ? "Update Material" : "Save Material"}</button>
        </form>
      </Modal>

      <Modal open={showSylModal} onClose={() => setShowSylModal(false)} title={editingSyllabus ? "Edit Syllabus" : "Add Syllabus & Topic"} maxWidth="max-w-md" className="resource-modal">
        <form onSubmit={addSyllabus} className="resource-form space-y-4 text-sm">
          <StyledDropdown
            label="Subject"
            required
            value={sylForm.subject_id}
            onChange={(value) => setSylForm({ ...sylForm, subject_id: value })}
            className="w-full"
            options={subjects.map((subject) => ({ value: subject.id, label: subject.name }))}
          />
          <StyledDropdown
            label="Exam Stage"
            value={sylForm.exam_stage}
            onChange={(value) => setSylForm({ ...sylForm, exam_stage: value })}
            className="w-full"
            options={[
              { value: "Prelims", label: "Prelims" },
              { value: "Mains", label: "Mains" },
              { value: "Interview", label: "Interview" },
            ]}
          />
          <input required type="number" min="1900" max="2200" placeholder="Syllabus Year" value={sylForm.version_year} onChange={(e) => setSylForm({ ...sylForm, version_year: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <input required placeholder="Syllabus Title" value={sylForm.title} onChange={(e) => setSylForm({ ...sylForm, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <input placeholder={editingSyllabus ? "Add another topic (optional)" : "Initial Topic Name"} value={sylForm.topic_title} onChange={(e) => setSylForm({ ...sylForm, topic_title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <label className="block text-xs font-medium text-slate-700">Syllabus PDF<input type="file" accept=".pdf,application/pdf" onChange={(event) => setSylFile(event.target.files?.[0] ?? null)} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-xs"/></label>
          <input placeholder="Existing PDF URL (optional)" value={sylForm.syllabus_url} onChange={(e) => setSylForm({ ...sylForm, syllabus_url: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={sylForm.is_active} onChange={(e) => setSylForm({ ...sylForm, is_active: e.target.checked })}/>Available to students</label>
          {actionError && <p role="alert" className="text-sm text-rose-700">{actionError}</p>}
          <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#0b3d33] py-2.5 text-xs font-semibold text-white transition hover:bg-[#125548] disabled:opacity-50">{saving ? "Saving..." : editingSyllabus ? "Update Syllabus" : "Save Syllabus"}</button>
        </form>
      </Modal>

      <Modal open={showPypModal} onClose={() => setShowPypModal(false)} title={editingPaper ? "Edit Previous Year Paper" : "Upload Previous Year Paper"} maxWidth="max-w-md" className="resource-modal">
        <form onSubmit={addPyp} className="resource-form space-y-4 text-sm">
          <input required placeholder="Exam Name" value={pypForm.exam_name} onChange={(e) => setPypForm({ ...pypForm, exam_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <StyledDropdown
            label="Subject"
            value={pypForm.subject_id}
            onChange={(value) => setPypForm({ ...pypForm, subject_id: value })}
            className="w-full"
            options={[
              { value: "", label: "General / No subject" },
              ...subjects.map((subject) => ({ value: subject.id, label: `${subject.name} · ${subject.exam_category}` })),
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <input required type="number" min="1900" max="2200" placeholder="Year" value={pypForm.exam_year} onChange={(e) => setPypForm({ ...pypForm, exam_year: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            <input placeholder="Paper #" value={pypForm.paper_number} onChange={(e) => setPypForm({ ...pypForm, paper_number: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <label className="block text-xs font-medium text-slate-700">Paper PDF<input type="file" accept=".pdf,application/pdf" onChange={(event) => setPypFile(event.target.files?.[0] ?? null)} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-xs"/></label>
          <input required={!pypFile && !pypForm.file_url} placeholder="Existing PDF URL (or upload above)" value={pypForm.file_url} onChange={(e) => setPypForm({ ...pypForm, file_url: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          {actionError && <p role="alert" className="text-sm text-rose-700">{actionError}</p>}
          <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#0b3d33] py-2.5 text-xs font-semibold text-white transition hover:bg-[#125548] disabled:opacity-50">{saving ? "Saving..." : editingPaper ? "Update Paper" : "Save Paper"}</button>
        </form>
      </Modal>
      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={removeResource}
        title="Delete this record?"
        message={`Delete ${confirmDelete?.label ?? "this record"}? This action may affect linked records and cannot be undone.`}
        confirmLabel="Delete"
        className="resource-confirm-dialog"
      />
    </div>);
}
