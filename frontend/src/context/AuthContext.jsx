import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiRequest, getProfile, initializeCsrf } from "../api/client.js";

const AuthContext = createContext(null);

function getRole(profile) {
  if (profile.es_admin || profile.roles?.includes("Administrador")) {
    return "Administrador";
  }
  return "Garzon";
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState("");

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setAuthError("");
    try {
      setUser(await getProfile());
    } catch (error) {
      setUser(null);
      if (error.status !== 401) {
        setAuthError(error.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const login = useCallback(async (username, password) => {
    setAuthError("");
    await initializeCsrf();
    await apiRequest("/auth/login/", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    const profile = await getProfile();
    setUser(profile);
    return profile;
  }, []);

  const logout = useCallback(async () => {
    await apiRequest("/auth/logout/", { method: "POST" });
    setUser(null);
    setAuthError("");
  }, []);

  const value = useMemo(
    () => ({
      user,
      role: user ? getRole(user) : null,
      loading,
      authError,
      login,
      logout,
      reloadProfile: loadProfile,
    }),
    [user, loading, authError, login, logout, loadProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth debe utilizarse dentro de AuthProvider.");
  }
  return context;
}
