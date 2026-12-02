import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { IoLogoInstagram, IoMdHome } from "react-icons/io";
import { BiSolidVideos } from "react-icons/bi";
import { FaSearch, FaUserPlus } from "react-icons/fa";
import { PiGearSixLight } from "react-icons/pi";
import { CiSquarePlus } from "react-icons/ci";
import { BACKEND_URL } from "../constants/constants";
import { decodeToken, getToken } from "../utils/tokenOp";

const navItems = [
  { label: "Home", to: "/", icon: IoMdHome },
  { label: "Search", to: "/search", icon: FaSearch },
  { label: "Discover", to: "/discover", icon: FaUserPlus },
  { label: "Reels", to: "/reels", icon: BiSolidVideos },
  { label: "Settings", to: "/settings", icon: PiGearSixLight },
];

function resolveAvatarUrl(url) {
  if (!url) return "";
  if (url.startsWith("http") || url.startsWith("blob:")) return url;
  return `${BACKEND_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

const NavBar = ({ onOpenCreate, profile_url, profileUrl, collapsed }) => {
  const navigate = useNavigate();
  const token = getToken();
  const currentUserId = decodeToken()?.id;
  const profilePath = currentUserId ? `/profile/${currentUserId}` : "/login";

  const [hovered, setHovered] = useState(false);

  // Shrunk by default (w-20), expands when hovered (or if collapsed={false} is forced)
  const isExpanded = typeof collapsed === "boolean" ? !collapsed || hovered : hovered;

  const providedUrl = resolveAvatarUrl(profile_url ?? profileUrl ?? "");
  const [fetchedAvatarUrl, setFetchedAvatarUrl] = useState("");
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [providedUrl, fetchedAvatarUrl]);

  useEffect(() => {
    if (providedUrl || !currentUserId || !token) return;

    let isMounted = true;

    const loadAvatar = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/users/${currentUserId}`, {
          headers: {
            Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}`,
          },
        });
        if (!res.ok) return;

        const payload = await res.json();
        if (!isMounted) return;

        const outer = payload.user || {};
        const identity = outer.user || outer;
        const avatar = identity.profile_picture_url || identity.profile_url || "";
        if (avatar) {
          setFetchedAvatarUrl(resolveAvatarUrl(avatar));
        }
      } catch {
        // Keep fallback badge on network error
      }
    };

    loadAvatar();

    return () => {
      isMounted = false;
    };
  }, [providedUrl, currentUserId, token]);

  const activeAvatarUrl = providedUrl || fetchedAvatarUrl;

  const handleCreateClick = () => {
    if (typeof onOpenCreate === "function") {
      onOpenCreate();
      return;
    }
    navigate("/post");
  };

  const linkClass = ({ isActive }) =>
    `flex items-center ${
      isExpanded ? "gap-4 px-3" : "justify-center px-2"
    } py-3 rounded-xl transition-all duration-200 ${
      isActive
        ? "font-bold text-text-primary bg-white/10"
        : "font-normal text-text-secondary hover:text-text-primary hover:bg-white/5"
    }`;

  const renderProfileAvatar = (sizeClass = "w-6 h-6") => {
    if (activeAvatarUrl && !imgError) {
      return (
        <img
          src={activeAvatarUrl}
          alt="Profile"
          onError={() => setImgError(true)}
          className={`${sizeClass} rounded-full object-cover border border-white/25 shrink-0`}
        />
      );
    }

    return (
      <span
        className={`${sizeClass} rounded-full bg-white/15 border border-white/25 flex items-center justify-center text-xs font-semibold uppercase shrink-0`}
      >
        {currentUserId ? String(currentUserId).slice(-1) : "P"}
      </span>
    );
  };

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={`hidden md:flex fixed top-0 left-0 h-screen ${
          isExpanded ? "w-60 px-4" : "w-20 px-2.5"
        } flex-col justify-between py-6 bg-bg-primary border-r border-border text-text-primary z-40 transition-all duration-200`}
      >
        <div className="flex flex-col gap-6">
          <NavLink
            to="/"
            aria-label="Home"
            title="Instagram"
            className={`flex items-center ${
              isExpanded ? "gap-3 px-3" : "justify-center px-2"
            } py-2 text-text-primary hover:opacity-85 transition-opacity`}
          >
            <IoLogoInstagram size={28} className="shrink-0" />
            {isExpanded && (
              <span className="text-xl font-semibold tracking-tight whitespace-nowrap">
                Instagram
              </span>
            )}
          </NavLink>

          <nav aria-label="Primary navigation" className="flex flex-col gap-1.5">
            {navItems.map(({ label, to, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                title={!isExpanded ? label : undefined}
                className={linkClass}
              >
                <Icon size={24} className="shrink-0" />
                {isExpanded && (
                  <span className="text-base whitespace-nowrap">{label}</span>
                )}
              </NavLink>
            ))}

            <button
              type="button"
              onClick={handleCreateClick}
              title={!isExpanded ? "Create" : undefined}
              className={`flex items-center ${
                isExpanded ? "gap-4 px-3 text-left" : "justify-center px-2"
              } py-3 rounded-xl text-text-secondary hover:text-text-primary hover:bg-white/5 transition-all duration-200 cursor-pointer`}
            >
              <CiSquarePlus size={26} className="shrink-0" />
              {isExpanded && (
                <span className="text-base whitespace-nowrap">Create</span>
              )}
            </button>
          </nav>
        </div>

        <NavLink
          to={profilePath}
          title={!isExpanded ? "Profile" : undefined}
          className={linkClass}
        >
          {renderProfileAvatar("w-6 h-6")}
          {isExpanded && (
            <span className="text-base whitespace-nowrap">Profile</span>
          )}
        </NavLink>
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 h-14 bg-bg-primary border-t border-border text-text-primary flex items-center justify-around px-2 z-40"
      >
        <NavLink
          to="/"
          end
          aria-label="Home"
          className={({ isActive }) =>
            `p-2 rounded-lg transition-transform ${
              isActive
                ? "text-text-primary scale-105"
                : "text-text-secondary scale-95 opacity-80"
            }`
          }
        >
          <IoMdHome size={24} />
        </NavLink>

        <NavLink
          to="/search"
          aria-label="Search"
          className={({ isActive }) =>
            `p-2 rounded-lg transition-transform ${
              isActive
                ? "text-text-primary scale-105"
                : "text-text-secondary scale-95 opacity-80"
            }`
          }
        >
          <FaSearch size={20} />
        </NavLink>

        <button
          type="button"
          onClick={handleCreateClick}
          aria-label="Create"
          className="p-2 rounded-lg text-text-secondary hover:text-text-primary cursor-pointer"
        >
          <CiSquarePlus size={26} />
        </button>

        <NavLink
          to="/reels"
          aria-label="Reels"
          className={({ isActive }) =>
            `p-2 rounded-lg transition-transform ${
              isActive
                ? "text-text-primary scale-105"
                : "text-text-secondary scale-95 opacity-80"
            }`
          }
        >
          <BiSolidVideos size={24} />
        </NavLink>

        <NavLink
          to={profilePath}
          aria-label="Profile"
          className={({ isActive }) =>
            `p-2 rounded-lg transition-transform ${
              isActive
                ? "text-text-primary font-semibold scale-105"
                : "text-text-secondary scale-95 opacity-80"
            }`
          }
        >
          {renderProfileAvatar("w-6 h-6")}
        </NavLink>
      </nav>
    </>
  );
};

export default NavBar;