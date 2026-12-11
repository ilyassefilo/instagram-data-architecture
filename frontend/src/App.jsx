import { createBrowserRouter, RouterProvider } from "react-router-dom";
import NavBar from "./components/NavBar";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import PostReel from "./pages/PostReel";
import RenderPost from "./pages/RenderPost";
import Search from "./pages/Search";
import Reels from "./pages/Reels";
import Discover from "./pages/Discover";
import ProtectedRoute from "./components/ProtectedRoutes";
const LayoutNav = ({ children }) => {
  return (
    <>
      <NavBar />
      {children}
    </>
  );
};

const router = createBrowserRouter([
  {
    path: "/",
    element: (
      <ProtectedRoute>
        <LayoutNav>
          <Home />
        </LayoutNav>
      </ProtectedRoute>
    ),
  },
  {
    path: "/search",
    element: (
      <ProtectedRoute>
        <LayoutNav>
          <Search />
        </LayoutNav>
      </ProtectedRoute>
    ),
  },
  {
    path: "/discover",
    element: (
      <ProtectedRoute>
        <LayoutNav>
          <Discover />
        </LayoutNav>
      </ProtectedRoute>
    ),
  },
  {
    path: "/reels",
    element: (
      <ProtectedRoute>
        <LayoutNav>
          <Reels />
        </LayoutNav>
      </ProtectedRoute>
    ),
  },
  {
    path: "/login",
    element: <Login />,
  },
  {
    path: "/register",
    element: <Register />,
  },
  {
    path: "/settings",
    element: (
      <ProtectedRoute>
        <LayoutNav>
          <Settings />
        </LayoutNav>
      </ProtectedRoute>
    ),
  },
  {
    path: "/profile/:id",
    element: (
      <ProtectedRoute>
        <LayoutNav>
          <Profile />
        </LayoutNav>
      </ProtectedRoute>
    ),
  },
  {
    path: "/post",
    element: (
      <ProtectedRoute>
        <LayoutNav>
          <PostReel />
        </LayoutNav>
      </ProtectedRoute>
    ),
  },
  {
    path: "/posts/:postId",
    element: (
      <ProtectedRoute>
        <LayoutNav>
          <RenderPost />
        </LayoutNav>
      </ProtectedRoute>
    ),
  },
]);

const App = () => {
  return (
    <div
      className="w-screen min-h-screen font-main
      bg-bg-primary text-text-primary
      relative overflow-x-hidden"
    >
      <RouterProvider router={router} />
    </div>
  );
};

export default App;
