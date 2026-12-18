"use client";

import React, { useEffect, useState } from "react";
import { useAdminAuth, useAdminState, usePermission } from "@/lib/adminStore";
import { useRouter, useParams } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  Users,
  LogOut,
  Shield,
  CheckCircle,
  Clock,
  TrendingUp,
  MessageCircle,
  Flag,
  ArrowLeft,
} from "lucide-react";

interface IAMUserProfile {
  id: string;
  fullName: string;
  email: string;
  roleName: string;
  permissions: string[];
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string;
  // Activity tracking
  totalTimeSpent: number;  // in seconds
  lastActiveAt: string;
  pagesVisited: string[];
  sessionCount: number;
}

export default function UserProfilePage() {
  const { id } = useParams();
  const userId = id || "";
  const router = useRouter();
  const { isSignedIn, signOut } = useAdminAuth();
  const state = useAdminState();
  const canViewTime = usePermission("analytics:read");

  const [userProfile, setUserProfile] = useState<IAMUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSignedIn || !userId) {
      setLoading(false);
      router.push("/admin/users");
      return;
    }

    // Fetch user profile from backend
    fetch(`/api/admin/users/${userId}`, {
      headers: {
        Authorization: `Bearer ${readToken()}`,
        "Content-Type": "application/json",
      },
    })
      .then((res) => {
        if (!res.ok) throw new Error("User not found");
        return res.json();
      })
      .then((data) => {
        setUserProfile(data as IAMUserProfile);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, [isSignedIn, userId]);

  if (loading) return <div className="h-96 flex items-center justify-center">Loading profile...</div>;
  if (error) return <div className="p-4 text-red-600">Error: {error}</div>;
  if (!userProfile) return <div className="p-4">User not found</div>;

  // Calculate activity summary
  const totalHours = Math.round(userProfile.totalTimeSpent / 3600);
  const totalMinutes = Math.round((userProfile.totalTimeSpent % 3600) / 60);

  return (
    <div className="min-h-screen bg-[var(--eq-background)] p-8">
      <div className="max-w-3xl mx-auto">
        {/* Header Back Button */}
        <div className="flex items-center justify-between mb-8">
          <button
            onClick={() => router.push("/admin/users")}
            className="adm-surface-muted rounded-lg p-2 hover:bg-[var(--eq-surface)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Users
          </button>
          <h1 className="text-2xl font-bold">User Profile</h1>
        </div>

        {/* User Info Card */}
        <div className="adm-card rounded-2xl border p-6 mb-8">
          <div className="flex items-center gap-4 mb-4">
            <Users className="h-10 w-10 text-[var(--eq-accent)]" aria-hidden="true" />
            <div>
              <p className="adm-text-subtle text-[10px] font-bold tracking-[0.12em] uppercase">Full Name</p>
              <p className="text-[16px] font-medium">{userProfile.fullName}</p>
              <p className="adm-text-subtle text-[10px]">{userProfile.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 mt-4">
            <div>
              <p className="adm-text-subtle text-[10px] font-bold tracking-[0.12em] uppercase">Role</p>
              <p className="text-[14px] font-medium text-[var(--eq-accent)]">{userProfile.roleName}</p>
            </div>
            <div>
              <p className="adm-text-subtle text-[10px] font-bold tracking-[0.12em] uppercase">Status</p>
              <p className={userProfile.isActive ? "text-emerald-600" : "text-red-600"}>
                {userProfile.isActive ? "Active" : "Suspended"}
              </p>
            </div>
          </div>

          {/* Activity Timeline */}
          <div className="mt-8">
            <h2 className="adm-text-subtle text-[10px] font-bold tracking-[0.1em] uppercase mb-3">
              Activity Summary
            </h2>
            
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="adm-card rounded-xl border p-4">
                <div className="flex items-center gap-3">
                  <Clock className="h-5 w-5 text-[var(--eq-accent)]" aria-hidden="true" />
                  <div>
                    <p className="adm-text-subtle text-[10px] font-bold tracking-[0.1em] uppercase">Total Time Spent</p>
                    <p className="text-2xl font-bold">{totalHours}h {totalMinutes}m</p>
                  </div>
                </div>
              </div>
              <div className="adm-card rounded-xl border p-4">
                <div className="flex items-center gap-3">
                  <TrendingUp className="h-5 w-5 text-[var(--eq-accent)]" aria-hidden="true" />
                  <div>
                    <p className="adm-text-subtle text-[10px] font-bold tracking-[0.1em] uppercase">Sessions</p>
                    <p className="text-2xl font-bold">{userProfile.sessionCount}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Pages Visited */}
            {canViewTime && userProfile.pagesVisited.length > 0 && (
              <div className="mt-6">
                <h3 className="adm-text-subtle text-[10px] font-bold tracking-[0.1em] uppercase mb-3">
                  Pages Visited ({userProfile.pagesVisited.length})
                </h3>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {userProfile.pagesVisited.slice(0, 10).map((page: string) => (
                    <div
                      key={page}
                      className="adm-surface-muted rounded-xl p-2 flex items-center gap-2"
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="text-[10px]">{page}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Permission check notice */}
            {!canViewTime && (
              <div className="mt-6 p-4 bg-[var(--eq-surface)] rounded-xl text-center">
                <p className="adm-text-subtle text-[10px]">
                  <Shield className="h-4 w-4 mr-2" aria-hidden="true" /> Time spent analytics are
                  hidden from IAM users. <a
                    href="#"
                    onClick={() => window.dispatchEvent(new Event("eq14-request-analytics-perm"))}
                    className="underline text-[var(--eq-accent)] hover:text-[var(--eq-accent)]/90"
                  >
                    Request permission
                  </a>
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Helper to read token from sessionStorage
function readToken(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem("eq14_admin_jwt_v1") || "";
  } catch {
    return "";
  }
}