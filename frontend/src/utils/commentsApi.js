import { BACKEND_URL } from "../constants/constants";
import { getToken, deleteToken } from "./tokenOp";

export async function commentsRequest(postId, suffix = "", options = {}) {
  if (!BACKEND_URL) throw new Error("The comments service is not configured.");
  const token = getToken();
  const response = await fetch(
    `${BACKEND_URL.replace(/\/$/, "")}/posts/${encodeURIComponent(postId)}/comments${suffix}`,
    {
      ...options,
      headers: {
        ...(token ? { Authorization: token } : {}),
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
    },
  );
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && getToken() === token) deleteToken();
    const error = new Error(response.status === 401
      ? "Your session has expired. Sign in again; your draft is saved."
      : data?.message || "Could not complete the comments request. Please try again.");
    error.status = response.status;
    throw error;
  }
  if (response.status !== 204 && !data) throw new Error("The comments service returned an invalid response.");
  return data;
}
