import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: "user" | "admin";
      onboarded?: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    role?: "user" | "admin";
    onboarded?: boolean;
  }
}
