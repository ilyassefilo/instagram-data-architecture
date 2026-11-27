import Login from "./pages/Login";
import Register from "./pages/Register";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import {
  storeToken,
  getToken,
  deleteToken,
  decodeToken,
} from "./utils/tokenOp";
import { BACKEND_URL } from "./constants/constants"
import Profile from "./pages/Profile";

const router = createBrowserRouter([
  {
    path: "/",
    element: (
      <div className="">
        <h1 className="text-4xl">Main Page</h1>
        <a href="/login">Login</a>
      </div>
    ),
    // TODO : this will be implemented after .
    //  errorElement: <NotFound />,
  },
  {
    path: "/login",
    element: <Login />,
  },
  {
    path: "/register",
    element: <Register />,
  },
/*   {
    path: "/profile/:id",
    element: <Profile userId={:id} />,
  }, */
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
