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
      <LayoutNav>
        <Home />
      </LayoutNav>
    ),
  },
  {
    path: "/search",
    element: (
      <LayoutNav>
        <Search />
      </LayoutNav>
    ),
  },
  {
    path: "/discover",
    element: (
      <LayoutNav>
        <Discover />
      </LayoutNav>
    ),
  },
  {
    path: "/reels",
    element: (
      <LayoutNav>
        <Reels />
      </LayoutNav>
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
      <LayoutNav>
        <Settings />
      </LayoutNav>
    ),
  },
  {
    path: "/profile/:id",
    element: (
      <LayoutNav>
        <Profile />
      </LayoutNav>
    ),
  },
  {
    path: "/post",
    element: (
      <LayoutNav>
        <PostReel />
      </LayoutNav>
    ),
  },
  {
    path: "/posts/:postId",
    element: (
      <LayoutNav>
        <RenderPost />
      </LayoutNav>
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
