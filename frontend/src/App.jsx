import Login from "./pages/Login";
import Register from "./pages/Register";
import Profile from "./pages/Profile";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { BACKEND_URL } from "./constants/constants";
import NavBar from "./components/NavBar";
import Settings from "./pages/Settings";
import PostReel from "./pages/PostReel";
import RenderPost from "./pages/RenderPost";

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
        <RenderPost url={"6b0f8f9c85ad68c26e49857a"} />
      </LayoutNav>
    ),
    // TODO : this will be implemented after .
    //  errorElement: <NotFound />,
  },
  {
    path: "/login",
    element: <Login />,
  },
  {
    path: "/settings",
    element: <LayoutNav><Settings /></LayoutNav>,
  },
  {
    path: "/profile/:id",
    element: <LayoutNav><Profile /></LayoutNav> ,
  },
  {
    path: "/post",
    element: <LayoutNav><PostReel /></LayoutNav> ,
  },
  {
    path: "/register",
    element: <Register />,
  },
]);
/*
BASIC TESTS FOR TOKENS 
console.log(
  storeToken(
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VybmFtZSI6ImRhbnRlXzMiLCJwaG9uZV9udW1iZXIiOiIwNzA3MzM2MzczIiwiaWF0IjoxNzkxNjA0MDQ4LCJleHAiOjE3OTE2MDc2NDh9.lUseBShany1vgBh3yUWAiX2-8g_V5mTMkYIHs7CVeGY"
  ),
);
console.log(decodeToken());
*/
console.log(BACKEND_URL);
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
