import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BACKEND_URL } from "../constants/constants";
import { FiCheckCircle, FiChevronLeft, FiEye, FiEyeOff } from "react-icons/fi";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9._]{3,30}$/;
const PHONE_REGEX = /^\+?[0-9\s-]{7,15}$/;

// colors like #1f1f21, #222224, #545456) were added to match instagram's theme, but aren't in ours
const inputClass =
  "w-full h-[59px] px-5 bg-[#222224] border border-[#545456] rounded-[20px] text-[17px] placeholder:text-text-secondary focus:outline-none focus:border-text-secondary";
const labelClass = "block mb-2 text-[17px] font-semibold";

const Register = () => {
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [success, setSuccess] = useState(false);
  const [visible, setVisible] = useState(false);
  const timers = useRef([]);

  // clear the pending timers if the user leaves the page during the animation (there is a success animation, 1 second counter)
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  //Return an error message if the input is invalid, otherwise return an empty string.
  const validate = () => {
    if (!username.trim() || !email.trim() || !password) {
      return "Please fill in the username, email and password fields.";
    }
    if (!USERNAME_REGEX.test(username.trim())) {
      return "Username must be 3-30 characters long and must contain only letters, numbers, underscores, or periods.";
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      return "Please enter a valid email address.";
    }
    if (phoneNumber.trim() && !PHONE_REGEX.test(phoneNumber.trim())) {
      return "Please enter a valid phone number.";
    }
    if (password.length < 8) {
      return "Password must be at least 8 characters long.";
    }
    if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      return "Password must contain at least one letter and one number.";
    }
    return "";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setError("");
    setLoading(true);

    try {
      const body = {
        username: username.trim(),
        email: email.trim(),
        password,
      };
      // phone_number is optional
      if (phoneNumber.trim()) body.phone_number = phoneNumber.trim();

      const response = await fetch(`${BACKEND_URL}/users`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const contentType = response.headers.get("content-type");

      const data = contentType?.includes("application/json")
        ? await response.json()
        : null;

      if (!response.ok) {
        //backend returns { error } on failure, { message } elsewhere
        const message = data?.error || data?.message || "Unknown error";

        // bbackend sends no status code for duplicates (503), so we match prisma's error text, if they change that message this stops working
        if (response.status === 404) {
          setError("Registration service is not available yet.");
        } else if (/unique constraint/i.test(message)) {
          setError("Username or email already exists.");
        } else {
          setError("Registration failed. Please try again.");
        }
        return;
      }

      // show the success screen for 1 second, then go to the login page
      setSuccess(true);
      timers.current.push(
        setTimeout(() => setVisible(true), 50),
        setTimeout(() => navigate("/login"), 1000),
      );
    } catch (error) {
      setError("Unable to connect to the registration service.");
      console.error("Registration request failed:", error);
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div
        role="status"
        className={`min-h-screen flex flex-col items-center justify-center gap-4 transition-all duration-500 ease-out ${
          visible ? "opacity-100 scale-100" : "opacity-0 scale-90"
        }`}
      >
        <img
          src="/login-logo.webp"
          alt="Instagram"
          width="80"
          height="80"
          className="w-20 h-20"
        />
        <FiCheckCircle size={48} className="text-close-friends" />
        <h1 className="text-2xl font-bold">Account created!</h1>
        <p className="text-text-secondary">Taking you to the login page...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex justify-center bg-[#1f1f21]">
      <div className="w-full max-w-140 px-4 py-12 flex flex-col gap-5">
        {/* Back arrow */}
        <Link
          to="/login"
          aria-label="Back to login"
          className="w-fit text-text-secondary hover:text-text-primary"
        >
          <FiChevronLeft size={28} />
        </Link>

        {/* Logo and heading */}
        <div className="flex flex-col gap-3">
          <img
            src="/login-logo.webp"
            alt="Instagram"
            width="36"
            height="36"
            className="w-9 h-9"
          />
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-bold">Get started on Instagram</h1>
            <p className="text-text-secondary">
              Create an account to share photos and videos with the people you
              care about.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-5"
        >
          <div>
            <label htmlFor="email" className={labelClass}>
              Email address
            </label>
            <input
              id="email"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="phone_number" className={labelClass}>
              Mobile number (optional)
            </label>
            <input
              id="phone_number"
              type="tel"
              name="phone_number"
              autoComplete="tel"
              placeholder="Mobile number"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="password" className={labelClass}>
              Password
            </label>
            <div className="relative w-full">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete="new-password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${inputClass} pr-12`}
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
          </div>

          <div>
            <label htmlFor="username" className={labelClass}>
              Username
            </label>
            <input
              id="username"
              type="text"
              name="username"
              autoComplete="username"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={inputClass}
            />
          </div>

          {error && (
            <p className="text-red-500 text-sm text-center" role="alert">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-3">
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 bg-button-primary hover:bg-button-hover rounded-full font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Creating account..." : "Submit"}
            </button>

            <Link
              to="/login"
              className="w-full h-11 flex items-center justify-center bg-bg-tertiary hover:bg-border rounded-full font-medium"
            >
              I already have an account
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Register;
