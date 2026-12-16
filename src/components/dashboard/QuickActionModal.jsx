"use client";

import React, { useState } from "react";
import { X, CheckCircle2 } from "lucide-react";

const MODAL_TITLES = {
  "add-book": "Add New Book",
  "add-member": "Register New Member",
  "issue-book": "Issue Book to Member",
};

export default function QuickActionModal({ actionType, onClose, onSubmit }) {
  const [fieldOne, setFieldOne] = useState("");
  const [fieldTwo, setFieldTwo] = useState("");
  const [submitted, setSubmitted] = useState(false);

  if (!actionType) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!fieldOne.trim()) return;
    onSubmit?.(actionType, { fieldOne: fieldOne.trim(), fieldTwo: fieldTwo.trim() });
    setSubmitted(true);
    setTimeout(() => {
      setSubmitted(false);
      setFieldOne("");
      setFieldTwo("");
      onClose();
    }, 900);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5EEEE] bg-white shadow-2xl dark:border-[#1E3534] dark:bg-[#112222]">
        <div className="flex items-center justify-between border-b border-[#E5EEEE] px-5 py-4 dark:border-[#1E3534]">
          <h3 className="text-base font-bold text-[#101828] dark:text-white">
            {MODAL_TITLES[actionType] ?? "Quick Action"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-[#F0F8F8] hover:text-slate-600 dark:hover:bg-[#182E2D]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {submitted ? (
          <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-500" />
            <p className="mt-3 text-sm font-semibold text-[#101828] dark:text-white">
              Action recorded successfully!
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 p-5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {actionType === "add-book"
                  ? "Book Title"
                  : actionType === "add-member"
                  ? "Member Full Name"
                  : "Book Title / ISBN"}
              </label>
              <input
                type="text"
                required
                value={fieldOne}
                onChange={(e) => setFieldOne(e.target.value)}
                placeholder={
                  actionType === "add-book"
                    ? "e.g., Clean Architecture"
                    : actionType === "add-member"
                    ? "e.g., Aarav Sharma"
                    : "e.g., Effective Java"
                }
                className="w-full rounded-xl border border-[#E5EEEE] bg-[#F8FCFC] px-3.5 py-2.5 text-sm text-[#101828] focus:border-[#005F5B] focus:bg-white focus:outline-none dark:border-[#223B3A] dark:bg-[#182E2D] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {actionType === "add-book"
                  ? "Author"
                  : actionType === "add-member"
                  ? "Email or Phone"
                  : "Member Name"}
              </label>
              <input
                type="text"
                required
                value={fieldTwo}
                onChange={(e) => setFieldTwo(e.target.value)}
                placeholder={
                  actionType === "add-book"
                    ? "e.g., Robert C. Martin"
                    : actionType === "add-member"
                    ? "e.g., aarav@example.com"
                    : "e.g., Sneha Patil"
                }
                className="w-full rounded-xl border border-[#E5EEEE] bg-[#F8FCFC] px-3.5 py-2.5 text-sm text-[#101828] focus:border-[#005F5B] focus:bg-white focus:outline-none dark:border-[#223B3A] dark:bg-[#182E2D] dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#E5EEEE] px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-[#223B3A] dark:text-slate-300 dark:hover:bg-[#182E2D]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#005F5B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#004A47]"
              >
                Save & Continue
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
