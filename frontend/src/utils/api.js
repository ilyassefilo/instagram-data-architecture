import { BACKEND_URL } from "../constants/constants";
import { deleteToken, getToken } from "./tokenOp";

export async function apiRequest(path, options = {}) {
  const token = getToken();
  const response = await fetch(`${BACKEND_URL}${path}`, {
    ...options,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const data =
    response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && token && getToken() === token) deleteToken();
    const error = new Error(
      data?.message || "Unable to complete the request. Please try again.",
    );
    error.status = response.status;
    throw error;
  }
  if (response.status !== 204 && !data)
    throw new Error("The server returned an invalid response.");
  return data;
}

export function safeReturnTo(value) {
  return /^\/(?:profile(?:\/[1-9]\d*)?|settings|posts\/[a-fA-F0-9]{24}\/comments)$/.test(
    value || "",
  )
    ? value
    : "/profile";
}
