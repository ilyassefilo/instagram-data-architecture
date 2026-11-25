import { useEffect, useState, useSyncExternalStore } from "react";
import { AuthContext } from "./AuthContext";
import { apiRequest } from "../utils/api";
import { getToken, deleteToken } from "../utils/tokenOp";

function subscribe(callback) {
  window.addEventListener("auth-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("auth-change", callback);
    window.removeEventListener("storage", callback);
  };
}

export default function AuthProvider({ children }) {
  const token = useSyncExternalStore(subscribe, getToken, () => null);
  const [session, setSession] = useState({
    token: null,
    user: null,
    error: "",
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    apiRequest("/users/me", { signal: controller.signal })
      .then(({ user }) => {
        if (!controller.signal.aborted) setSession({ token, user, error: "" });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setSession({ token, user: null, error: error.message });
      });
    return () => controller.abort();
  }, [token, attempt]);
  const current = token && session.token === token;
  return (
    <AuthContext.Provider
      value={{
        user: current ? session.user : null,
        loading: Boolean(token && !current),
        error: current ? session.error : "",
        logout: deleteToken,
        retry: () => {
          setSession({ token: null, user: null, error: "" });
          setAttempt((value) => value + 1);
        },
        updateUser: (user) => setSession({ token, user, error: "" }),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
