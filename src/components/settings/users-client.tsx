"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Users } from "lucide-react";
import { UsersTable, type ManagedUser } from "./users-table";
import { CreateUserForm } from "./create-user-form";

interface UsersClientProps {
  initialUsers: ManagedUser[];
}

export function UsersClient({ initialUsers }: UsersClientProps) {
  const t = useTranslations("settings");
  const [users, setUsers] = useState<ManagedUser[]>(initialUsers);
  const [createOpen, setCreateOpen] = useState(false);

  function handleUserDeleted(userId: string) {
    setUsers((prev) => prev.filter((u) => u.id !== userId));
  }

  function refreshUsers() {
    fetch("/api/users")
      .then((res) => res.json())
      .then((data) => {
        if (data.users) {
          setUsers(data.users);
        }
      })
      .catch(() => {});
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Users className="h-4 w-4" />
          <span>{t("users_count", { count: users.length })}</span>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="px-4 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors text-sm font-medium"
        >
          {t("add_user")}
        </button>
      </div>

      <UsersTable
        users={users}
        onUserDeleted={handleUserDeleted}
        onUserUpdated={refreshUsers}
      />

      <CreateUserForm
        open={createOpen}
        onOpenChange={setCreateOpen}
        onUserCreated={refreshUsers}
      />
    </>
  );
}
