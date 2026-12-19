"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Building2, Plus, Search, Edit2, Eye, Power, Clock, Calendar, MapPin, Phone, Users, BookOpen, Armchair, IndianRupee, Trash2, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState, ConfirmDialog, StyledDropdown, PillSelect } from "@/components/ui";
import AdminStaffManagement from "@/components/AdminStaffManagement";
import DashboardKpiCard from "@/components/DashboardKpiCard";
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const createDraftKey = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const createHallDraft = () => ({
    key: createDraftKey(),
    name: "",
    seat_count: "40",
    total_capacity: "40",
    original_capacity: null,
    generation_count: "40",
    prefix: "A-",
    start_num: "1",
    seat_type: "regular",
    has_ac: true,
    has_wifi: true,
    seats: [],
});
const createFloorDraft = (floor_number) => ({
    key: createDraftKey(),
    floor_number: String(floor_number),
    name: "",
    halls: [],
});
const getSeatPreview = (hall) => {
    const count = Number(hall.seat_count);
    const start = Number(hall.start_num);
    if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(start) || start < 1) return [];
    return Array.from({ length: Math.min(count, 12) }, (_, index) => `${hall.prefix.trim()}${start + index}`);
};
const CREATE_STEPS = ["Branch Details", "Add Floors", "Add Study Halls", "Configure Seats", "Configure Lockers", "Review & Create"];

const isMissingUpdateRpc = (error) =>
    error?.code === "PGRST202"
    || /could not find the function public\.update_branch_with_facilities/i.test(error?.message ?? "");

const isMissingCreateRpc = (error) =>
    error?.code === "PGRST202"
    || /could not find the function public\.create_branch_with_facilities/i.test(error?.message ?? "");

const createBranchWithoutRpc = async (supabase, branchPayload, openTime, closeTime, floors) => {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) throw new Error("Sign in as the Owner to create a branch.");
    const { data: ownerRow, error: ownerError } = await supabase
        .from("users")
        .select("id")
        .eq("auth_user_id", user.id)
        .maybeSingle();
    if (ownerError || !ownerRow?.id) throw ownerError || new Error("Owner account record not found.");

    const { data: createdBranch, error: branchError } = await supabase
        .from("branches")
        .insert({
            owner_id: ownerRow.id,
            code: branchPayload.code,
            name: branchPayload.name,
            address: branchPayload.address,
            city: branchPayload.city,
            state: branchPayload.state || "Maharashtra",
            pincode: branchPayload.pincode || null,
            phone: branchPayload.phone || null,
            email: branchPayload.email || null,
            manager_staff_id: branchPayload.manager_staff_id || null,
            is_active: branchPayload.is_active,
        })
        .select("id")
        .single();
    if (branchError || !createdBranch?.id) throw branchError || new Error("Branch could not be created.");

    const newBranchId = createdBranch.id;
    try {
        const { error: settingsError } = await supabase
            .from("branch_settings")
            .upsert({ branch_id: newBranchId }, { onConflict: "branch_id" });
        if (settingsError) throw settingsError;

        const timings = Array.from({ length: 7 }, (_, dayOfWeek) => ({
            branch_id: newBranchId,
            day_of_week: dayOfWeek,
            open_time: openTime,
            close_time: closeTime,
            is_closed: false,
        }));
        const { error: timingError } = await supabase
            .from("branch_timings")
            .upsert(timings, { onConflict: "branch_id,day_of_week" });
        if (timingError) throw timingError;

        for (const floor of floors) {
            const { data: createdFloor, error: floorError } = await supabase
                .from("floors")
                .insert({
                    branch_id: newBranchId,
                    floor_number: Number(floor.floor_number),
                    name: floor.name.trim(),
                })
                .select("id")
                .single();
            if (floorError || !createdFloor?.id) throw floorError || new Error("Floor could not be created.");

            for (const hall of floor.halls) {
                const seatCount = Number(hall.seat_count);
                const startNum = Number(hall.start_num);
                const prefix = hall.prefix.trim();
                const { data: createdHall, error: hallError } = await supabase
                    .from("study_halls")
                    .insert({
                        branch_id: newBranchId,
                        floor_id: createdFloor.id,
                        name: hall.name.trim(),
                        total_capacity: seatCount,
                        has_ac: hall.has_ac,
                        has_wifi: hall.has_wifi,
                    })
                    .select("id")
                    .single();
                if (hallError || !createdHall?.id) throw hallError || new Error("Study hall could not be created.");

                if (seatCount > 0) {
                    const seatsToInsert = Array.from({ length: seatCount }, (_, index) => ({
                        branch_id: newBranchId,
                        study_hall_id: createdHall.id,
                        seat_number: `${prefix}${startNum + index}`,
                        seat_type: hall.seat_type,
                        current_status: "available",
                    }));
                    const { error: seatsError } = await supabase.from("seats").insert(seatsToInsert);
                    if (seatsError) throw seatsError;
                }
            }
        }
        return newBranchId;
    } catch (err) {
        await supabase.from("branches").delete().eq("id", newBranchId);
        throw err;
    }
};

const updateBranchWithoutRpc = async (supabase, branchId, branchPayload, openTime, closeTime, floors) => {
    const { error: branchError } = await supabase.from("branches").update({
        code: branchPayload.code,
        name: branchPayload.name,
        address: branchPayload.address,
        city: branchPayload.city,
        state: branchPayload.state || "Maharashtra",
        pincode: branchPayload.pincode || null,
        phone: branchPayload.phone || null,
        email: branchPayload.email || null,
        manager_staff_id: branchPayload.manager_staff_id || null,
        is_active: branchPayload.is_active,
    }).eq("id", branchId);
    if (branchError) throw branchError;

    await supabase.from("branch_settings").upsert({ branch_id: branchId }, { onConflict: "branch_id" });

    const timings = Array.from({ length: 7 }, (_, dayOfWeek) => ({
        branch_id: branchId,
        day_of_week: dayOfWeek,
        open_time: openTime,
        close_time: closeTime,
        is_closed: false,
    }));
    const { error: timingError } = await supabase.from("branch_timings").upsert(timings, { onConflict: "branch_id,day_of_week" });
    if (timingError) throw timingError;

    const [{ data: existingFloors, error: floorsError }, { data: existingHalls, error: hallsError }, { data: existingSeats, error: seatsError }] = await Promise.all([
        supabase.from("floors").select("id").eq("branch_id", branchId),
        supabase.from("study_halls").select("id").eq("branch_id", branchId).is("deleted_at", null),
        supabase.from("seats").select("id").eq("branch_id", branchId).is("deleted_at", null),
    ]);
    if (floorsError || hallsError || seatsError) throw floorsError || hallsError || seatsError;

    const keepFloorIds = new Set();
    const keepHallIds = new Set();
    const keepSeatIds = new Set();

    for (const floor of floors) {
        let floorId = floor.id;
        if (floorId) {
            const { error } = await supabase.from("floors").update({
                floor_number: Number(floor.floor_number),
                name: floor.name.trim(),
            }).eq("id", floorId).eq("branch_id", branchId);
            if (error) throw error;
        } else {
            const { data, error } = await supabase.from("floors").insert({
                branch_id: branchId,
                floor_number: Number(floor.floor_number),
                name: floor.name.trim(),
            }).select("id").single();
            if (error) throw error;
            floorId = data.id;
        }
        keepFloorIds.add(floorId);

        for (const hall of floor.halls) {
            let hallId = hall.id;
            if (hallId) {
                const { error } = await supabase.from("study_halls").update({
                    floor_id: floorId,
                    name: hall.name.trim(),
                    total_capacity: Number(hall.total_capacity),
                    has_ac: hall.has_ac,
                    has_wifi: hall.has_wifi,
                }).eq("id", hallId).eq("branch_id", branchId).is("deleted_at", null);
                if (error) throw error;
            } else {
                const { data, error } = await supabase.from("study_halls").insert({
                    branch_id: branchId,
                    floor_id: floorId,
                    name: hall.name.trim(),
                    total_capacity: Number(hall.total_capacity),
                    has_ac: hall.has_ac,
                    has_wifi: hall.has_wifi,
                }).select("id").single();
                if (error) throw error;
                hallId = data.id;
            }
            keepHallIds.add(hallId);

            for (const seat of hall.seats) {
                let seatId = seat.id;
                if (seatId) {
                    const { error } = await supabase.from("seats").update({
                        study_hall_id: hallId,
                        seat_number: seat.seat_number.trim(),
                        seat_type: seat.seat_type,
                    }).eq("id", seatId).eq("branch_id", branchId).is("deleted_at", null);
                    if (error) throw error;
                } else {
                    const { data, error } = await supabase.from("seats").insert({
                        branch_id: branchId,
                        study_hall_id: hallId,
                        seat_number: seat.seat_number.trim(),
                        seat_type: seat.seat_type,
                        current_status: "available",
                        is_active: true,
                    }).select("id").single();
                    if (error) throw error;
                    seatId = data.id;
                }
                keepSeatIds.add(seatId);
            }
        }
    }

    const removedSeatIds = (existingSeats ?? []).map((seat) => seat.id).filter((id) => !keepSeatIds.has(id));
    const removedHallIds = (existingHalls ?? []).map((hall) => hall.id).filter((id) => !keepHallIds.has(id));
    const removedFloorIds = (existingFloors ?? []).map((floor) => floor.id).filter((id) => !keepFloorIds.has(id));

    if (removedSeatIds.length) {
        const { error } = await supabase.from("seats").delete().in("id", removedSeatIds);
        if (error) throw error;
    }
    if (removedHallIds.length) {
        const { error } = await supabase.from("study_halls").delete().in("id", removedHallIds);
        if (error) throw error;
    }
    if (removedFloorIds.length) {
        const { error } = await supabase.from("floors").delete().in("id", removedFloorIds);
        if (error) throw error;
    }
};
export default function BranchesPage() {
    const [branches, setBranches] = useState([]);
    const [branchStaff, setBranchStaff] = useState([]);
    const [branchStaffRecords, setBranchStaffRecords] = useState([]);
    const [branchFacilities, setBranchFacilities] = useState({});
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [cityFilter, setCityFilter] = useState("all");
    const [branchPillFilter, setBranchPillFilter] = useState("all");
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [activeTab, setActiveTab] = useState("branches");
    const [staffCreateSignal, setStaffCreateSignal] = useState(0);
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [selectedBranch, setSelectedBranch] = useState(null);
    const [branchDetails, setBranchDetails] = useState(null);
    const [saveError, setSaveError] = useState("");
    const [facilityFloors, setFacilityFloors] = useState([]);
    const [editFacilityLoading, setEditFacilityLoading] = useState(false);
    const [editFacilityLoadFailed, setEditFacilityLoadFailed] = useState(false);
    const [saveNotice, setSaveNotice] = useState("");
    const [createStep, setCreateStep] = useState(0);
    const [lockerConfig, setLockerConfig] = useState({
        quantity: "",
        prefix: "L-",
        start_number: "1",
        size: "medium",
        monthly_fee: "300",
        lockers: [],
    });
    const [expandedFloorKeys, setExpandedFloorKeys] = useState([]);
    const [expandedHallKeys, setExpandedHallKeys] = useState([]);
    const [confirmBranch, setConfirmBranch] = useState(null);
    const [form, setForm] = useState({
        code: "",
        name: "",
        address: "",
        city: "",
        state: "Maharashtra",
        pincode: "",
        phone: "",
        email: "",
        manager_staff_id: "",
        open_time: "06:00",
        close_time: "23:00",
        is_active: true,
    });
    const [holidayForm, setHolidayForm] = useState({ holiday_date: "", name: "" });
    const [saving, setSaving] = useState(false);
    const loadBranches = useCallback(async () => {
        setLoading(true);
        const supabase = createClient();
        const [branchResult, staffResult, floorsResult, hallsResult, seatsResult, lockersResult, timingsResult] = await Promise.all([
            supabase.from("branches").select("*").is("deleted_at", null).order("created_at", { ascending: true }),
            supabase.from("staff").select("id, designation, employment_status, users(full_name, is_active)").is("deleted_at", null),
            supabase.from("floors").select("id, branch_id, floor_number, name").order("floor_number"),
            supabase.from("study_halls").select("id, branch_id, floor_id, name, total_capacity, has_ac, has_wifi").is("deleted_at", null),
            supabase.from("seats").select("id, branch_id, study_hall_id, seat_number, seat_type").is("deleted_at", null),
            supabase.from("lockers").select("id, branch_id, locker_number, size, monthly_fee").is("deleted_at", null),
            supabase.from("branch_timings").select("branch_id, open_time, close_time, is_closed, day_of_week").order("day_of_week"),
        ]);
        const loadError = branchResult.error ?? staffResult.error ?? floorsResult.error ?? hallsResult.error ?? seatsResult.error ?? lockersResult.error ?? timingsResult.error;
        if (loadError) {
            console.error("Unable to load branch management data:", loadError.message);
            setSaveError(loadError.message);
        } else setSaveError("");
        setBranches(branchResult.data ?? []);
        setBranchStaffRecords(staffResult.data ?? []);
        setBranchStaff((staffResult.data ?? []).filter((staff) => staff.users?.is_active && staff.employment_status === "active"));
        const halls = hallsResult.data ?? [];
        const seats = seatsResult.data ?? [];
        const lockers = lockersResult.data ?? [];
        const facilitySummary = {};
        for (const branch of branchResult.data ?? []) {
            const branchFloors = (floorsResult.data ?? []).filter((floor) => floor.branch_id === branch.id);
            const branchHalls = halls.filter((hall) => hall.branch_id === branch.id);
            const branchSeats = seats.filter((seat) => seat.branch_id === branch.id);
            const branchLockers = lockers.filter((locker) => locker.branch_id === branch.id);
            const timing = (timingsResult.data ?? []).find((item) => item.branch_id === branch.id && !item.is_closed)
                ?? (timingsResult.data ?? []).find((item) => item.branch_id === branch.id);
            facilitySummary[branch.id] = {
                floors: branchFloors,
                halls: branchHalls,
                seats: branchSeats,
                lockers: branchLockers,
                timing,
                hasAc: branchHalls.some((hall) => hall.has_ac),
                hasWifi: branchHalls.some((hall) => hall.has_wifi),
            };
        }
        setBranchFacilities(facilitySummary);
        setLoading(false);
    }, []);
    useEffect(() => {
        loadBranches();
    }, [loadBranches]);
    useEffect(() => {
        const requestedTab = new URLSearchParams(window.location.search).get("tab");
        if (requestedTab === "branches" || requestedTab === "staff") {
            setActiveTab(requestedTab);
        }
    }, []);
    useEffect(() => {
        if (!saveNotice) return undefined;
        const timeoutId = window.setTimeout(() => setSaveNotice(""), 4000);
        return () => window.clearTimeout(timeoutId);
    }, [saveNotice]);
    const regenerateLockers = (changes = {}) => {
        setLockerConfig((current) => {
            const next = { ...current, ...changes };
            const quantity = Number(next.quantity);
            if (!Number.isInteger(quantity) || quantity < 0 || quantity > 500) return { ...next, lockers: [] };
            const startNumber = Number(next.start_number);
            return {
                ...next,
                lockers: Array.from({ length: quantity }, (_, index) => {
                    const existing = current.lockers[index];
                    return existing?.locker_number
                        ? existing
                        : {
                            locker_number: `${next.prefix.trim()}${Number.isFinite(startNumber) ? startNumber + index : index + 1}`,
                            size: next.size,
                            monthly_fee: next.monthly_fee,
                        };
                }),
            };
        });
    };
    const updateLocker = (index, changes) => {
        setLockerConfig((current) => ({
            ...current,
            lockers: current.lockers.map((locker, lockerIndex) => lockerIndex === index ? { ...locker, ...changes } : locker),
        }));
    };
    const applyLockerDefaults = () => setLockerConfig((current) => ({
        ...current,
        lockers: current.lockers.map((locker) => ({ ...locker, size: current.size, monthly_fee: current.monthly_fee })),
    }));
    const openCreate = () => {
        setEditing(null);
        setSaveError("");
        setSaveNotice("");
        setFacilityFloors([]);
        setCreateStep(0);
        setLockerConfig({ quantity: "", prefix: "L-", start_number: "1", size: "medium", monthly_fee: "300", lockers: [] });
        setExpandedFloorKeys([]);
        setExpandedHallKeys([]);
        setForm({ code: "", name: "", address: "", city: "", state: "Maharashtra", pincode: "", phone: "", email: "", manager_staff_id: "", open_time: "06:00", close_time: "23:00", is_active: true });
        setShowForm(true);
    };
    const openEdit = async (b) => {
        setEditing(b);
        setSaveError("");
        setSaveNotice("");
        setFacilityFloors([]);
        setEditFacilityLoadFailed(false);
        setEditFacilityLoading(true);
        setExpandedFloorKeys([]);
        setExpandedHallKeys([]);
        const { data: timings, error } = await createClient().from("branch_timings").select("*").eq("branch_id", b.id).order("day_of_week");
        if (error) {
            setEditFacilityLoadFailed(true);
            setSaveError(`Unable to load this branch's operating hours: ${error.message}`);
        }
        const typicalTiming = (timings ?? []).find((timing) => !timing.is_closed) ?? timings?.[0];
        setForm({
            code: b.code,
            name: b.name,
            address: b.address,
            city: b.city,
            state: b.state,
            pincode: b.pincode ?? "",
            phone: b.phone ?? "",
            email: b.email ?? "",
            manager_staff_id: b.manager_staff_id ?? "",
            open_time: typicalTiming?.open_time?.slice(0, 5) ?? "06:00",
            close_time: typicalTiming?.close_time?.slice(0, 5) ?? "23:00",
            is_active: b.is_active,
        });
        const supabase = createClient();
        const [floorResult, hallResult, seatResult, allocationResult, attendanceResult, changeRequestResult] = await Promise.all([
            supabase.from("floors").select("id, branch_id, floor_number, name").eq("branch_id", b.id).order("floor_number"),
            supabase.from("study_halls").select("id, branch_id, floor_id, name, total_capacity, has_ac, has_wifi").eq("branch_id", b.id).is("deleted_at", null).order("name"),
            supabase.from("seats").select("id, branch_id, study_hall_id, seat_number, seat_type, current_status, is_active").eq("branch_id", b.id).is("deleted_at", null).order("seat_number"),
            supabase.from("seat_allocations").select("id, seat_id").eq("branch_id", b.id),
            supabase.from("student_attendance").select("seat_id").eq("branch_id", b.id).not("seat_id", "is", null),
            supabase.from("seat_change_requests").select("requested_seat_id, current_allocation_id").eq("branch_id", b.id),
        ]);
        const facilityLoadError = floorResult.error ?? hallResult.error ?? seatResult.error ?? allocationResult.error ?? attendanceResult.error ?? changeRequestResult.error;
        if (facilityLoadError) {
            setEditFacilityLoadFailed(true);
            setSaveError(`Unable to load this branch's floors, study halls, and seats: ${facilityLoadError.message}`);
        } else {
            const allocationSeatIds = new Set(
                (allocationResult.data ?? [])
                    .filter((allocation) => (changeRequestResult.data ?? []).some((request) => request.current_allocation_id === allocation.id))
                    .map((allocation) => allocation.seat_id),
            );
            const inUseSeatIds = new Set([
                ...(allocationResult.data ?? []).map((allocation) => allocation.seat_id),
                ...(attendanceResult.data ?? []).map((attendance) => attendance.seat_id),
                ...(changeRequestResult.data ?? []).map((request) => request.requested_seat_id),
                ...allocationSeatIds,
            ]);
            setFacilityFloors((floorResult.data ?? []).map((floor) => ({
                ...floor,
                key: floor.id,
                halls: (hallResult.data ?? []).filter((hall) => hall.floor_id === floor.id).map((hall) => {
                    const hallSeats = (seatResult.data ?? []).filter((seat) => seat.study_hall_id === hall.id);
                    const firstNumber = hallSeats[0]?.seat_number?.match(/^(.*?)(\d+)$/);
                    return {
                        ...hall,
                        key: hall.id,
                        seat_count: String(hallSeats.length),
                        total_capacity: String(hall.total_capacity),
                        original_capacity: Number(hall.total_capacity),
                        generation_count: String(hallSeats.length || hall.total_capacity),
                        prefix: firstNumber?.[1] ?? "",
                        start_num: firstNumber?.[2] ?? "1",
                        seat_type: hallSeats[0]?.seat_type ?? "regular",
                        seats: hallSeats.map((seat) => ({
                            ...seat,
                            in_use: inUseSeatIds.has(seat.id) || seat.current_status === "occupied" || seat.current_status === "reserved",
                            _original_number: seat.seat_number,
                            _original_type: seat.seat_type,
                        })),
                    };
                }),
            })));
        }
        setEditFacilityLoading(false);
        setShowForm(true);
    };
    const addFloorDraft = () => {
        const nextNumber = Math.max(0, ...facilityFloors.map((floor) => Number(floor.floor_number) || 0)) + 1;
        const floor = createFloorDraft(nextNumber);
        setExpandedFloorKeys((expanded) => [...expanded, floor.key]);
        setFacilityFloors((current) => [...current, floor]);
    };
    const updateFloorDraft = (floorKey, changes) => {
        setFacilityFloors((current) => current.map((floor) => floor.key === floorKey ? { ...floor, ...changes } : floor));
    };
    const addHallDraft = (floorKey) => {
        const hall = createHallDraft();
        setExpandedHallKeys((expanded) => [...expanded, hall.key]);
        setFacilityFloors((current) => current.map((floor) => floor.key === floorKey
            ? { ...floor, halls: [...floor.halls, hall] }
            : floor));
    };
    const updateHallDraft = (floorKey, hallKey, changes) => {
        setFacilityFloors((current) => current.map((floor) => floor.key === floorKey
            ? { ...floor, halls: floor.halls.map((hall) => hall.key === hallKey ? { ...hall, ...changes } : hall) }
            : floor));
    };
    const updateSeatDraft = (floorKey, hallKey, seatKey, changes) => {
        setFacilityFloors((current) => current.map((floor) => floor.key === floorKey
            ? {
                ...floor,
                halls: floor.halls.map((hall) => hall.key === hallKey
                    ? { ...hall, seats: hall.seats.map((seat) => seat.key === seatKey ? { ...seat, ...changes } : seat) }
                    : hall),
            }
            : floor));
    };
    const addSeatsToHall = (floorKey, hallKey) => {
        const floor = facilityFloors.find((item) => item.key === floorKey);
        const hall = floor?.halls.find((item) => item.key === hallKey);
        if (!hall) return;
        const count = Number(hall.generation_count);
        const start = Number(hall.start_num);
        if (!Number.isSafeInteger(count) || count < 1 || count > 10000 || !Number.isSafeInteger(start) || start < 1 || !Number.isSafeInteger(start + count - 1)) {
            setSaveError("Enter a valid seat prefix, starting number, and seat count (1–10000).");
            return;
        }
        const generatedSeats = Array.from({ length: count }, (_, index) => ({
            key: createDraftKey(),
            seat_number: `${hall.prefix.trim()}${start + index}`,
            seat_type: hall.seat_type,
            current_status: "available",
            is_active: true,
            in_use: false,
        }));
        const existingSeatNumbers = new Set(hall.seats.map((seat) => seat.seat_number.toLowerCase()));
        const generatedNumbers = new Set(generatedSeats.map((seat) => seat.seat_number.toLowerCase()));
        if (generatedSeats.some((seat) => seat.seat_number.length > 30)) {
            setSaveError("Generated seat numbers cannot exceed 30 characters.");
            return;
        }
        if (generatedNumbers.size !== generatedSeats.length || generatedSeats.some((seat) => existingSeatNumbers.has(seat.seat_number.toLowerCase()))) {
            setSaveError("Generated seat numbers duplicate a seat already in this study hall. Choose another prefix or starting number.");
            return;
        }
        updateHallDraft(floorKey, hallKey, {
            seats: [...hall.seats, ...generatedSeats],
            seat_count: String(hall.seats.length + generatedSeats.length),
            total_capacity: String(Math.max(Number(hall.total_capacity || 0), hall.seats.length + generatedSeats.length)),
        });
        setSaveError("");
    };
    const validateFacilityDraft = () => {
        const floorNumbers = new Set();
        const hallNames = new Set();
        for (const floor of facilityFloors) {
            const floorNumber = Number(floor.floor_number);
            if (!Number.isInteger(floorNumber) || floorNumber < 0 || floorNumber > 32767) {
                return "Floor numbers must be whole numbers from 0 to 32767.";
            }
            if (floorNumbers.has(floorNumber)) return `Floor number ${floorNumber} is repeated.`;
            floorNumbers.add(floorNumber);
            if (!floor.name.trim()) return "Enter a name for every configured floor.";
            if (floor.halls.length === 0) return `Add at least one study hall to ${floor.name.trim()}.`;

            for (const hall of floor.halls) {
                const hallName = hall.name.trim();
                if (!hallName) return "Enter a name for every study hall.";
                const normalizedHallName = hallName.toLocaleLowerCase();
                if (hallNames.has(normalizedHallName)) return `Study hall name "${hallName}" is repeated.`;
                hallNames.add(normalizedHallName);

                const seatCount = Number(hall.seat_count);
                const startNumber = Number(hall.start_num);
                if (!Number.isSafeInteger(seatCount) || seatCount < 1 || seatCount > 10000) {
                    return `Enter a seat count from 1 to 10000 for ${hallName}.`;
                }
                if (!Number.isSafeInteger(startNumber) || startNumber < 1 || !Number.isSafeInteger(startNumber + seatCount - 1)) {
                    return `Enter a valid starting seat number for ${hallName}.`;
                }
                const lastSeatNumber = `${hall.prefix.trim()}${startNumber + seatCount - 1}`;
                if (lastSeatNumber.length > 30) return `Generated seat numbers for ${hallName} exceed the 30-character limit.`;
                if (!["regular", "power_outlet", "cabin"].includes(hall.seat_type)) {
                    return `Select a supported seat type for ${hallName}.`;
                }
            }
        }
        return "";
    };
    const validateEditFacilities = () => {
        const floorNumbers = new Set();
        const hallNames = new Set();
        for (const floor of facilityFloors) {
            const floorNumber = Number(floor.floor_number);
            if (String(floor.floor_number).trim() === "" || !Number.isInteger(floorNumber) || floorNumber < 0 || floorNumber > 32767 || !floor.name.trim()) {
                return "Every floor needs a valid floor number and name.";
            }
            if (floorNumbers.has(floorNumber)) return `Floor number ${floorNumber} is repeated.`;
            floorNumbers.add(floorNumber);

            for (const hall of floor.halls) {
                const hallName = hall.name.trim();
                const capacity = Number(hall.total_capacity);
                if (!hallName || !Number.isSafeInteger(capacity) || capacity < 1) {
                    return "Every study hall needs a name and a positive seat capacity.";
                }
                if (capacity < hall.seats.length && (hall.original_capacity === null || capacity !== hall.original_capacity)) {
                    return `Capacity for ${hallName} cannot be less than its ${hall.seats.length} configured seats.`;
                }
                if (!hall.id && hall.seats.length === 0) return `Add at least one seat to the new study hall "${hallName}".`;
                const normalizedName = hallName.toLocaleLowerCase();
                if (hallNames.has(normalizedName)) return `Study hall name "${hallName}" is repeated.`;
                hallNames.add(normalizedName);
                const seatNumbers = new Set();
                for (const seat of hall.seats) {
                    const seatNumber = String(seat.seat_number ?? "").trim();
                    if (!seatNumber || seatNumber.length > 30) return `Enter a valid seat number for ${hallName}.`;
                    if (seatNumbers.has(seatNumber.toLocaleLowerCase())) return `Seat number "${seatNumber}" is duplicated in ${hallName}.`;
                    seatNumbers.add(seatNumber.toLocaleLowerCase());
                    if (!["regular", "power_outlet", "cabin"].includes(seat.seat_type)) return `Choose a supported seat type for ${seatNumber}.`;
                    if (seat.in_use && seat.id && (
                        seat._original_number !== seatNumber
                        || seat._original_type !== seat.seat_type
                    )) return `Seat ${seat._original_number} has allocation or attendance history and cannot be changed.`;
                }
            }
        }
        return "";
    };
    const validateCreateStep = () => {
        const formElement = document.getElementById("branch-create-form");
        if (formElement && !formElement.reportValidity()) return false;
        if (createStep === 1) {
            const floorNumbers = facilityFloors.map((floor) => Number(floor.floor_number));
            if (facilityFloors.some((floor) => floor.floor_number === "" || !Number.isInteger(Number(floor.floor_number)) || Number(floor.floor_number) < 0 || Number(floor.floor_number) > 32767 || !floor.name.trim())) {
                setSaveError("Enter a valid floor number (0–32767) and name for every floor.");
                return false;
            }
            if (new Set(floorNumbers).size !== floorNumbers.length) {
                setSaveError("Floor numbers must be unique within this branch.");
                return false;
            }
        }
        if (createStep === 2) {
            const missingHallFloor = facilityFloors.find((floor) => floor.halls.length === 0);
            if (missingHallFloor) {
                setSaveError(`Add at least one study hall to ${missingHallFloor.name.trim() || `floor ${missingHallFloor.floor_number}`}.`);
                return false;
            }
            const invalidHall = facilityFloors.flatMap((floor) => floor.halls).find((hall) =>
                !hall.name.trim() || !Number.isSafeInteger(Number(hall.seat_count)) || Number(hall.seat_count) < 1 || Number(hall.seat_count) > 10000
            );
            if (invalidHall) {
                setSaveError("Enter a hall name and a valid seat capacity (1–10000) for every study hall.");
                return false;
            }
        }
        if (createStep === 3) {
            const facilityError = validateFacilityDraft();
            if (facilityError) {
                setSaveError(facilityError);
                return false;
            }
        }
        if (createStep === 4) {
            const quantity = Number(lockerConfig.quantity);
            if (!Number.isInteger(quantity) || quantity < 0 || quantity > 500) {
                setSaveError("Locker quantity must be a whole number from 0 to 500.");
                return false;
            }
            if (quantity > 0) {
                const numbers = lockerConfig.lockers.map((locker) => locker.locker_number.trim());
                const invalidLocker = lockerConfig.lockers.find((locker) =>
                    !locker.locker_number.trim()
                    || !["small", "medium", "large"].includes(locker.size)
                    || !Number.isFinite(Number(locker.monthly_fee))
                    || Number(locker.monthly_fee) < 0
                );
                if (invalidLocker || new Set(numbers).size !== numbers.length) {
                    setSaveError("Every locker needs a unique number, a valid size, and a non-negative monthly fee.");
                    return false;
                }
            }
        }
        setSaveError("");
        return true;
    };
    const goToCreateStep = (nextStep) => {
        if (nextStep > createStep && !validateCreateStep()) return;
        setSaveError("");
        setCreateStep(nextStep);
    };
    const handleSave = async (e) => {
        e.preventDefault();
        setSaveError("");
        if (!editing) {
            if (createStep !== CREATE_STEPS.length - 1) {
                setSaveError("Complete each step and review the branch details before creating the branch.");
                return;
            }
            if (!form.code.trim() || !form.name.trim() || !form.address.trim() || !form.city.trim() || !form.open_time || !form.close_time) {
                setSaveError("Complete all required branch details before creating the branch.");
                return;
            }
            if (form.close_time <= form.open_time) {
                setSaveError("Closing time must be later than opening time.");
                return;
            }
            const facilityError = validateFacilityDraft();
            if (facilityError) {
                setSaveError(facilityError);
                return;
            }
        } else {
            if (editFacilityLoading || editFacilityLoadFailed) {
                setSaveError("Wait for the existing floor, hall, and seat data to load successfully before saving.");
                return;
            }
            if (!form.code.trim() || !form.name.trim() || !form.address.trim() || !form.city.trim() || !form.open_time || !form.close_time) {
                setSaveError("Complete all required branch details before saving.");
                return;
            }
            if (form.close_time <= form.open_time) {
                setSaveError("Closing time must be later than opening time.");
                return;
            }
            const facilityError = validateEditFacilities();
            if (facilityError) {
                setSaveError(facilityError);
                return;
            }
        }
        setSaving(true);
        const supabase = createClient();
        const { open_time, close_time, ...branchForm } = form;
        const branchPayload = { ...branchForm, manager_staff_id: branchForm.manager_staff_id || null };
        let branchId = editing?.id;
        let saveFailed = false;
        if (editing?.is_active && !branchForm.is_active &&
            !window.confirm("Deactivate this branch? Its staff branch assignments will be disabled, but staff records will be kept.")) {
            setSaving(false);
            return;
        }
        if (editing) {
            const rpcPayload = {
                p_branch_id: editing.id,
                p_branch_data: { ...branchPayload, open_time, close_time },
                p_floors: facilityFloors.map((floor) => ({
                    id: floor.id ?? null,
                    floor_number: Number(floor.floor_number),
                    name: floor.name.trim(),
                    halls: floor.halls.map((hall) => ({
                        id: hall.id ?? null,
                        name: hall.name.trim(),
                        total_capacity: Number(hall.total_capacity),
                        has_ac: hall.has_ac,
                        has_wifi: hall.has_wifi,
                        seats: hall.seats.map((seat) => ({
                            id: seat.id ?? null,
                            seat_number: seat.seat_number.trim(),
                            seat_type: seat.seat_type,
                        })),
                    })),
                })),
            };
            const { error } = await supabase.rpc("update_branch_with_facilities", rpcPayload);
            if (isMissingUpdateRpc(error)) {
                try {
                    await updateBranchWithoutRpc(supabase, editing.id, branchPayload, open_time, close_time, rpcPayload.p_floors);
                } catch (fallbackError) {
                    setSaveError(fallbackError.message);
                    saveFailed = true;
                }
            } else if (error) {
                setSaveError(error.message);
                saveFailed = true;
            }
            if (!error || isMissingUpdateRpc(error) && !saveFailed) {
                await logAudit({ branchId: editing.id, action: "UPDATE", tableName: "branches", recordId: editing.id, newValues: { ...branchPayload, facilities: true } });
                if (editing.is_active && !branchForm.is_active) {
                    const { error: assignmentError } = await supabase.from("staff_branch_assignments").update({ is_active: false }).eq("branch_id", editing.id);
                    if (assignmentError) {
                        setSaveError(`Branch was deactivated, but staff assignments could not be updated: ${assignmentError.message}`);
                        saveFailed = true;
                    }
                }
            }
        }
        else {
            const createPayload = {
                p_branch_data: { ...branchPayload, open_time, close_time },
                p_floors: facilityFloors.map((floor) => ({
                    floor_number: Number(floor.floor_number),
                    name: floor.name.trim(),
                    halls: floor.halls.map((hall) => ({
                        name: hall.name.trim(),
                        seat_count: Number(hall.seat_count),
                        prefix: hall.prefix.trim(),
                        start_num: Number(hall.start_num),
                        seat_type: hall.seat_type,
                        has_ac: hall.has_ac,
                        has_wifi: hall.has_wifi,
                    })),
                })),
            };
            const { data: createdBranchId, error } = await supabase.rpc("create_branch_with_facilities", createPayload);
            if (isMissingCreateRpc(error)) {
                try {
                    const fallbackBranchId = await createBranchWithoutRpc(supabase, branchPayload, open_time, close_time, createPayload.p_floors);
                    branchId = fallbackBranchId;
                    if (lockerConfig.lockers.length > 0) {
                        const { error: lockerError } = await supabase.from("lockers").insert(lockerConfig.lockers.map((locker) => ({
                            branch_id: fallbackBranchId,
                            locker_number: locker.locker_number.trim(),
                            size: locker.size,
                            monthly_fee: Number(locker.monthly_fee),
                            status: "available",
                        })));
                        if (lockerError) {
                            await supabase.from("branches").delete().eq("id", fallbackBranchId);
                            throw lockerError;
                        }
                    }
                    await logAudit({ branchId: fallbackBranchId, action: "INSERT", tableName: "branches", recordId: fallbackBranchId, newValues: form });
                } catch (fallbackError) {
                    setSaveError(fallbackError.message ?? "Branch and facility setup could not be saved.");
                    saveFailed = true;
                }
            } else if (error || !createdBranchId) {
                setSaveError(error?.message ?? "Branch and facility setup could not be saved.");
                saveFailed = true;
            } else {
                branchId = createdBranchId;
                if (lockerConfig.lockers.length > 0) {
                    const { error: lockerError } = await supabase.from("lockers").insert(lockerConfig.lockers.map((locker) => ({
                        branch_id: createdBranchId,
                        locker_number: locker.locker_number.trim(),
                        size: locker.size,
                        monthly_fee: Number(locker.monthly_fee),
                        status: "available",
                    })));
                    if (lockerError) {
                        await supabase.from("branches").delete().eq("id", createdBranchId);
                        setSaveError(lockerError.message);
                        saveFailed = true;
                    }
                }
                await logAudit({ branchId: createdBranchId, action: "INSERT", tableName: "branches", recordId: createdBranchId, newValues: form });
            }
        }
        setSaving(false);
        if (!saveFailed) {
            setShowForm(false);
            if (editing) setSaveNotice("Branch and facility details updated successfully.");
            await loadBranches();
        }
    };
    const toggleActive = async (b) => {
        const supabase = createClient();
        const { error } = await supabase.from("branches").update({ is_active: !b.is_active }).eq("id", b.id);
        if (error) {
            setSaveError(error.message);
            setConfirmBranch(null);
            return;
        }
        if (b.is_active) {
            const { error: assignmentError } = await supabase.from("staff_branch_assignments").update({ is_active: false }).eq("branch_id", b.id);
            if (assignmentError) {
                setSaveError(`Branch was deactivated, but staff assignments could not be updated: ${assignmentError.message}`);
            }
        }
        await logAudit({
            branchId: b.id,
            action: "UPDATE",
            tableName: "branches",
            recordId: b.id,
            newValues: { is_active: !b.is_active },
        });
        setConfirmBranch(null);
        await loadBranches();
    };
    const openDetails = async (b) => {
        setSelectedBranch(b);
        setBranchDetails(null);
        const supabase = createClient();
        const [staffRes, stuRes, copiesRes, floorsRes, hallsRes, seatsRes, payRes, expRes, timRes, holRes] = await Promise.all([
            supabase.from("staff_branch_assignments").select("id, is_primary, staff(employee_code, designation, users(full_name))").eq("branch_id", b.id).eq("is_active", true),
            supabase.from("students").select("id, enrollment_no, status, users(full_name, phone)").eq("branch_id", b.id).is("deleted_at", null),
            supabase.from("book_copies").select("id", { count: "exact", head: true }).eq("branch_id", b.id).is("deleted_at", null),
            supabase.from("floors").select("id, branch_id, floor_number, name").eq("branch_id", b.id).order("floor_number"),
            supabase.from("study_halls").select("id, branch_id, floor_id, name, total_capacity, has_ac, has_wifi").eq("branch_id", b.id).is("deleted_at", null),
            supabase.from("seats").select("id, study_hall_id, seat_number, seat_type").eq("branch_id", b.id).is("deleted_at", null).order("seat_number"),
            supabase.from("payments").select("amount").eq("branch_id", b.id).eq("status", "completed"),
            supabase.from("expenses").select("amount").eq("branch_id", b.id),
            supabase.from("branch_timings").select("*").eq("branch_id", b.id).order("day_of_week"),
            supabase.from("holidays").select("*").eq("branch_id", b.id).order("holiday_date"),
        ]);
        const detailError = staffRes.error ?? stuRes.error ?? copiesRes.error ?? floorsRes.error ?? hallsRes.error ?? seatsRes.error ?? payRes.error ?? expRes.error ?? timRes.error ?? holRes.error;
        if (detailError) setSaveError(detailError.message);
        const floors = floorsRes.data ?? [];
        const halls = hallsRes.data ?? [];
        const seats = seatsRes.data ?? [];
        const facilities = floors.map((floor) => ({
            ...floor,
            halls: halls.filter((hall) => hall.floor_id === floor.id).map((hall) => ({
                ...hall,
                seats: seats.filter((seat) => seat.study_hall_id === hall.id),
            })),
        }));
        setBranchDetails({
            staff: staffRes.data ?? [],
            students: stuRes.data ?? [],
            booksCount: copiesRes.count ?? 0,
            seatsCount: seats.length,
            income: (payRes.data ?? []).reduce((s, p) => s + Number(p.amount), 0),
            expenses: (expRes.data ?? []).reduce((s, e) => s + Number(e.amount), 0),
            timings: timRes.data ?? [],
            holidays: holRes.data ?? [],
            facilities,
        });
    };
    const addHoliday = async (e) => {
        e.preventDefault();
        if (!selectedBranch || !holidayForm.holiday_date || !holidayForm.name)
            return;
        const supabase = createClient();
        await supabase.from("holidays").insert({
            branch_id: selectedBranch.id,
            holiday_date: holidayForm.holiday_date,
            name: holidayForm.name,
        });
        setHolidayForm({ holiday_date: "", name: "" });
        openDetails(selectedBranch);
    };
    const filtered = branches.filter((b) => (branchPillFilter === "all" || b.id === branchPillFilter) &&
        (statusFilter === "all" || (statusFilter === "active" ? b.is_active : !b.is_active)) &&
        (cityFilter === "all" || b.city === cityFilter) &&
        ([b.name, b.code, b.city].some((value) => String(value ?? "").toLowerCase().includes(search.trim().toLowerCase()))));
    const cities = Array.from(new Set(branches.map((branch) => branch.city).filter(Boolean))).sort((a, b) => a.localeCompare(b));
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const visibleBranches = filtered.slice((safeCurrentPage - 1) * pageSize, safeCurrentPage * pageSize);
    const activeBranches = branches.filter((branch) => branch.is_active).length;
    return (<div className="branch-management-page space-y-5">
      <PageHeader
        title="Branch & Staff Management"
        subtitle="Manage library branches and staff members efficiently."
        dashboardStyle
        actions={activeTab === "branches" ? (
          <button onClick={openCreate} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B3D33] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#082f28]">
            <Plus className="h-4 w-4"/> Add New Branch
          </button>
        ) : null}
      />

      <div className={`flex flex-wrap items-center justify-between gap-3 ${activeTab === "staff" ? "pt-4" : ""}`}>
        <div role="tablist" aria-label="Branch and staff management sections" className="grid w-full max-w-[320px] grid-cols-2 gap-1 rounded-2xl border border-[#dcefed] bg-white p-1 shadow-[0_3px_12px_rgba(15,118,110,0.06)]">
          <button type="button" role="tab" aria-selected={activeTab === "branches"} onClick={() => setActiveTab("branches")} className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition ${activeTab === "branches" ? "bg-[#0B3D33] text-white shadow-[0_3px_8px_rgba(11,61,51,0.2)]" : "text-[#0B3D33] hover:bg-[#eff7f4]"}`}><Building2 className="h-4 w-4"/>Branches</button>
          <button type="button" role="tab" aria-selected={activeTab === "staff"} onClick={() => setActiveTab("staff")} className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition ${activeTab === "staff" ? "bg-[#0B3D33] text-white shadow-[0_3px_8px_rgba(11,61,51,0.2)]" : "text-[#0B3D33] hover:bg-[#eff7f4]"}`}><Users className="h-4 w-4"/>Staff</button>
        </div>
        {activeTab === "staff" && (
          <button onClick={() => setStaffCreateSignal((count) => count + 1)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B3D33] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#082f28]">
            <Plus className="h-4 w-4"/> Add Staff
          </button>
        )}
      </div>

      {saveError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{saveError}</p>}
      {saveNotice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">{saveNotice}</p>}

      {activeTab === "staff" ? <AdminStaffManagement createSignal={staffCreateSignal} /> : <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col items-start gap-2">
          <div aria-label="Filter branches" className="flex min-w-0 flex-wrap items-center gap-1.5">
            <button type="button" aria-pressed={branchPillFilter === "all"} onClick={() => { setBranchPillFilter("all"); setCurrentPage(1); }} className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold transition ${branchPillFilter === "all" ? "border-[#0B3D33] bg-[#0B3D33] text-white" : "border-[#cfe3dd] bg-white text-[#0B3D33] hover:bg-[#eff7f4]"}`}>
              All Branches
            </button>
            {branches.map((branch) => (
              <button key={branch.id} type="button" aria-pressed={branchPillFilter === branch.id} onClick={() => { setBranchPillFilter(branch.id); setCurrentPage(1); }} title={branch.name} className={`inline-flex max-w-full items-center whitespace-normal break-words rounded-full border px-3 py-1.5 text-left text-xs leading-4 font-medium transition ${branchPillFilter === branch.id ? "border-[#0B3D33] bg-[#0B3D33] text-white" : "border-[#cfe3dd] bg-white text-[#0B3D33] hover:bg-[#eff7f4]"}`}>
                {branch.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid max-w-[920px] grid-cols-1 gap-3 sm:grid-cols-3">
        <DashboardKpiCard title="Total Branches" value={branches.length} icon={Building2} tone="teal" compact />
        <DashboardKpiCard title="Active Branches" value={activeBranches} icon={Building2} tone="mint" compact />
        <DashboardKpiCard title="Inactive Branches" value={branches.length - activeBranches} icon={Power} tone="rose" compact />
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-[#dce3e0] bg-white p-3 shadow-[0_3px_14px_rgba(27,65,58,0.035)] sm:flex-row sm:items-center">
        <div className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-[#fbfdfc] px-3">
          <Search className="h-4 w-4 shrink-0 text-[#0B3D33]"/>
          <input type="text" placeholder="Search by branch name, code, or city..." value={search} onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }} className="w-full bg-transparent text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none"/>
        </div>
        <StyledDropdown
          label="Filter branches by status"
          value={statusFilter}
          onChange={(value) => { setStatusFilter(value); setCurrentPage(1); }}
          className="w-full sm:w-[150px]"
          options={[
            { value: "all", label: "All statuses" },
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
          ]}
        />
        <StyledDropdown
          label="Filter branches by city"
          value={cityFilter}
          onChange={(value) => { setCityFilter(value); setCurrentPage(1); }}
          className="w-full sm:w-[170px]"
          options={[
            { value: "all", label: "All Cities" },
            ...cities.map((city) => ({ value: city, label: city })),
          ]}
        />
      </div>

      {loading ? <LoadingState /> : filtered.length === 0 ? <EmptyState title="No branches found" description="Adjust your search or filters, or create a branch to get started."/> : <>
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
          <div className="overflow-x-auto">
            <table className="min-w-[1500px] w-full border-collapse text-left text-xs">
              <thead className="bg-[#dff2ed] text-[11px] uppercase tracking-wide text-[#0B3D33]">
                <tr>
                  <th scope="col" className="whitespace-nowrap px-3 py-3 font-semibold">Sr. No.</th>
                  <th scope="col" className="min-w-[290px] px-4 py-3 font-semibold">Branch</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-3 font-semibold">Branch Code</th>
                  <th scope="col" className="min-w-[140px] px-3 py-3 font-semibold">Branch Manager</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Floors</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Study Halls</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Seats</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Lockers</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-3 font-semibold">Opening Time</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-3 font-semibold">Closing Time</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-3 font-semibold">AC / Wi-Fi</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleBranches.map((branch, index) => {
                  const facilities = branchFacilities[branch.id] ?? {};
                  const managerName = branchStaffRecords.find((staff) => staff.id === branch.manager_staff_id)?.users?.full_name;
                  const address = [branch.address, branch.city, branch.state, branch.pincode].filter(Boolean).join(", ");
                  const formatTime = (time) => time ? time.slice(0, 5) : "—";
                  return <tr key={branch.id} className="align-top transition-colors hover:bg-[#fbfdfc]">
                    <td className="whitespace-nowrap px-3 py-4 text-slate-500">{(safeCurrentPage - 1) * pageSize + index + 1}</td>
                    <td className="px-4 py-4">
                      <div className="space-y-1.5">
                        <p className="font-semibold text-slate-900">{branch.name}</p>
                        <p className="max-w-[360px] leading-5 text-slate-500">{address || "Address not provided"}</p>
                        {branch.phone && <p className="flex items-center gap-1.5 text-slate-600"><Phone className="h-3.5 w-3.5 shrink-0 text-slate-400"/><span>{branch.phone}</span></p>}
                        {branch.email && <a href={`mailto:${branch.email}`} className="flex items-center gap-1.5 break-all text-[#08645B] hover:underline"><Mail className="h-3.5 w-3.5 shrink-0 text-slate-400"/><span>{branch.email}</span></a>}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 font-semibold text-slate-700">{branch.code}</td>
                    <td className="px-3 py-4 text-slate-600">{managerName ?? <span className="text-slate-400">Not assigned</span>}</td>
                    <td className="px-3 py-4 text-slate-700">{facilities.floors?.length ?? 0}</td>
                    <td className="px-3 py-4 text-slate-700">{facilities.halls?.length ?? 0}</td>
                    <td className="px-3 py-4 font-semibold text-slate-800">{facilities.seats?.length ?? 0}</td>
                    <td className="px-3 py-4 font-semibold text-slate-800">{facilities.lockers?.length ?? 0}</td>
                    <td className="whitespace-nowrap px-3 py-4 text-slate-600">{formatTime(facilities.timing?.open_time)}</td>
                    <td className="whitespace-nowrap px-3 py-4 text-slate-600">{formatTime(facilities.timing?.close_time)}</td>
                    <td className="whitespace-nowrap px-3 py-4">
                      <div className="space-y-1">
                        <p className={facilities.hasAc ? "font-medium text-emerald-700" : "text-slate-500"}>AC: {facilities.hasAc ? "Yes" : "No"}</p>
                        <p className={facilities.hasWifi ? "font-medium text-emerald-700" : "text-slate-500"}>Wi-Fi: {facilities.hasWifi ? "Yes" : "No"}</p>
                      </div>
                    </td>
                    <td className="px-3 py-4"><StatusBadge status={branch.is_active ? "active" : "inactive"}/></td>
                    <td className="px-3 py-4">
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => openDetails(branch)} className="rounded-lg border border-slate-200 p-2 text-[#08645B] hover:bg-[#eef7f5]" title="View Details" aria-label={`View details for ${branch.name}`}><Eye className="h-3.5 w-3.5"/></button>
                        <button type="button" onClick={() => openEdit(branch)} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50" title="Edit Branch" aria-label={`Edit ${branch.name}`}><Edit2 className="h-3.5 w-3.5"/></button>
                        <button type="button" onClick={() => setConfirmBranch(branch)} className={`rounded-lg border p-2 ${branch.is_active ? "border-rose-200 text-rose-600 hover:bg-rose-50" : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"}`} title={branch.is_active ? "Deactivate Branch" : "Activate Branch"} aria-label={`${branch.is_active ? "Deactivate" : "Activate"} ${branch.name}`}><Power className="h-3.5 w-3.5"/></button>
                      </div>
                    </td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">Showing {(safeCurrentPage - 1) * pageSize + 1}–{Math.min(safeCurrentPage * pageSize, filtered.length)} of {filtered.length} branches</p>
            <div className="flex flex-wrap items-center gap-2">
              <span id="branch-page-size-label" className="text-xs text-slate-600">Rows per page</span>
              <PillSelect id="branch-page-size" aria-labelledby="branch-page-size-label" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setCurrentPage(1); }} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700">
                <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option>
              </PillSelect>
              <button type="button" disabled={safeCurrentPage <= 1} onClick={() => setCurrentPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-40">Previous</button>
              <span className="min-w-16 text-center text-xs text-slate-600">Page {safeCurrentPage} of {totalPages}</span>
              <button type="button" disabled={safeCurrentPage >= totalPages} onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      </>}
      </>}

      {/* Add/Edit Branch Modal */}
      <Modal open={showForm} onClose={() => setShowForm(false)} title={editing ? "Edit Branch" : "Add New Branch"} maxWidth={editing ? "max-w-5xl" : "max-w-4xl"} className="branch-form-modal">
        <form id="branch-create-form" onSubmit={handleSave} className="space-y-3">
          {saveError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{saveError}</p>}
          {saveNotice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{saveNotice}</p>}
          {!editing && <ol aria-label="Branch creation steps" className="branch-form-steps grid grid-cols-6 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-2">
            {CREATE_STEPS.map((step, index) => <li key={step} aria-current={createStep === index ? "step" : undefined} className={`rounded-lg px-1.5 py-2 text-center text-[10px] font-semibold sm:px-2 sm:text-xs ${createStep === index ? "bg-[#DCEBE8] text-[#05483F]" : index < createStep ? "text-[#08645B]" : "text-slate-400"}`}>
              <span className="mr-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-white text-[10px]">{index + 1}</span>
              <span className="hidden sm:inline">{step}</span>
            </li>)}
          </ol>}

          {(editing || createStep === 0) && <div className="branch-form-fields space-y-3">
          {!editing && <h4 className="text-sm font-semibold text-slate-800">Branch Details</h4>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Branch Code *</label>
              <input required placeholder="e.g. PUN-KP" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">City *</label>
              <input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Branch Name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Address *</label>
            <textarea required rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">State</label>
              <input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Pincode</label>
              <input value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Branch Manager</label>
              <PillSelect value={form.manager_staff_id} onChange={(e) => setForm({ ...form, manager_staff_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="">Not assigned</option>
                {branchStaff.map((staff) => <option key={staff.id} value={staff.id}>{staff.users?.full_name} · {staff.designation}</option>)}
              </PillSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Branch Status</label>
              <PillSelect value={form.is_active ? "active" : "inactive"} onChange={(e) => setForm({ ...form, is_active: e.target.value === "active" })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </PillSelect>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Opening Time *</label>
              <input type="time" required value={form.open_time} onChange={(e) => setForm({ ...form, open_time: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Closing Time *</label>
              <input type="time" required value={form.close_time} onChange={(e) => setForm({ ...form, close_time: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
          </div>
          </div>}

          {editing && <section className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Floor & Study Hall Configuration</h3>
                <p className="mt-0.5 text-xs text-slate-500">Existing floors, halls, seats and their history are loaded from this branch.</p>
              </div>
             <button type="button" onClick={addFloorDraft} className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#08645B] bg-white px-3 py-2 text-xs font-semibold text-[#08645B] hover:bg-[#eef7f5]">
                <Plus className="h-3.5 w-3.5"/> Add Floor
              </button>
            </div>
            {editFacilityLoading ? <LoadingState label="Loading existing floors, halls, and seats..."/> : editFacilityLoadFailed ? (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-3 text-xs text-rose-700">Facility records could not be loaded. Close and reopen Edit Branch after resolving the error; saving is disabled to protect existing records.</p>
            ) : facilityFloors.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs text-slate-500">No floors are currently configured for this branch.</p>
            ) : facilityFloors.map((floor, floorIndex) => {
              const floorHasProtectedSeats = floor.halls.some((hall) => hall.seats.some((seat) => seat.in_use));
              return <section key={floor.key} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="flex items-center justify-between gap-2 p-3">
                  <button type="button" aria-expanded={expandedFloorKeys.includes(floor.key)} onClick={() => setExpandedFloorKeys((current) => current.includes(floor.key) ? current.filter((key) => key !== floor.key) : [...current, floor.key])} className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-semibold text-slate-800">
                    <span className="text-[#08645B]">{expandedFloorKeys.includes(floor.key) ? "−" : "+"}</span>
                    <span>Floor {floor.floor_number} · {floor.name || `Floor ${floorIndex + 1}`}</span>
                  </button>
                  <button type="button" disabled={floorHasProtectedSeats} onClick={() => {
                    if (!window.confirm(`Delete Floor ${floor.floor_number} and its study halls and seats? This cannot be undone.`)) return;
                    setFacilityFloors((current) => current.filter((item) => item.key !== floor.key));
                    setExpandedFloorKeys((current) => current.filter((key) => key !== floor.key));
                  }} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40" title={floorHasProtectedSeats ? "Cannot delete: seats have allocation, booking, or attendance history" : "Delete floor"}>
                    <Trash2 className="h-3.5 w-3.5"/> Delete Floor
                  </button>
                </div>
                {expandedFloorKeys.includes(floor.key) && <div className="space-y-3 border-t border-slate-100 p-3">
                  {floorHasProtectedSeats && <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">Some seats have allocation or attendance history; the floor and its protected seats cannot be deleted.</p>}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-medium text-slate-700">Floor Number *
                      <input type="number" required min="0" max="32767" step="1" value={floor.floor_number} onChange={(event) => updateFloorDraft(floor.key, { floor_number: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
                    </label>
                    <label className="block text-xs font-medium text-slate-700">Floor Name *
                      <input required maxLength={80} value={floor.name} onChange={(event) => updateFloorDraft(floor.key, { name: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
                    </label>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <h4 className="text-xs font-semibold text-slate-700">Study Halls ({floor.halls.length})</h4>
                    <button type="button" onClick={() => addHallDraft(floor.key)} className="inline-flex items-center gap-1 rounded-lg bg-[#eef7f5] px-3 py-1.5 text-xs font-semibold text-[#08645B] hover:bg-[#DCEBE8]"><Plus className="h-3.5 w-3.5"/> Add Study Hall</button>
                  </div>
                  {floor.halls.length === 0 && <p className="text-xs text-slate-500">No study halls on this floor yet.</p>}
                  {floor.halls.map((hall, hallIndex) => {
                    const hallHasProtectedSeats = hall.seats.some((seat) => seat.in_use);
                    const previewStart = Number(hall.start_num);
                    const previewCount = Number(hall.generation_count);
                    const seatPreview = Number.isSafeInteger(previewStart) && previewStart > 0 && Number.isSafeInteger(previewCount) && previewCount > 0 && Number.isSafeInteger(previewStart + previewCount - 1)
                      ? Array.from({ length: Math.min(previewCount, 12) }, (_, index) => `${hall.prefix.trim()}${previewStart + index}`)
                      : [];
                    return <section key={hall.key} className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                      <div className="flex items-center justify-between gap-2 p-3">
                        <button type="button" aria-expanded={expandedHallKeys.includes(hall.key)} onClick={() => setExpandedHallKeys((current) => current.includes(hall.key) ? current.filter((key) => key !== hall.key) : [...current, hall.key])} className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-semibold text-slate-800">
                          <span className="text-[#08645B]">{expandedHallKeys.includes(hall.key) ? "−" : "+"}</span>
                          <span>{hall.name || `Study Hall ${hallIndex + 1}`} · {hall.seats.length} seats</span>
                        </button>
                        <button type="button" disabled={hallHasProtectedSeats} onClick={() => {
                          if (!window.confirm(`Delete ${hall.name || "this study hall"} and its seats? This cannot be undone.`)) return;
                          updateFloorDraft(floor.key, { halls: floor.halls.filter((item) => item.key !== hall.key) });
                          setExpandedHallKeys((current) => current.filter((key) => key !== hall.key));
                        }} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40" title={hallHasProtectedSeats ? "Cannot delete: seats have allocation, booking, or attendance history" : "Delete study hall"}>
                          <Trash2 className="h-3.5 w-3.5"/> Delete Hall
                        </button>
                      </div>
                      {expandedHallKeys.includes(hall.key) && <div className="space-y-3 border-t border-slate-200 p-3">
                        {hallHasProtectedSeats && <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">Seats with allocation, booking, or attendance history are locked from edit and deletion.</p>}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <label className="block text-xs font-medium text-slate-700">Study Hall Name *
                            <input required maxLength={120} value={hall.name} onChange={(event) => updateHallDraft(floor.key, hall.key, { name: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"/>
                          </label>
                          <label className="block text-xs font-medium text-slate-700">Total Seat Capacity *
                            <input type="number" required min="1" step="1" value={hall.total_capacity} onChange={(event) => updateHallDraft(floor.key, hall.key, { total_capacity: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"/>
                          </label>
                        </div>
                        <div className="flex flex-wrap gap-5 text-xs text-slate-700">
                          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={hall.has_ac} onChange={(event) => updateHallDraft(floor.key, hall.key, { has_ac: event.target.checked })}/> AC</label>
                          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={hall.has_wifi} onChange={(event) => updateHallDraft(floor.key, hall.key, { has_wifi: event.target.checked })}/> Wi-Fi</label>
                        </div>
                        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <h5 className="text-xs font-semibold text-slate-800">Seats ({hall.seats.length})</h5>
                              <p className="mt-0.5 text-[11px] text-slate-500">Changes apply to seats without allocation or attendance history.</p>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
                            <label className="block text-[11px] font-medium text-slate-600">Prefix
                              <input value={hall.prefix} onChange={(event) => updateHallDraft(floor.key, hall.key, { prefix: event.target.value })} maxLength={29} placeholder="A-" className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"/>
                            </label>
                            <label className="block text-[11px] font-medium text-slate-600">Starting Number
                              <input type="number" min="1" step="1" value={hall.start_num} onChange={(event) => updateHallDraft(floor.key, hall.key, { start_num: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"/>
                            </label>
                            <label className="block text-[11px] font-medium text-slate-600">Seats to Add
                              <input type="number" min="1" max="10000" step="1" value={hall.generation_count} onChange={(event) => updateHallDraft(floor.key, hall.key, { generation_count: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"/>
                            </label>
                            <button type="button" onClick={() => addSeatsToHall(floor.key, hall.key)} className="self-end rounded-lg bg-[#08645B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#064e49]"><Plus className="mr-1 inline h-3.5 w-3.5"/>Add Seats</button>
                          </div>
                          <div className="max-w-xs space-y-1 text-[11px] font-medium text-slate-600">
                            <p>Default Seat Type for Added Seats</p>
                            <PillSelect aria-label="Default Seat Type for Added Seats" value={hall.seat_type} onChange={(event) => updateHallDraft(floor.key, hall.key, { seat_type: event.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
                              <option value="regular">Regular</option><option value="power_outlet">Power Outlet</option><option value="cabin">Cabin</option>
                            </PillSelect>
                          </div>
                            {seatPreview.length > 0 && <div>
                              <p className="mb-1 text-[11px] font-medium text-slate-600">Seat Number Preview</p>
                              <div className="flex flex-wrap gap-1">{seatPreview.map((number) => <span key={number} className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-600">{number}</span>)}{previewCount > seatPreview.length && <span className="px-1 py-1 text-[10px] text-slate-500">… through {hall.prefix.trim()}{previewStart + previewCount - 1}</span>}</div>
                            </div>}
                          {hall.seats.length > 0 ? <div className="max-h-64 overflow-auto rounded-lg border border-slate-200">
                            <table className="w-full min-w-[400px] text-left text-xs">
                              <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="px-3 py-2">Seat Number</th><th className="px-3 py-2">Seat Type</th><th className="px-3 py-2">State</th><th className="px-3 py-2">Action</th></tr></thead>
                              <tbody className="divide-y divide-slate-100">
                                {hall.seats.map((seat) => <tr key={seat.key}>
                                  <td className="px-3 py-2"><input aria-label="Seat number" disabled={seat.in_use} value={seat.seat_number} onChange={(event) => updateSeatDraft(floor.key, hall.key, seat.key, { seat_number: event.target.value })} className="w-28 rounded border border-slate-200 px-2 py-1 disabled:bg-slate-100"/></td>
                                  <td className="px-3 py-2"><PillSelect aria-label={`Seat type for ${seat.seat_number}`} disabled={seat.in_use} value={seat.seat_type} onChange={(event) => updateSeatDraft(floor.key, hall.key, seat.key, { seat_type: event.target.value })} className="rounded border border-slate-200 px-2 py-1 disabled:bg-slate-100"><option value="regular">Regular</option><option value="power_outlet">Power Outlet</option><option value="cabin">Cabin</option></PillSelect></td>
                                  <td className="px-3 py-2">{seat.in_use ? <span className="font-medium text-amber-700">History / in use</span> : <span className="text-emerald-700">Available</span>}</td>
                                  <td className="px-3 py-2"><button type="button" disabled={seat.in_use} onClick={() => {
                                    if (!window.confirm(`Delete seat ${seat.seat_number}?`)) return;
                                    updateHallDraft(floor.key, hall.key, { seats: hall.seats.filter((item) => item.key !== seat.key), seat_count: String(Math.max(0, hall.seats.length - 1)) });
                                  }} className="rounded p-1 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40" title={seat.in_use ? "Seat has allocation or attendance history" : "Delete seat"}><Trash2 className="h-3.5 w-3.5"/></button></td>
                                </tr>)}
                              </tbody>
                            </table>
                          </div> : <p className="text-xs text-slate-500">No seats configured yet. Add seats using the prefix and starting number above.</p>}
                        </div>
                      </div>}
                    </section>;
                  })}
                </div>}
              </section>;
            })}
          </section>}

          {!editing && createStep === 1 && <section className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Add Floors</h3>
                <p className="mt-0.5 text-xs text-slate-500">Add one or more floors. Study halls and seats are configured in the following steps.</p>
              </div>
              <button type="button" onClick={addFloorDraft} className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#08645B] bg-white px-3 py-2 text-xs font-semibold text-[#08645B] hover:bg-[#eef7f5]">
                <Plus className="h-3.5 w-3.5"/> Add Floor
              </button>
            </div>
            {facilityFloors.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs text-slate-500">No floors added yet. Add a floor to configure study halls and seats.</p>
            ) : facilityFloors.map((floor, floorIndex) => (
              <section key={floor.key} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="flex items-center justify-between gap-2 p-3">
                  <button type="button" aria-expanded={expandedFloorKeys.includes(floor.key)} onClick={() => setExpandedFloorKeys((current) => current.includes(floor.key) ? current.filter((key) => key !== floor.key) : [...current, floor.key])} className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-semibold text-slate-800">
                    <span className="text-[#08645B]">{expandedFloorKeys.includes(floor.key) ? "−" : "+"}</span>
                    <span>Floor {floor.floor_number || floorIndex + 1}{floor.name ? ` · ${floor.name}` : ""}</span>
                  </button>
                  <button type="button" onClick={() => { setFacilityFloors((current) => current.filter((item) => item.key !== floor.key)); setExpandedFloorKeys((current) => current.filter((key) => key !== floor.key)); }} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50">
                    <Trash2 className="h-3.5 w-3.5"/> Remove
                  </button>
                </div>
                {expandedFloorKeys.includes(floor.key) && <div className="grid grid-cols-1 gap-3 border-t border-slate-100 p-3 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-slate-700">Floor Number *
                    <input type="number" required min="0" max="32767" step="1" value={floor.floor_number} onChange={(event) => updateFloorDraft(floor.key, { floor_number: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
                  </label>
                  <label className="block text-xs font-medium text-slate-700">Floor Name *
                    <input required maxLength={80} value={floor.name} onChange={(event) => updateFloorDraft(floor.key, { name: event.target.value })} placeholder="e.g. First Floor" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
                  </label>
                </div>}
              </section>
            ))}
          </section>}

          {!editing && createStep === 2 && <section className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Add Study Halls</h3>
              <p className="mt-0.5 text-xs text-slate-500">Add halls under each floor. Configure seat prefixes and types in the next step.</p>
            </div>
            {facilityFloors.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs text-slate-500">No floors were added. You can continue without floor and seat setup.</p> : facilityFloors.map((floor, floorIndex) => (
              <section key={floor.key} className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                <button type="button" aria-expanded={expandedFloorKeys.includes(floor.key)} onClick={() => setExpandedFloorKeys((current) => current.includes(floor.key) ? current.filter((key) => key !== floor.key) : [...current, floor.key])} className="flex w-full items-center justify-between gap-2 text-left">
                  <span className="text-sm font-semibold text-slate-800">{expandedFloorKeys.includes(floor.key) ? "−" : "+"} Floor {floor.floor_number} · {floor.name}</span>
                  <span className="text-xs text-slate-500">{floor.halls.length} halls</span>
                </button>
                {expandedFloorKeys.includes(floor.key) && <>
                  <div className="flex justify-end">
                    <button type="button" onClick={() => addHallDraft(floor.key)} className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#eef7f5] px-3 py-1.5 text-xs font-semibold text-[#08645B] hover:bg-[#DCEBE8]"><Plus className="h-3.5 w-3.5"/> Add Study Hall</button>
                  </div>
                  {floor.halls.map((hall, hallIndex) => <section key={hall.key} className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                    <div className="flex items-center justify-between gap-2 p-3">
                      <button type="button" aria-expanded={expandedHallKeys.includes(hall.key)} onClick={() => setExpandedHallKeys((current) => current.includes(hall.key) ? current.filter((key) => key !== hall.key) : [...current, hall.key])} className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-semibold text-slate-800">
                        <span className="text-[#08645B]">{expandedHallKeys.includes(hall.key) ? "−" : "+"}</span>
                        <span>{hall.name || `Study Hall ${hallIndex + 1}`}</span>
                      </button>
                      <button type="button" onClick={() => { updateFloorDraft(floor.key, { halls: floor.halls.filter((item) => item.key !== hall.key) }); setExpandedHallKeys((current) => current.filter((key) => key !== hall.key)); }} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"><Trash2 className="h-3.5 w-3.5"/> Remove</button>
                    </div>
                    {expandedHallKeys.includes(hall.key) && <div className="space-y-3 border-t border-slate-200 p-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="block text-xs font-medium text-slate-700">Hall Name *
                          <input required maxLength={120} value={hall.name} onChange={(event) => updateHallDraft(floor.key, hall.key, { name: event.target.value })} placeholder="e.g. Silent Study Hall" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"/>
                        </label>
                        <label className="block text-xs font-medium text-slate-700">Number of Seats *
                          <input type="number" required min="1" max="10000" step="1" value={hall.seat_count} onChange={(event) => updateHallDraft(floor.key, hall.key, { seat_count: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"/>
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
                        <label className="inline-flex items-center gap-1.5 text-slate-700"><input type="checkbox" checked={hall.has_ac} onChange={(event) => updateHallDraft(floor.key, hall.key, { has_ac: event.target.checked })}/> AC</label>
                        <label className="inline-flex items-center gap-1.5 text-slate-700"><input type="checkbox" checked={hall.has_wifi} onChange={(event) => updateHallDraft(floor.key, hall.key, { has_wifi: event.target.checked })}/> Wi-Fi</label>
                      </div>
                    </div>}
                  </section>)}
                  {floor.halls.length === 0 && <p className="text-xs text-slate-500">Add at least one study hall to this floor.</p>}
                </>}
              </section>
            ))}
          </section>}

          {!editing && createStep === 3 && <section className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Configure Seats</h3>
              <p className="mt-0.5 text-xs text-slate-500">Seat count follows each hall capacity. Preview the generated seat numbers before continuing.</p>
            </div>
            {facilityFloors.flatMap((floor) => floor.halls.map((hall, hallIndex) => ({ floor, hall, hallIndex }))).length === 0
              ? <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs text-slate-500">No study halls were added. You can continue to review the branch.</p>
              : facilityFloors.map((floor) => <div key={floor.key} className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Floor {floor.floor_number} · {floor.name}</h4>
                {floor.halls.map((hall, hallIndex) => {
                  const preview = getSeatPreview(hall);
                  const seatCount = Number(hall.seat_count);
                  const startNumber = Number(hall.start_num);
                  return <section key={hall.key} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <button type="button" aria-expanded={expandedHallKeys.includes(hall.key)} onClick={() => setExpandedHallKeys((current) => current.includes(hall.key) ? current.filter((key) => key !== hall.key) : [...current, hall.key])} className="flex w-full items-center justify-between gap-2 p-3 text-left">
                      <span className="text-sm font-semibold text-slate-800">{expandedHallKeys.includes(hall.key) ? "−" : "+"} {hall.name || `Study Hall ${hallIndex + 1}`}</span>
                      <span className="text-xs text-slate-500">{hall.seat_count} seats</span>
                    </button>
                    {expandedHallKeys.includes(hall.key) && <div className="space-y-3 border-t border-slate-100 p-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="block text-xs font-medium text-slate-700">Seat Prefix
                          <input maxLength={29} value={hall.prefix} onChange={(event) => updateHallDraft(floor.key, hall.key, { prefix: event.target.value })} placeholder="A-" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
                        </label>
                        <label className="block text-xs font-medium text-slate-700">Starting Seat Number
                          <input type="number" required min="1" step="1" value={hall.start_num} onChange={(event) => updateHallDraft(floor.key, hall.key, { start_num: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
                        </label>
                        <label className="block text-xs font-medium text-slate-700">Number of Seats to Generate
                          <input type="number" readOnly value={hall.seat_count} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600"/>
                        </label>
                        <div className="space-y-1 text-xs font-medium text-slate-700">
                          <p>Seat Type</p>
                          <PillSelect aria-label="Seat Type" value={hall.seat_type} onChange={(event) => updateHallDraft(floor.key, hall.key, { seat_type: event.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                            <option value="regular">Regular</option><option value="power_outlet">Power Outlet</option><option value="cabin">Cabin</option>
                          </PillSelect>
                        </div>
                      </div>
                      {preview.length > 0 && <div className="space-y-1">
                        <p className="text-[11px] font-medium text-slate-600">Seat preview</p>
                        <div className="flex flex-wrap gap-1.5">
                          {preview.map((seatNumber) => <span key={seatNumber} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600">{seatNumber}</span>)}
                          {Number.isSafeInteger(seatCount) && seatCount > preview.length && Number.isSafeInteger(startNumber) && <span className="px-1 py-1 text-[11px] text-slate-500">… {seatCount - preview.length} more (ends at {hall.prefix.trim()}{startNumber + seatCount - 1})</span>}
                        </div>
                      </div>}
                    </div>}
                  </section>;
                })}
              </div>)}
          </section>}

          {!editing && createStep === 4 && <section className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Configure Lockers</h3>
                <p className="mt-0.5 text-xs text-slate-500">Configure multiple lockers for this branch. Leave quantity empty or 0 for no lockers.</p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div><label className="mb-1 block text-xs font-medium">Number of Lockers *</label><input type="number" required min="0" max="500" step="1" value={lockerConfig.quantity} onChange={(event) => regenerateLockers({ quantity: event.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/></div>
                <div><label className="mb-1 block text-xs font-medium">Locker Prefix</label><input value={lockerConfig.prefix} onChange={(event) => regenerateLockers({ prefix: event.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/></div>
                <div><label className="mb-1 block text-xs font-medium">Starting Number</label><input type="number" required min="0" value={lockerConfig.start_number} onChange={(event) => regenerateLockers({ start_number: event.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/></div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Size</label>
                  <StyledDropdown
                    label="Locker size"
                    value={lockerConfig.size}
                    onChange={(value) => regenerateLockers({ size: value })}
                    className="w-full"
                    options={["small","medium","large"].map((size) => ({ value: size, label: size[0].toUpperCase()+size.slice(1) }))}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
                <div><label className="mb-1 block text-xs font-medium">Monthly Fee (₹)</label><input type="number" min="0" step="0.01" value={lockerConfig.monthly_fee} onChange={(event) => regenerateLockers({ monthly_fee: event.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/></div>
                <div className="flex items-end"><button type="button" onClick={applyLockerDefaults} disabled={lockerConfig.lockers.length === 0} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50">Apply Defaults</button></div>
              </div>
              {lockerConfig.lockers.length > 0 && <div className="max-h-72 space-y-2 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3">
                {lockerConfig.lockers.map((locker, index) => <div key={index} className="grid grid-cols-1 gap-2 rounded-lg border border-slate-100 p-2 sm:grid-cols-3">
                  <input required value={locker.locker_number} onChange={(event) => updateLocker(index, { locker_number: event.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Locker number"/>
                  <StyledDropdown label={`Locker ${index + 1} size`} value={locker.size} onChange={(value) => updateLocker(index, { size: value })} className="w-full" options={["small","medium","large"].map((size) => ({ value: size, label: size[0].toUpperCase()+size.slice(1) }))}/>
                  <input type="number" required min="0" step="0.01" value={locker.monthly_fee} onChange={(event) => updateLocker(index, { monthly_fee: event.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
                </div>)}
              </div>}
          </section>}
          {!editing && createStep === 5 && <section className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-slate-900">Branch Details</h3>
              <dl className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div><dt className="text-slate-500">Branch Name</dt><dd className="font-semibold text-slate-800">{form.name}</dd></div>
                <div><dt className="text-slate-500">Code · City</dt><dd className="font-semibold text-slate-800">{form.code} · {form.city}</dd></div>
                <div className="sm:col-span-2"><dt className="text-slate-500">Address</dt><dd className="font-semibold text-slate-800">{form.address}</dd></div>
                <div><dt className="text-slate-500">Contact</dt><dd className="font-semibold text-slate-800">{form.phone || "—"} · {form.email || "—"}</dd></div>
                <div><dt className="text-slate-500">Hours · Status</dt><dd className="font-semibold text-slate-800">{form.open_time}–{form.close_time} · {form.is_active ? "Active" : "Inactive"}</dd></div>
              </dl>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Facility Summary</h3>
                <span className="rounded-full bg-[#DCEBE8] px-3 py-1 text-xs font-semibold text-[#05483F]">{facilityFloors.reduce((sum, floor) => sum + floor.halls.reduce((hallSum, hall) => hallSum + Number(hall.seat_count || 0), 0), 0)} total seats</span>
              </div>
              {facilityFloors.length === 0 ? <p className="mt-3 text-xs text-slate-500">No floors configured.</p> : <div className="mt-3 space-y-3">
                {facilityFloors.map((floor) => <div key={floor.key} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <h4 className="text-xs font-semibold text-slate-800">Floor {floor.floor_number} · {floor.name}</h4>
                  {floor.halls.length === 0 ? <p className="mt-2 text-xs text-slate-500">No study halls.</p> : <ul className="mt-2 space-y-1.5">
                    {floor.halls.map((hall) => <li key={hall.key} className="flex flex-col justify-between gap-1 text-xs sm:flex-row sm:items-center">
                      <span className="font-medium text-slate-700">{hall.name} · AC {hall.has_ac ? "Yes" : "No"} · Wi-Fi {hall.has_wifi ? "Yes" : "No"}</span>
                      <span className="text-slate-500">{hall.seat_count} {hall.seat_type.replaceAll("_", " ")} seats · {hall.prefix.trim()}{hall.start_num}–{hall.prefix.trim()}{Number(hall.start_num) + Number(hall.seat_count) - 1}</span>
                    </li>)}
                  </ul>}
                </div>)}
              </div>}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Locker Summary</h3>
                <span className="rounded-full bg-[#DCEBE8] px-3 py-1 text-xs font-semibold text-[#05483F]">{lockerConfig.lockers.length} lockers</span>
              </div>
              {lockerConfig.lockers.length === 0
                ? <p className="mt-3 text-xs text-slate-500">No lockers configured.</p>
                : <div className="mt-3 max-h-48 overflow-y-auto rounded-lg border border-slate-200">
                    <table className="min-w-full text-left text-xs"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-3 py-2">Locker</th><th className="px-3 py-2">Size</th><th className="px-3 py-2">Monthly Fee</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">{lockerConfig.lockers.map((locker, index) => <tr key={`${locker.locker_number}-${index}`}><td className="px-3 py-2 font-semibold">{locker.locker_number}</td><td className="px-3 py-2 capitalize">{locker.size}</td><td className="px-3 py-2">₹{locker.monthly_fee}</td></tr>)}</tbody>
                    </table>
                  </div>}
            </div>
          </section>}

          <div className="branch-form-footer sticky bottom-0 z-10 -mx-5 -mb-5 flex justify-end gap-2 border-t border-slate-100 bg-white px-5 py-4">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
            {!editing && createStep > 0 && <button type="button" disabled={saving} onClick={() => goToCreateStep(createStep - 1)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50">Back</button>}
            {!editing && createStep < CREATE_STEPS.length - 1
              ? <button type="button" disabled={saving} onClick={() => goToCreateStep(createStep + 1)} className="branch-form-primary-action rounded-lg bg-[#08645B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#064e49] disabled:opacity-50">Continue</button>
              : <button type="submit" disabled={saving} className="branch-form-primary-action rounded-lg bg-[#08645B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#064e49] disabled:opacity-50">{saving ? "Saving..." : editing ? "Update Branch" : "Create Branch"}</button>}
          </div>
        </form>
      </Modal>

      {/* Branch Details Modal */}
      <Modal open={!!selectedBranch} onClose={() => { setSelectedBranch(null); setBranchDetails(null); }} title={selectedBranch ? `${selectedBranch.name ?? "Branch"} (${selectedBranch.code ?? ""})` : "Branch Details"} maxWidth="max-w-4xl" className="branch-details-modal">
        {!selectedBranch || !branchDetails ? (<LoadingState label="Loading branch details..."/>) : (<div className="space-y-5">
            <section className="branch-details-info rounded-2xl border border-[#dce8e4] bg-[#f3f8f6] p-4 sm:p-5">
              <h4 className="text-sm font-semibold text-slate-900">Branch Information</h4>
              <dl className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div className="branch-details-field"><dt>Branch Name</dt><dd>{selectedBranch.name}</dd></div>
                <div className="branch-details-field"><dt>Branch Code</dt><dd>{selectedBranch.code}</dd></div>
                <div className="branch-details-field sm:col-span-2"><dt>Complete Address</dt><dd>{[selectedBranch.address, selectedBranch.city, selectedBranch.state, selectedBranch.pincode].filter(Boolean).join(", ")}</dd></div>
                <div className="branch-details-field"><dt>Contact Number</dt><dd>{selectedBranch.phone || "—"}</dd></div>
                <div className="branch-details-field"><dt>Email Address</dt><dd>{selectedBranch.email || "—"}</dd></div>
                <div className="branch-details-field"><dt>Branch Manager</dt><dd>{branchStaffRecords.find((staff) => staff.id === selectedBranch.manager_staff_id)?.users?.full_name ?? "Not assigned"}</dd></div>
                <div className="branch-details-field"><dt>Status</dt><dd><StatusBadge status={selectedBranch.is_active ? "active" : "inactive"}/></dd></div>
                <div className="branch-details-field"><dt>Opening Time</dt><dd>{branchDetails.timings.find((timing) => !timing.is_closed)?.open_time?.slice(0, 5) ?? "—"}</dd></div>
                <div className="branch-details-field"><dt>Closing Time</dt><dd>{branchDetails.timings.find((timing) => !timing.is_closed)?.close_time?.slice(0, 5) ?? "—"}</dd></div>
              </dl>
            </section>

            <section>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">Floors & Study Halls</h4>
                <span className="text-xs text-slate-500">{branchDetails.facilities.length} floors · {branchDetails.facilities.reduce((count, floor) => count + floor.halls.length, 0)} study halls</span>
              </div>
              {branchDetails.facilities.length === 0 ? <p className="rounded-xl border border-dashed border-[#d5e2dd] p-4 text-center text-xs text-slate-500">No floors or study halls configured for this branch.</p> : <div className="branch-details-table overflow-x-auto rounded-2xl border border-[#dce8e4]">
                <table className="min-w-[760px] w-full border-collapse text-left text-xs">
                  <thead className="bg-[#e2f1ec] text-[11px] uppercase tracking-wide text-[#0B3D33]">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 font-semibold">Floor</th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">Study Hall Name</th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">Total Seats</th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">Seat Prefix / Range</th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">AC</th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">Wi-Fi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e9f0ed]">
                    {branchDetails.facilities.flatMap((floor) => floor.halls.map((hall) => {
                      const orderedSeats = [...hall.seats].sort((a, b) => a.seat_number.localeCompare(b.seat_number, undefined, { numeric: true }));
                      const firstSeat = orderedSeats[0]?.seat_number ?? "";
                      const match = firstSeat.match(/^(.*?)(\d+)$/);
                      const prefix = match?.[1] ?? (firstSeat || "—");
                      const seatValues = orderedSeats.map((seat) => seat.seat_number.match(/^(.*?)(\d+)$/));
                      const isContiguous = seatValues.length > 0 && seatValues.every((value, index) =>
                        value && value[1] === prefix && Number(value[2]) === Number(match?.[2]) + index
                      );
                      const seatRange = orderedSeats.length === 0
                        ? "No seats"
                        : isContiguous
                          ? `${orderedSeats[0].seat_number} to ${orderedSeats[orderedSeats.length - 1].seat_number}`
                          : orderedSeats.map((seat) => seat.seat_number).join(", ");
                      return <tr key={hall.id} className="align-top transition-colors hover:bg-[#f5faf8]">
                        <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-700">{floor.floor_number} · {floor.name}</td>
                        <td className="px-3 py-3 font-semibold text-slate-800">{hall.name}</td>
                        <td className="px-3 py-3 text-slate-700">{orderedSeats.length}</td>
                        <td className="max-w-[260px] px-3 py-3 text-slate-600"><span className="font-medium text-slate-700">{prefix}</span><span className="mt-1 block break-words">{seatRange}</span></td>
                        <td className="px-3 py-3"><span className={hall.has_ac ? "font-medium text-emerald-700" : "text-slate-500"}>{hall.has_ac ? "Yes" : "No"}</span></td>
                        <td className="px-3 py-3"><span className={hall.has_wifi ? "font-medium text-emerald-700" : "text-slate-500"}>{hall.has_wifi ? "Yes" : "No"}</span></td>
                      </tr>;
                    }))}
                  </tbody>
                </table>
              </div>}
            </section>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="branch-details-summary-card rounded-xl border border-[#dce8e4] bg-white p-3">
                <p className="flex items-center gap-1 text-xs text-slate-500"><Users className="h-3.5 w-3.5"/> Students</p>
                <p className="mt-1 text-lg font-bold">{branchDetails.students.length}</p>
              </div>
              <div className="branch-details-summary-card rounded-xl border border-[#dce8e4] bg-white p-3">
                <p className="flex items-center gap-1 text-xs text-slate-500"><BookOpen className="h-3.5 w-3.5"/> Book Copies</p>
                <p className="mt-1 text-lg font-bold">{branchDetails.booksCount}</p>
              </div>
              <div className="branch-details-summary-card rounded-xl border border-[#dce8e4] bg-white p-3">
                <p className="flex items-center gap-1 text-xs text-slate-500"><Armchair className="h-3.5 w-3.5"/> Seats</p>
                <p className="mt-1 text-lg font-bold">{branchDetails.seatsCount}</p>
              </div>
              <div className="branch-details-summary-card rounded-xl border border-[#dce8e4] bg-white p-3">
                <p className="flex items-center gap-1 text-xs text-slate-500"><IndianRupee className="h-3.5 w-3.5"/> Net</p>
                <p className="mt-1 text-lg font-bold text-emerald-700">
                  ₹{(branchDetails.income - branchDetails.expenses).toLocaleString("en-IN")}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                  <Users className="h-3.5 w-3.5"/> Assigned Staff
                </h4>
                <div className="branch-details-list space-y-1.5 rounded-xl border border-[#dce8e4] bg-white p-3 text-xs">
                  {branchDetails.staff.length === 0 ? (<p className="text-slate-400">No staff assigned.</p>) : (branchDetails.staff.map((s) => (<div key={s.id} className="branch-details-list-row flex justify-between">
                        <span className="font-medium text-slate-800">{s.staff?.users?.full_name}</span>
                        <span className="text-slate-500">{s.staff?.designation}</span>
                      </div>)))}
                </div>
              </div>

              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                  <Clock className="h-3.5 w-3.5"/> Working Timings
                </h4>
                <div className="branch-details-list max-h-40 space-y-1 overflow-y-auto rounded-xl border border-[#dce8e4] bg-white p-3 text-xs">
                  {branchDetails.timings.map((t) => (<div key={t.id} className="branch-details-list-row flex justify-between">
                      <span className="font-medium text-slate-700">{DAYS[t.day_of_week]}</span>
                      <span className="text-slate-500">
                        {t.is_closed ? "Closed" : `${t.open_time.slice(0, 5)} – ${t.close_time.slice(0, 5)}`}
                      </span>
                    </div>))}
                </div>
              </div>
            </div>

            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                <Calendar className="h-3.5 w-3.5"/> Branch Holidays
              </h4>
              <form onSubmit={addHoliday} className="branch-details-holiday-form mb-2 flex gap-2">
                <input type="date" required value={holidayForm.holiday_date} onChange={(e) => setHolidayForm({ ...holidayForm, holiday_date: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"/>
                <input type="text" required placeholder="Holiday name (e.g. Gudi Padwa)" value={holidayForm.name} onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })} className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"/>
                <button type="submit" className="rounded-lg bg-[#078b89] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#076f72]">
                  Add
                </button>
              </form>
              <div className="space-y-1 text-xs text-slate-600">
                {branchDetails.holidays.map((h) => (<div key={h.id} className="flex justify-between rounded border border-slate-100 px-2.5 py-1.5">
                    <span className="font-medium">{h.name}</span>
                    <span>{h.holiday_date}</span>
                  </div>))}
              </div>
            </div>
          </div>)}
      </Modal>
      <ConfirmDialog
        open={!!confirmBranch}
        onClose={() => setConfirmBranch(null)}
        onConfirm={() => toggleActive(confirmBranch)}
        title={confirmBranch?.is_active ? "Deactivate branch?" : "Activate branch?"}
        message={confirmBranch?.is_active
          ? "Staff assignments to this branch will be disabled. Staff profiles and records will not be deleted."
          : "This will reactivate the branch. Staff can be assigned again from Staff Management."}
        confirmLabel={confirmBranch?.is_active ? "Deactivate branch" : "Activate branch"}
        className="branch-confirm-dialog"
      />
    </div>);
}
