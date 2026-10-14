import { useState } from "react";
import { Link } from "react-router-dom";
import { BACKEND_URL } from "../constants/constants";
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
      <div className="hidden lg:flex lg:w-[62%] bg-[#0d1113] flex-col p-12 border-r border-[#4d4c50]">

        <img
          src="/login-logo.webp"
          alt="Instagram"
          width="60"
          height="60"
          className="w-15 h-15"
        />

        <div className="flex flex-col items-center gap-10 mt-12">
          <h1 className="text-5xl text-center leading-snug">
            See everyday moments from
            <br />
            your{" "}
            <span className="bg-linear-to-r from-[#f09433] via-[#dc2743] to-[#bc1888] bg-clip-text text-transparent">
              close friends.
            </span>
          </h1>

          <img
            src="/login-hero.webp"
            alt=""
            width="760"
            height="642"
            decoding="async"
            className="w-full max-w-140 h-auto"
          />
        </div>

      </div>

      {/* RIGHT SIDE: Login form */}
      <div className="w-full lg:w-[38%] bg-[#1f1f21] flex items-center justify-center p-8">

        <form
          onSubmit={handleSubmit}
          className="w-full max-w-md flex flex-col gap-2.5"
        >

          <h2 className="text-base font-medium mb-3">
            Log in to Instagram
          </h2>

          <input
            type="text"
            name="username"
            aria-label="Mobile number, username or email address"
            autoComplete="username"
            placeholder="Mobile number, username or email address"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full px-4 py-3.5 bg-[#222224] border border-[#545456] rounded-2xl placeholder:text-text-secondary focus:outline-none focus:border-text-secondary"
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
              className="w-full px-4 py-3.5 pr-12 bg-[#222224] border border-[#545456] rounded-2xl placeholder:text-text-secondary focus:outline-none focus:border-text-secondary"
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
            className="w-full mt-2 py-2.5 bg-button-primary hover:bg-button-hover rounded-full font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Logging in..." : "Log in"}
          </button>

          <Link
            to="/register"
            className="w-full py-2.5 border border-[#68aaf7] text-[#68aaf7] hover:bg-[#68aaf7]/10 rounded-full font-medium text-center"
          >
            Create new account
          </Link>

        </form>

      </div>

    </div>
  );
};

export default Login;