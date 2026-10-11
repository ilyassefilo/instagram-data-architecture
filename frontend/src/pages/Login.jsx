import { useState } from "react";
import { APP_LOGO, BACKEND_URL } from "../constants/constants";
import { FiEye, FiEyeOff } from "react-icons/fi";

const Login = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  
const handleSubmit = async (e) => {
  e.preventDefault();

  if (!username.trim() || !password.trim()) {
    setError("Please fill in both fields.");
    return;
  }

  setError("");
  setLoading(true);

  try {
    const response = await fetch(`${BACKEND_URL}/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: username.trim(),
        password,
      }),
    });

    const contentType = response.headers.get("content-type");

    const data = contentType?.includes("application/json")
      ? await response.json()
      : null;

    if (!response.ok) {
      if (response.status === 404) {
        setError("Login service is not available yet.");
      } else {
        setError(data?.message || "Login failed. Please try again.");
      }
      return;
    }

    // Temporary: authentication session handling comes later.
    setError("");
    console.log("Login request successful!");

  } catch (error) {
    setError("Unable to connect to the login service.");
    console.error("Login request failed:", error);
  } finally {
    setLoading(false);
  }
};
  return (
    <div className="min-h-screen flex flex-col lg:flex-row">

      {/* LEFT SIDE: Branding and promotional content */}
      <div className="hidden lg:flex lg:w-1/2 bg-bg-primary flex-col p-10 border-r border-border">

        <img
          src={APP_LOGO}
          alt="Instagram"
          className="w-14"
        />

        <div className="flex-1 flex flex-col items-center justify-center gap-8">
          <h1 className="text-4xl text-center leading-relaxed">
            See everyday moments from your
            <span className="text-pink-500"> close friends.</span>
          </h1>

          {/* Promotional image will go here */}
        </div>

      </div>

      {/* RIGHT SIDE: Login form */}
      <div className="w-full lg:w-1/2 bg-bg-secondary flex items-center justify-center p-8">

        <form
          onSubmit={handleSubmit}
          className="w-full max-w-sm flex flex-col gap-4"
    >

          <h2 className="text-xl font-bold mb-2">
            Log into Instagram
          </h2>

          <input
            type="text"
            name="username"
            aria-label="Username"
            autoComplete="username"
            placeholder="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full p-4 bg-bg-tertiary border border-border rounded-xl"
          />

        <div className="relative w-full">
          <input
            type={showPassword ? "text" : "password"}
            name="password"
            aria-label="Password"
            autoComplete="current-password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full p-4 pr-12 bg-bg-tertiary border border-border rounded-xl"
          />

          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary cursor-pointer"
          >
            {showPassword ? <FiEyeOff size={20} /> : <FiEye size={20} />}
          </button>
        </div>

          {error && (
            <p className="text-red-500 text-sm text-center" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full p-3 bg-button-primary rounded-full font-bold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Logging in..." : "Log in"}
          </button>

        </form>

      </div>

    </div>
  );
};

export default Login;