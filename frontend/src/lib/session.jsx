import * as Clerk from "@clerk/react";

const configured = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
const guest = { isLoaded: true, isSignedIn: false, userId: null };
const GuestProvider = ({ children }) => children;
const GuestVisibility = ({ when, children }) => (when === "signed-out" ? children : null);
const Unavailable = () => <span className="badge badge-outline">Guest mode</span>;

export const ClerkProvider = configured ? Clerk.ClerkProvider : GuestProvider;
export const useAuth = configured ? Clerk.useAuth : () => guest;
export const Show = configured ? Clerk.Show : GuestVisibility;
export const SignInButton = configured ? Clerk.SignInButton : Unavailable;
export const UserButton = Clerk.UserButton;
