import { useEffect,createContext, useContext, type ReactNode } from "react";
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
  useEffect(()=>{
  if (!isLoading && !user) {
    const link=location.pathname+location.search
    try{if(shared(link))sessionStorage.setItem("sharedLink",link)}catch{}
    setLocation("/login");
  }
  },[isLoading,user,setLocation])
  return user;
}

// بداية إدارة الجلسة المحلية: لا نترك رمز الحساب السابق في أي من المخزنين.
export function replaceLocalToken(_token?: string, _remember = false) {
  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      window[name].removeItem("auth_token");
    } catch {
      // قد يمنع المتصفح التخزين. تبقى الجلسة المحمية في ملف الارتباط.
    }
  }
  // نعتمد على ملف ارتباط HttpOnly لنفس الموقع في المتصفح وتطبيق الجوال.
}

export function finishLogout() {
  replaceLocalToken();
  // إعادة تحميل التطبيق تزيل بيانات الحساب المخزنة في ذاكرة الاستعلامات.
  window.location.replace("/login");
}
// نهاية إدارة الجلسة المحلية

function shared(path:string){return /^\/(benefit\/\d+|home\?story=\d+)$/.test(path)}
export function sharedLink(){
 try{const path=sessionStorage.getItem("sharedLink")||"";sessionStorage.removeItem("sharedLink");if(shared(path))return path}catch{}
 return "/home"
}
