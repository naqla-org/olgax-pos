"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Edit2, Trash2, KeyRound, RefreshCw, Copy, Check, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { EditUserForm } from "./edit-user-form";
import { adminResetUserPasswordAction, deleteUserAction } from "@/app/actions/user-actions";

export interface ManagedUser {
  id: string;
  email: string;
  phone?: string | null;
  name: string;
  role: "ADMIN" | "CASHIER";
  createdAt: Date;
  emailVerified: boolean;
}

interface UsersTableProps {
  users: ManagedUser[];
  onUserDeleted?: (userId: string) => void;
  onUserUpdated?: () => void;
}

export function UsersTable({ users, onUserDeleted, onUserUpdated }: UsersTableProps) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const locale = useLocale();
  const [deleting, setDeleting] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  // Admin password generator modal state
  const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null);
  const [resetLoading, setResetLoading] = useState(false);
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleDelete(userId: string) {
    if (!confirm(t("confirm_delete_user"))) return;

    setDeleting(userId);
    try {
      const result = await deleteUserAction(userId);

      if (result.error) {
        toast.error(result.error as string);
        setDeleting(null);
        return;
      }

      toast.success(t("user_deleted"));
      onUserDeleted?.(userId);
    } catch {
      toast.error(t("user_delete_failed"));
      setDeleting(null);
    }
  }

  function handleEditClick(user: ManagedUser) {
    setEditingUser(user);
    setEditOpen(true);
  }

  async function handleGeneratePassword(user: ManagedUser) {
    setResetLoading(true);
    setCopied(false);
    try {
      const res = await adminResetUserPasswordAction(user.id);
      if (res.error) {
        toast.error(res.error as string);
        return;
      }
      if (res.password) {
        setGeneratedPassword(res.password);
        toast.success(t("password_generated_success"));
      }
    } catch {
      toast.error(t("password_generate_failed"));
    } finally {
      setResetLoading(false);
    }
  }

  async function handleCopyPassword() {
    if (!generatedPassword) return;
    await navigator.clipboard.writeText(generatedPassword);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (users.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        {t("no_users")}
      </div>
    );
  }

  return (
    <div className="rounded-lg border overflow-hidden overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/50">
          <tr>
            <th className="px-4 py-3 text-start font-medium">{t("user_name")}</th>
            <th className="px-4 py-3 text-start font-medium">{t("user_email")}</th>
            <th className="px-4 py-3 text-start font-medium">{t("user_phone")}</th>
            <th className="px-4 py-3 text-start font-medium">{t("user_role")}</th>
            <th className="px-4 py-3 text-start font-medium">{t("user_joined")}</th>
            <th className="px-4 py-3 text-end font-medium">{t("user_actions")}</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {users.map((user) => (
            <tr key={user.id} className="hover:bg-muted/50 transition-colors">
              <td className="px-4 py-3 font-medium">{user.name || t("no_name")}</td>
              <td className="px-4 py-3 font-mono text-xs">{user.email}</td>
              <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                {user.phone || "—"}
              </td>
              <td className="px-4 py-3">
                <span
                  className={`inline-flex px-2 py-1 rounded text-xs font-medium ${
                    user.role === "ADMIN"
                      ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
                      : "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"
                  }`}
                >
                  {user.role === "ADMIN" ? t("role_admin") : t("role_cashier")}
                </span>
              </td>
              <td className="px-4 py-3 text-xs text-muted-foreground">
                {new Date(user.createdAt).toLocaleDateString(locale)}
              </td>
              <td className="px-4 py-3 text-end">
                <div className="flex justify-end gap-1.5">
                  <button
                    onClick={() => {
                      setResetTarget(user);
                      setGeneratedPassword(null);
                      setCopied(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium text-muted-foreground hover:bg-muted transition-colors"
                    title={t("reset_password_btn")}
                  >
                    <KeyRound className="h-3 w-3" />
                    {t("reset_password_btn")}
                  </button>
                  <button
                    onClick={() => handleEditClick(user)}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium text-muted-foreground hover:bg-muted transition-colors"
                  >
                    <Edit2 className="h-3 w-3" />
                    {tc("edit")}
                  </button>
                  <button
                    onClick={() => handleDelete(user.id)}
                    disabled={deleting === user.id}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <Trash2 className="h-3 w-3" />
                    {tc("delete")}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {editingUser && (
        <EditUserForm
          open={editOpen}
          onOpenChange={setEditOpen}
          user={editingUser}
          onSuccess={() => {
            setEditOpen(false);
            setEditingUser(null);
            onUserUpdated?.();
          }}
        />
      )}

      {/* Admin Password Generator Dialog */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border bg-background shadow-2xl">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary" />
                <h2 className="font-semibold">{t("reset_password_title")}</h2>
              </div>
              <button
                onClick={() => setResetTarget(null)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-start">
              <p className="text-sm text-muted-foreground">
                {t("reset_password_desc", { name: resetTarget.name || resetTarget.email })}
              </p>

              {generatedPassword ? (
                <div className="space-y-2 rounded-lg border border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/20 p-4">
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    {t("new_generated_password")}
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 rounded border bg-background px-3 py-2 font-mono text-base font-bold tracking-wider select-all">
                      {generatedPassword}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyPassword}
                      className="inline-flex h-10 items-center gap-1.5 rounded-md border bg-background px-3 text-xs font-medium hover:bg-muted"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? t("copied") : t("copy")}
                    </button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{t("share_password_hint")}</p>
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 rounded-lg border border-input hover:bg-muted transition-colors text-sm font-medium"
                >
                  {tc("close")}
                </button>
                <button
                  type="button"
                  onClick={() => handleGeneratePassword(resetTarget)}
                  disabled={resetLoading}
                  className="px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors text-sm font-medium inline-flex items-center gap-2"
                >
                  {resetLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  {generatedPassword ? t("regenerate_password") : t("generate_password")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
