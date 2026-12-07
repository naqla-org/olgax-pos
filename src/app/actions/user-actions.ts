"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

function normalizePhone(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/[\s\-()]/g, "");
  return cleaned || null;
}

/**
 * Hash a password using Better Auth's scrypt parameters (N=16384, r=16, p=1, dkLen=64).
 */
async function hashScryptPassword(password: string): Promise<string> {
  const saltHex = crypto.randomBytes(16).toString("hex");
  const keyBuf = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(
      password.normalize("NFKC"),
      saltHex,
      64,
      { N: 16384, r: 16, p: 1, maxmem: 128 * 16384 * 16 * 2 },
      (err, derived) => {
        if (err) reject(err);
        else resolve(derived);
      }
    );
  });
  return `${saltHex}:${keyBuf.toString("hex")}`;
}

function generateReadablePassword(length = 10): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#";
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

// ---- Schemas ----

const createUserSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  phone: z.string().max(30).optional().or(z.literal("")),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["ADMIN", "CASHIER"]),
});

const updateUserSchema = z.object({
  name: z.string().min(1, "Name is required").optional(),
  email: z.string().email("Invalid email").optional(),
  phone: z.string().max(30).optional().or(z.literal("")),
  role: z.enum(["ADMIN", "CASHIER"]).optional(),
});

const updateProfileSchema = z.object({
  name: z.string().min(1, "Name is required").optional(),
  email: z.string().email("Invalid email").optional(),
  phone: z.string().max(30).optional().or(z.literal("")),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .refine((pwd) => pwd !== "", "New password is required"),
});

// ---- Helper: Check Admin Authorization ----

async function checkAdminAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    throw new Error("Unauthorized: Please log in");
  }
  if (session.user.role !== "ADMIN") {
    throw new Error("Forbidden: Admin access required");
  }
  return session;
}

// ---- Actions ----

export async function createUserAction(data: z.infer<typeof createUserSchema>) {
  await checkAdminAuth();

  const parsed = createUserSchema.safeParse(data);
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }

  const { name, email, password, role } = parsed.data;
  const phone = normalizePhone(parsed.data.phone);

  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return { error: "User with this email already exists" };
    }

    if (phone) {
      const existingPhone = await prisma.user.findUnique({ where: { phone } });
      if (existingPhone) {
        return { error: "User with this phone number already exists" };
      }
    }

    await auth.api.signUpEmail({
      body: { name, email, password },
    });

    const user = await prisma.user.update({
      where: { email },
      data: { role, phone },
      select: {
        id: true,
        email: true,
        phone: true,
        name: true,
        role: true,
        createdAt: true,
      },
    });

    revalidatePath("/settings/users");
    return { success: true, user };
  } catch (err) {
    console.error("Create user error:", err);
    return { error: err instanceof Error ? err.message : "Failed to create user" };
  }
}

export async function updateUserAction(id: string, data: z.infer<typeof updateUserSchema>) {
  const session = await checkAdminAuth();

  const parsed = updateUserSchema.safeParse(data);
  if (!parsed.success) {
    return { error: "Validation failed", details: parsed.error.issues };
  }

  const updates = parsed.data;
  const normalizedPhone = updates.phone !== undefined ? normalizePhone(updates.phone) : undefined;

  try {
    if (updates.role && updates.role !== "ADMIN" && session.user.id === id) {
      return { error: "Cannot demote yourself from admin role" };
    }

    if (updates.email) {
      const existingUser = await prisma.user.findFirst({
        where: { email: updates.email, NOT: { id } },
      });
      if (existingUser) {
        return { error: "Email already in use" };
      }
    }

    if (normalizedPhone) {
      const existingPhone = await prisma.user.findFirst({
        where: { phone: normalizedPhone, NOT: { id } },
      });
      if (existingPhone) {
        return { error: "Phone number already in use" };
      }
    }

    const user = await prisma.user.update({
      where: { id },
      data: {
        ...(updates.name && { name: updates.name }),
        ...(updates.email && { email: updates.email }),
        ...(normalizedPhone !== undefined && { phone: normalizedPhone }),
        ...(updates.role && { role: updates.role }),
      },
    });

    revalidatePath("/settings/users");
    return { success: true, user };
  } catch (err) {
    console.error("Update user action error:", err);
    return { error: err instanceof Error ? err.message : "Failed to update user" };
  }
}

/**
 * Generates or sets a new password for a target user (Admin only).
 * Returns the plain-text password once so the admin can share it with the user.
 */
export async function adminResetUserPasswordAction(
  userId: string,
  requestedPassword?: string
) {
  const session = await checkAdminAuth();

  const newPassword = requestedPassword?.trim() || generateReadablePassword(10);
  if (newPassword.length < 6) {
    return { error: "Password must be at least 6 characters" };
  }

  try {
    const target = await prisma.user.findUnique({ where: { id: userId } });
    if (!target) {
      return { error: "User not found" };
    }

    const hashedPassword = await hashScryptPassword(newPassword);

    const existingAccount = await prisma.account.findFirst({
      where: { userId, providerId: "credential" },
    });

    if (existingAccount) {
      await prisma.account.update({
        where: { id: existingAccount.id },
        data: { password: hashedPassword },
      });
    } else {
      await prisma.account.create({
        data: {
          userId,
          accountId: userId,
          providerId: "credential",
          password: hashedPassword,
        },
      });
    }

    // Revoke existing sessions for other users so they must sign in with the new password
    if (userId !== session.user.id) {
      await prisma.session.deleteMany({ where: { userId } });
    }

    revalidatePath("/settings/users");
    return { success: true, password: newPassword };
  } catch (err) {
    console.error("Admin reset password error:", err);
    return { error: err instanceof Error ? err.message : "Failed to reset password" };
  }
}

export async function deleteUserAction(id: string) {
  const session = await checkAdminAuth();

  try {
    if (id === session.user.id) {
      return { error: "Cannot delete your own account" };
    }

    const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
    const targetUser = await prisma.user.findUnique({ where: { id } });
    if (targetUser?.role === "ADMIN" && adminCount === 1) {
      return { error: "Cannot delete the last admin account" };
    }

    const [salesCount, refundsCount, adjustmentsCount] = await Promise.all([
      prisma.sale.count({ where: { userId: id } }),
      prisma.refund.count({ where: { userId: id } }),
      prisma.stockAdjustment.count({ where: { userId: id } }),
    ]);

    if (salesCount > 0 || refundsCount > 0 || adjustmentsCount > 0) {
      return {
        error: "Cannot delete this user because they have historical sales, refunds, or stock adjustments in the system. You can update their name or change their role instead to preserve audit logs.",
      };
    }

    await prisma.user.delete({ where: { id } });

    revalidatePath("/settings/users");
    return { success: true };
  } catch (err) {
    console.error("Delete user action error:", err);
    return { error: err instanceof Error ? err.message : "Failed to delete user" };
  }
}

export async function updateProfileAction(data: z.infer<typeof updateProfileSchema>) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return { error: "Unauthorized" };
  }

  const parsed = updateProfileSchema.safeParse(data);
  if (!parsed.success) {
    return { error: "Validation failed", details: parsed.error.issues };
  }

  const { name, email } = parsed.data;
  const normalizedPhone = parsed.data.phone !== undefined ? normalizePhone(parsed.data.phone) : undefined;

  try {
    if (normalizedPhone) {
      const existingPhone = await prisma.user.findFirst({
        where: { phone: normalizedPhone, NOT: { id: session.user.id } },
      });
      if (existingPhone) {
        return { error: "Phone number already in use" };
      }
    }

    await auth.api.updateUser({
      body: {
        ...(name && { name }),
        ...(email && { email }),
      },
      headers: await headers(),
    });

    if (normalizedPhone !== undefined) {
      await prisma.user.update({
        where: { id: session.user.id },
        data: { phone: normalizedPhone },
      });
    }

    const updatedUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        email: true,
        phone: true,
        name: true,
        role: true,
        emailVerified: true,
      },
    });

    revalidatePath("/settings/profile");
    revalidatePath("/pos");
    return { success: true, user: updatedUser };
  } catch (err) {
    console.error("Update profile action error:", err);
    return { error: err instanceof Error ? err.message : "Failed to update profile" };
  }
}

export async function changePasswordAction(data: z.infer<typeof changePasswordSchema>) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return { error: "Unauthorized: Please log in" };
  }

  const parsed = changePasswordSchema.safeParse(data);
  if (!parsed.success) {
    return { error: "Validation failed", details: parsed.error.issues };
  }

  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
      },
      headers: await headers(),
    });

    return { success: true, message: "Password changed successfully" };
  } catch (err) {
    console.error("Change password action error:", err);
    return { error: err instanceof Error ? err.message : "Failed to change password" };
  }
}
