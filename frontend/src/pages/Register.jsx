import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BACKEND_URL } from "../constants/constants";
import { FiCheckCircle, FiChevronLeft, FiEye, FiEyeOff } from "react-icons/fi";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9._]{3,30}$/;
const PHONE_REGEX = /^\+?[0-9\s-]{7,15}$/;

// colors like #1f1f21, #222224, #545456 were added to match instagram's theme, but aren't in ours
const inputClass =
  "w-full h-[59px] px-5 bg-[#222224] border border-[#545456] rounded-[20px] text-[17px] placeholder:text-text-secondary focus:outline-none focus:border-text-secondary";
const labelClass = "block mb-2 text-[17px] font-semibold";

function getLockSessionId() {
  const key = "register_username_lock_session";
  let id = sessionStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(key, id);
  }
  return id;
}

const Register = () => {
  const navigate = useNavigate();

  // Step 1: Username + 2-minute lock | Step 2: Email, phone, password & submit
  const [step, setStep] = useState(1);

  const [username, setUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState("idle"); // idle | checking | available | taken | locked
  const [lockExpiresAt, setLockExpiresAt] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [locking, setLocking] = useState(false);

  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [success, setSuccess] = useState(false);
  const [visible, setVisible] = useState(false);

  const timers = useRef([]);
  const lockedNameRef = useRef(null);

  // clear the pending timers if the user leaves the page during the animation (there is a success animation, 1 second counter)
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  // Debounced availability check against /usernames/check-username/:username
  useEffect(() => {
    const trimmed = username.trim();

    if (!trimmed) {
      setUsernameStatus("idle");
      return;
    }

    if (!USERNAME_REGEX.test(trimmed)) {
      setUsernameStatus("idle");
      return;
    }

    // Release any previous 2-minute lock if the user types a different username
    if (lockedNameRef.current && lockedNameRef.current !== trimmed.toLowerCase()) {
      const prev = lockedNameRef.current;
      lockedNameRef.current = null;
      setLockExpiresAt(null);
      fetch(`${BACKEND_URL}/usernames/release-username`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-lock-session": getLockSessionId(),
        },
        body: JSON.stringify({ username: prev }),
      }).catch(() => {});
    }

    setUsernameStatus("checking");
    const controller = new AbortController();

    const debounceId = setTimeout(async () => {
      try {
        const res = await fetch(
          `${BACKEND_URL}/usernames/check-username/${encodeURIComponent(trimmed)}`,
          {
            headers: { "x-lock-session": getLockSessionId() },
            signal: controller.signal,
          }
        );
        const data = await res.json();

        if (!res.ok) {
          setUsernameStatus("idle");
          return;
        }

        if (data.isAvailable) {
          setUsernameStatus("available");
        } else if (data.reason === "locked") {
          setUsernameStatus("locked");
          if (data.expiresAt) setLockExpiresAt(data.expiresAt);
        } else {
          setUsernameStatus("taken");
        }
      } catch (err) {
        if (err.name !== "AbortError") {
          setUsernameStatus("idle");
        }
      }
    }, 350);

    return () => {
      clearTimeout(debounceId);
      controller.abort();
    };
  }, [username]);

  // 2-minute countdown timer
  useEffect(() => {
    if (!lockExpiresAt) {
      setSecondsLeft(0);
      return;
    }

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((lockExpiresAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0) {
        setLockExpiresAt(null);
        lockedNameRef.current = null;
      }
    };

    tick();
    const intervalId = setInterval(tick, 1000);
    return () => clearInterval(intervalId);
  }, [lockExpiresAt]);

  const handleLockUsername = async () => {
    const trimmed = username.trim();
    if (!USERNAME_REGEX.test(trimmed) || usernameStatus !== "available") return;

    setError("");
    setLocking(true);
    try {
      const res = await fetch(`${BACKEND_URL}/usernames/lock-username`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-lock-session": getLockSessionId(),
        },
        body: JSON.stringify({ username: trimmed }),
      });
      const data = await res.json();

      if (res.ok && data.locked) {
        lockedNameRef.current = trimmed.toLowerCase();
        setLockExpiresAt(data.expiresAt);
      } else {
        setUsernameStatus(data.reason === "locked_by_other" ? "locked" : "taken");
        setError(data.message || "Could not lock this username.");
      }
    } catch {
      setError("Unable to lock username right now.");
    } finally {
      setLocking(false);
    }
  };

  const handleContinueToStep2 = () => {
    const trimmed = username.trim();
    if (!trimmed) {
      setError("Please enter a username.");
      return;
    }
    if (!USERNAME_REGEX.test(trimmed)) {
      setError(
        "Username must be 3-30 characters long and must contain only letters, numbers, underscores, or periods."
      );
      return;
    }
    if (usernameStatus === "checking") {
      setError("Still checking username availability...");
      return;
    }
    if (usernameStatus === "taken" || usernameStatus === "locked") {
      setError("That username is not available right now.");
      return;
    }

    setError("");
    setStep(2);
  };

  // Return an error message if the input is invalid, otherwise return an empty string.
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
          "x-lock-session": getLockSessionId(),
        },
        body: JSON.stringify(body),
      });

      const contentType = response.headers.get("content-type");

      const data = contentType?.includes("application/json")
        ? await response.json()
        : null;

      if (!response.ok) {
        // backend returns { error } on failure, { message } elsewhere
        const message = data?.error || data?.message || "Unknown error";

        // backend sends no status code for duplicates (503), so we match prisma's error text, if they change that message this stops working
        if (response.status === 404) {
          setError("Registration service is not available yet.");
        } else if (response.status === 409) {
          setError(data?.message || "Username is currently locked by another user.");
        } else if (/unique constraint/i.test(message)) {
          setError("Email already exists.");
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

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const isLockedByMe =
    secondsLeft > 0 && lockedNameRef.current === username.trim().toLowerCase();

  return (
    <div className="min-h-screen flex justify-center bg-[#1f1f21]">
      <div className="w-full max-w-140 px-4 py-12 flex flex-col gap-5">
        {/* Back arrow */}
        {step === 1 ? (
          <Link
            to="/login"
            aria-label="Back to login"
            className="w-fit text-text-secondary hover:text-text-primary"
          >
            <FiChevronLeft size={28} />
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              setError("");
              setStep(1);
            }}
            aria-label="Back to username step"
            className="w-fit text-text-secondary hover:text-text-primary cursor-pointer"
          >
            <FiChevronLeft size={28} />
          </button>
        )}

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
            <div className="text-xs font-mono text-text-secondary">
              Step {step} of 2
            </div>
            <h1 className="text-2xl font-bold">Get started on Instagram</h1>
            <p className="text-text-secondary">
              {step === 1
                ? "Pick a username and optionally lock it for 2 minutes while you finish."
                : `Creating @${username.trim()} — add your contact info and password.`}
            </p>
          </div>
        </div>

        {step === 1 ? (
          <div className="flex flex-col gap-5">
            <div>
              <label htmlFor="username" className={labelClass}>
                Username
              </label>
              <div className="flex gap-2.5">
                <input
                  id="username"
                  type="text"
                  name="username"
                  autoComplete="username"
                  placeholder="Username"
                  value={username}
                  onChange={(e) => {
                    setError("");
                    setUsername(e.target.value);
                  }}
                  className={`${inputClass} flex-1`}
                />
                <button
                  type="button"
                  disabled={usernameStatus !== "available" || locking}
                  onClick={handleLockUsername}
                  className="h-[59px] px-4 rounded-[20px] bg-[#222224] border border-[#545456] hover:border-text-secondary text-sm font-semibold whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isLockedByMe
                    ? `Locked ${mins}:${secs}`
                    : locking
                    ? "Locking..."
                    : "Lock 2m"}
                </button>
              </div>

              <div className="mt-2 text-sm min-h-5">
                {usernameStatus === "checking" && (
                  <span className="text-text-secondary">Checking availability...</span>
                )}
                {usernameStatus === "available" && !isLockedByMe && (
                  <span className="text-emerald-400">
                    Username is available. Lock it for 2 minutes or continue.
                  </span>
                )}
                {isLockedByMe && (
                  <span className="text-emerald-400">
                    Locked for you for {mins}:{secs}.
                  </span>
                )}
                {usernameStatus === "taken" && (
                  <span className="text-red-400">Username is already taken.</span>
                )}
                {usernameStatus === "locked" && !isLockedByMe && (
                  <span className="text-amber-400">
                    Temporarily locked by another user (2-min hold).
                  </span>
                )}
              </div>
            </div>

            {error && (
              <p className="text-red-500 text-sm text-center" role="alert">
                {error}
              </p>
            )}

            <div className="flex flex-col gap-3">
              <button
                type="button"
                disabled={usernameStatus === "checking"}
                onClick={handleContinueToStep2}
                className="w-full h-11 bg-button-primary hover:bg-button-hover rounded-full font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Continue
              </button>

              <Link
                to="/login"
                className="w-full h-11 flex items-center justify-center bg-bg-tertiary hover:bg-border rounded-full font-medium"
              >
                I already have an account
              </Link>
            </div>
          </div>
        ) : (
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

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setError("");
                  setStep(1);
                }}
                className="w-full h-11 flex items-center justify-center bg-bg-tertiary hover:bg-border rounded-full font-medium cursor-pointer"
              >
                Change username (@{username.trim()})
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default Register;