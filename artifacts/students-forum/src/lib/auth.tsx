import { createContext, useContext, type ReactNode } from "react";
import {
  useGetCurrentUser,
  getGetCurrentUserQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";

type CurrentUser = {
  id: number;
  username: string;
  // البريد متاح فقط من استجابة الحساب الحالي.
  email?: string | null;
  displayName: string;
  gender: "male" | "female";
  country?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  isAdmin?: boolean;
  isMainAdmin?: boolean;
  isActive?: boolean;
  createdAt: string | Date;
} | null;

type AuthContextValue = {
  user: CurrentUser;
  isLoading: boolean;
  refresh: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useGetCurrentUser({
    query: { queryKey: getGetCurrentUserQueryKey() },
  });
  const user = (data?.user as CurrentUser) ?? null;

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        refresh: () => {
          queryClient.invalidateQueries({
            queryKey: getGetCurrentUserQueryKey(),
          });
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function useRequireAuth(): CurrentUser {
  const { user, isLoading } = useAuth();
  const [, setLocation] = useLocation();
  if (!isLoading && !user) {
    setLocation("/login");
  }
  return user;
}

// بداية إدارة الجلسة المحلية: لا نترك رمز الحساب السابق في أي من المخزنين.
export function replaceLocalToken(token?: string, remember = false) {
  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      window[name].removeItem("auth_token");
    } catch {
      // قد يمنع المتصفح التخزين. تبقى الجلسة المحمية في ملف الارتباط.
    }
  }
  if (token) {
    try {
      (remember ? localStorage : sessionStorage).setItem("auth_token", token);
    } catch {
      // يبقى تسجيل الدخول ممكناً عبر ملف الارتباط.
    }
  }
}

export function finishLogout() {
  replaceLocalToken();
  // إعادة تحميل التطبيق تزيل بيانات الحساب المخزنة في ذاكرة الاستعلامات.
  window.location.replace("/login");
}
// نهاية إدارة الجلسة المحلية
