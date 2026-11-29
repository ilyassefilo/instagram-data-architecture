import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import Profile from "./Profile";
import ProfileExtras from "../components/ProfileExtras";

// Adapt routing and authentication to the original component's props.
export default function ProfilePage() {
  const { userId } = useParams();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  if (loading) return <p role="status" className="p-8">Loading your account…</p>;
  return <ConnectedProfile key={`${userId || user?.id}:${user?.id ?? "guest"}`}
    userId={userId || user?.id} viewerId={user?.id}
    onEditProfile={() => navigate("/settings")} />;
}

function ConnectedProfile({ userId, viewerId, onEditProfile }) {
  const [people, setPeople] = useState(null);
  return (
    <Profile userId={userId} loggedInUserId={viewerId}
      onEditProfile={onEditProfile} onConnections={setPeople}>
      {(profile, refresh) => (
        <ProfileExtras profile={profile} viewerId={viewerId}
          people={people} setPeople={setPeople} refresh={refresh} />
      )}
    </Profile>
  );
}
