export function storeToken(token) {
  if (typeof token !== "string" || !token.trim()) return false;
  window.localStorage.setItem("token", token);
  window.dispatchEvent(new Event("auth-change"));
  return true;
}

export function getToken() {
  try {
    return window.localStorage.getItem("token");
  } catch {
    return null;
  }
}

// Display-only convenience; the backend always verifies the signature and account.
export function decodeToken() {
  try {
    const payload = getToken()?.split(".")[1];
    if (!payload) return null;
    const bytes = Uint8Array.from(
      atob(payload.replace(/-/g, "+").replace(/_/g, "/")),
      (char) => char.charCodeAt(0),
    );
    const user = JSON.parse(new TextDecoder().decode(bytes));
    return Number.isSafeInteger(user.id) && user.exp * 1000 > Date.now()
      ? user
      : null;
  } catch {
    return null;
  }
}

export function deleteToken() {
  window.localStorage.removeItem("token");
  window.dispatchEvent(new Event("auth-change"));
}
