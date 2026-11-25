import { useState } from "react";
import { Link, Outlet } from "react-router-dom";
import {
  FiHome,
  FiSearch,
  FiCompass,
  FiFilm,
  FiMessageCircle,
  FiHeart,
  FiPlusSquare,
  FiUser,
  FiMenu,
} from "react-icons/fi";
import { useAuth } from "../auth/AuthContext";

const pending = [
  [FiHome, "Home feed"],
  [FiSearch, "Search"],
  [FiCompass, "Explore"],
  [FiFilm, "Reels"],
  [FiMessageCircle, "Messages"],
  [FiHeart, "Notifications"],
  [FiPlusSquare, "Create"],
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const [notice, setNotice] = useState("");
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-20 flex-col border-r border-border bg-bg-primary px-3 py-8 md:flex xl:w-60 xl:px-6">
        <Link
          to="/profile"
          aria-label="Instagram profile"
          className="mb-10 flex h-9 items-center justify-center xl:justify-start"
        >
          <img
            src="/instagram-glyph-white.svg"
            alt=""
            width="28"
            height="28"
            className="h-7 w-7 xl:hidden"
          />
          <img
            src="/instagram-wordmark-2026.svg"
            alt=""
            width="120"
            height="27"
            className="hidden h-auto w-[120px] invert xl:block"
          />
        </Link>
        <nav
          aria-label="Main navigation"
          className="flex flex-1 flex-col gap-2"
        >
          {pending.map(([Icon, label]) => (
            <button
              key={label}
              type="button"
              title={`${label} — coming soon`}
              onClick={() => setNotice(`${label} is coming soon.`)}
              className="flex items-center gap-4 rounded-lg p-3 text-left hover:bg-bg-tertiary"
            >
              <Icon size={25} aria-hidden="true" />
              <span className="hidden xl:inline">{label}</span>
              <span className="sr-only xl:hidden">{label}</span>
            </button>
          ))}
          <Link
            to="/profile"
            className="flex items-center gap-4 rounded-lg p-3 font-semibold hover:bg-bg-tertiary"
          >
            <FiUser size={25} />
            <span className="hidden xl:inline">Profile</span>
            <span className="sr-only xl:hidden">Profile</span>
          </Link>
          <div className="mt-auto">
            <Link
              to={user ? "/settings" : "/login"}
              className="flex items-center gap-4 p-3"
            >
              <FiMenu size={25} />
              <span className="hidden xl:inline">
                {user ? "Settings" : "Log in"}
              </span>
              <span className="sr-only xl:hidden">
                {user ? "Settings" : "Log in"}
              </span>
            </Link>
            {user && (
              <button
                onClick={logout}
                className="p-3 text-sm text-text-secondary"
              >
                Log out
              </button>
            )}
          </div>
        </nav>
      </aside>
      <header className="flex items-center justify-between border-b border-border px-4 py-4 md:hidden">
        <Link to="/profile" aria-label="Instagram profile">
          <img
            src="/instagram-wordmark-2026.svg"
            alt=""
            width="112"
            height="25"
            className="h-auto w-28 invert"
          />
        </Link>
        <div className="flex gap-4">
          <Link to={user ? "/settings" : "/login"}>
            {user ? "Settings" : "Log in"}
          </Link>
          {user && <button onClick={logout}>Log out</button>}
        </div>
      </header>
      <div className="pb-20 md:ml-20 md:pb-0 xl:ml-60">
        <Outlet />
      </div>
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-border bg-bg-primary p-4 md:hidden"
      >
        <button
          aria-label="Home feed — coming soon"
          onClick={() => setNotice("Home feed is coming soon.")}
        >
          <FiHome size={25} />
        </button>
        <button
          aria-label="Search — coming soon"
          onClick={() => setNotice("Search is coming soon.")}
        >
          <FiSearch size={25} />
        </button>
        <button
          aria-label="Create — coming soon"
          onClick={() => setNotice("Create is coming soon.")}
        >
          <FiPlusSquare size={25} />
        </button>
        <Link to="/profile" aria-label="My profile">
          <FiUser size={25} />
        </Link>
      </nav>
      {notice && (
        <div
          role="status"
          className="fixed bottom-24 left-4 right-4 z-30 mx-auto flex max-w-md items-center justify-between gap-4 rounded-xl border border-border bg-bg-tertiary p-4 shadow-lg md:bottom-6"
        >
          <span>{notice}</span>
          <button aria-label="Dismiss notice" onClick={() => setNotice("")}>
            ✕
          </button>
        </div>
      )}
    </>
  );
}
