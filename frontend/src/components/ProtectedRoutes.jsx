import { useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { getToken } from "../utils/tokenOp";
const ProtectedRoute = ({ children }) => {
  const navigate = useNavigate();
  const token = getToken();
  // 1. Check if token exists at all. If not, stop here.
  if (!token) {
    // We use useEffect for navigation to avoid "side-effects during render"

    useEffect(() => {
      navigate("/login");
    }, [navigate]);
    return null; // Don't run any more code!
  }

  return (
    <div className="relative">
      {children}
    </div>
  );
};

export default ProtectedRoute;