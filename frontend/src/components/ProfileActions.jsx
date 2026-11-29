
import Button from "./Button";
import { useState } from "react";
import { BACKEND_URL } from "../constants/constants";
import { getToken } from "../utils/tokenOp";

const ProfileActions = ({
  profileUserId,
  loggedInUserId,
  initialFollowStatus,
  onFollowChange,
  onEditProfile,
}) => {
  // Check if the user is viewing their own profile
  // Convert both IDs to numbers
  const profileId = Number(profileUserId);
  const loggedInId = Number(loggedInUserId);

  // Store the current follow status
 const [followStatus, setFollowStatus] = useState(initialFollowStatus);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState("");
 
  // Send a Follow request to the backend
  const handleFollow = async () => {
    if (isProcessing) return;

    setError("");

    // Allows the function to wait for an API response
    const token = getToken();

    // The backend requires authentication
    if (!token) {
      setError("You must be logged in to follow someone.");
      console.error("You must be logged in to follow someone.");
      return;
    }

    setIsProcessing(true);

    try {
        // Sends an HTTP request to the backend
      const response = await fetch(
        `${BACKEND_URL.replace(/\/+$/, "")}/users/${profileId}/follow`,
        {
          method: "POST",
          headers: {
            
            Authorization: token,
          },
        }
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          typeof data?.message === "string" && data.message.trim()
            ? data.message
            : "Unable to follow this user.";
        throw new Error(message);
      }

      const nextStatus = data?.newFollow?.status;

      if (!["pending", "accepted"].includes(nextStatus)) {
        throw new Error("Invalid follow status returned by the server.");
      }

      setFollowStatus(nextStatus);
      onFollowChange?.(nextStatus);

      // The backend returns the created follow relationship
      console.log("Follow successful:", data);
    } catch (error) {
      setError(error.message || "Unable to follow this user. Please try again.");
      console.error("Follow request failed:", error);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUnfollow = async () => {
    if (isProcessing) return;

    setError("");

    const token = getToken();

    if (!token) {
      setError("You must be logged in to unfollow someone or cancel a request.");
      console.error("You must be logged in to unfollow someone or cancel a request.");
      return;
    }

    setIsProcessing(true);

    try {
      const response = await fetch(
        `${BACKEND_URL.replace(/\/+$/, "")}/users/${profileId}/follow`,
        {
          method: "DELETE",
          headers: {
            Authorization: token,
          },
        }
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          typeof data?.message === "string" && data.message.trim()
            ? data.message
            : "Unable to unfollow this user or cancel the request.";
        throw new Error(message);
      }

      setFollowStatus("none");
      onFollowChange?.("none");
    } catch (error) {
      setError(error.message || "Unable to unfollow this user or cancel the request.");
      console.error("Unfollow request failed:", error);
    } finally {
      setIsProcessing(false);
    }
  };




  // Check that both IDs are valid before comparing them
  const validIds =
    Number.isSafeInteger(profileId) &&
    Number.isSafeInteger(loggedInId) &&
    profileId > 0 &&
    loggedInId > 0 &&
    profileUserId != null &&
    loggedInUserId != null &&
    String(profileUserId).trim() !== "" &&
    String(loggedInUserId).trim() !== "";

    // Check if this is the logged-in user's profile
    const isOwnProfile = validIds && profileId === loggedInId;


  // Display Edit Profile for the logged-in user's own profile

  // Do not display profile actions if the user IDs are invalid
  if (!validIds) {
    return null;
  }


  if (isOwnProfile) {
    return <Button onClick={onEditProfile}>Edit Profile</Button>;
  }

  if (!["none", "pending", "accepted"].includes(followStatus)) {
    return <Button disabled>Follow status unavailable</Button>;
  }

  // Display the correct button for another user's profile
  let actionButton;

  if (followStatus === "accepted") {
    actionButton = <Button onClick={handleUnfollow} disabled={isProcessing}>Following</Button>;
  } else if (followStatus === "pending") {
    actionButton = <Button onClick={handleUnfollow} disabled={isProcessing}>Requested</Button>;
  } else {
    actionButton = <Button onClick={handleFollow} disabled={isProcessing}>Follow</Button>;
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {actionButton}
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
    </div>
  );
};

export default ProfileActions;
