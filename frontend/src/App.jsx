import {
  createBrowserRouter,
  Link,
  Navigate,
  Outlet,
  RouterProvider,
  useLocation,
} from "react-router-dom";
import Login from "./pages/Login";
import Register from "./pages/Register";
import PostComments from "./pages/PostComments";
import ProfilePage from "./pages/ProfilePage";
import Settings from "./pages/Settings";
import AuthProvider from "./auth/AuthProvider";
import { useAuth } from "./auth/AuthContext";
import AppLayout from "./components/AppLayout";

function RequireAuth() {
  const { user, loading, error, retry, logout } = useAuth();
  const location = useLocation();
  if (loading)
    return (
      <p role="status" className="p-8">
        Loading your account…
      </p>
    );
  if (error)
    return (
      <div className="space-y-4 p-8">
        <p role="alert">{error}</p>
        <button onClick={retry}>Try again</button>
        <button className="ml-4" onClick={logout}>
          Back to login
        </button>
      </div>
    );
  return user ? (
    <Outlet />
  ) : (
    <Navigate
      to={`/login?returnTo=${encodeURIComponent(location.pathname)}`}
      replace
    />
  );
}

const router = createBrowserRouter([
  { path: "/login", element: <Login /> },
  { path: "/register", element: <Register /> },
  {
    element: <AppLayout />,
    children: [
      { path: "/", element: <Navigate to="/profile" replace /> },
      { path: "/profile/:userId", element: <ProfilePage /> },
      { path: "/posts/:postId/comments", element: <PostComments /> },
      {
        element: <RequireAuth />,
        children: [
          { path: "/profile", element: <ProfilePage /> },
          { path: "/settings", element: <Settings /> },
        ],
      },
      {
        path: "*",
        element: (
          <main className="p-10">
            <h1 className="text-2xl">Page not found</h1>
            <Link className="text-button-primary" to="/">
              Go to your profile
            </Link>
          </main>
        ),
      },
    ],
  },
]);

export default function App() {
  return (
    <AuthProvider>
      <div className="min-h-screen font-main bg-bg-primary text-text-primary relative overflow-x-hidden">
        <RouterProvider router={router} />
      </div>
    </AuthProvider>
  );
}
