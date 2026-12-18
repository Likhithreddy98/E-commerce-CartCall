export type UserRole = "customer" | "admin" | "support";
export interface User {
  clerkUserId: string;
  displayName: string | null;
  email: string;
  role: UserRole;
  updatedAt: Date;
}
