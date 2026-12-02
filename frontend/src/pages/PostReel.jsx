import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BACKEND_URL } from "../constants/constants";
import { decodeToken, getToken } from "../utils/tokenOp";

function resolveUrl(url) {
  if (!url) return "";
  if (url.startsWith("http") || url.startsWith("blob:")) return url;
  return `${BACKEND_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

export default function PostReel({ apiBase = `${BACKEND_URL}/reels`, onPublished }) {
  const navigate = useNavigate();
  const token = getToken();
  const decoded = decodeToken();
  const currentUserId = decoded?.id ?? decoded?._id ?? "";

  const [mediaMode, setMediaMode] = useState("none");
  const [videoFile, setVideoFile] = useState(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState("");

  const [imageFiles, setImageFiles] = useState([]);
  const [imagePreviews, setImagePreviews] = useState([]);
  const [activeSlide, setActiveSlide] = useState(0);

  const [caption, setCaption] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!videoFile) {
      setVideoPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(videoFile);
    setVideoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  useEffect(() => {
    if (imageFiles.length === 0) {
      setImagePreviews([]);
      setActiveSlide(0);
      return;
    }
    const urls = imageFiles.map((file) => URL.createObjectURL(file));
    setImagePreviews(urls);
    setActiveSlide((prev) => Math.min(prev, urls.length - 1));
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [imageFiles]);

  const authHeaders = token
    ? { Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}` }
    : {};

  const handleVideoSelect = (e) => {
    const file = e.target.files?.[0];
    setError("");
    setStatusText("");
    if (!file) return;

    if (!file.type.startsWith("video/")) {
      setError("Select a valid video file.");
      return;
    }

    setImageFiles([]);
    setVideoFile(file);
    setMediaMode("video");
  };

  const handleImagesSelect = (e) => {
    const files = Array.from(e.target.files || []);
    setError("");
    setStatusText("");
    if (files.length === 0) return;

    const invalid = files.find((f) => !f.type.startsWith("image/"));
    if (invalid) {
      setError("All carousel items must be image files.");
      return;
    }

    setVideoFile(null);
    setImageFiles((prev) => [...prev, ...files]);
    setMediaMode("carousel");
  };

  const removeCarouselImage = (indexToRemove) => {
    setImageFiles((prev) => {
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      if (next.length === 0) {
        setMediaMode("none");
      }
      return next;
    });
  };

  const clearMedia = () => {
    setVideoFile(null);
    setImageFiles([]);
    setActiveSlide(0);
    setMediaMode("none");
    setError("");
    setStatusText("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setStatusText("");

    if (!currentUserId) {
      setError("Missing authenticated user ID.");
      return;
    }

    if (mediaMode === "none") {
      setError("Upload a video or select images for a carousel.");
      return;
    }

    setSubmitting(true);

    try {
      let mediaUrls = [];
      let postType = "reel";

      if (mediaMode === "video" && videoFile) {
        setStatusText("Uploading video and stripping metadata...");
        const formData = new FormData();
        formData.append("video", videoFile);

        const uploadRes = await fetch(`${apiBase}/video`, {
          method: "POST",
          headers: authHeaders,
          body: formData,
        });

        const uploadData = await uploadRes.json().catch(() => ({}));
        if (!uploadRes.ok) {
          throw new Error(uploadData.error || `Video upload failed (${uploadRes.status})`);
        }

        const cleanUrl = resolveUrl(uploadData.url);
        mediaUrls = cleanUrl ? [cleanUrl] : [];
        postType = "reel";
      }

      if (mediaMode === "carousel" && imageFiles.length > 0) {
        setStatusText("Uploading carousel images and stripping metadata...");
        const formData = new FormData();
        imageFiles.forEach((file) => {
          formData.append("images", file);
        });

        const uploadRes = await fetch(`${apiBase}/images`, {
          method: "POST",
          headers: authHeaders,
          body: formData,
        });

        const uploadData = await uploadRes.json().catch(() => ({}));
        if (!uploadRes.ok) {
          throw new Error(uploadData.error || `Image upload failed (${uploadRes.status})`);
        }

        const uploadedItems = Array.isArray(uploadData.media) ? uploadData.media : [];
        mediaUrls = uploadedItems
          .map((item) => resolveUrl(typeof item === "string" ? item : item?.url))
          .filter(Boolean);
        postType = "carousel";
      }

      if (mediaUrls.length === 0) {
        throw new Error("No valid media URLs were returned from upload.");
      }

      setStatusText("Publishing...");
      const publishRes = await fetch(`${apiBase}/publish`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          type: postType,
          caption: caption.trim(),
          media: mediaUrls,
        }),
      });

      const publishedData = await publishRes.json().catch(() => ({}));
      if (!publishRes.ok) {
        throw new Error(publishedData.error || `Publish failed (${publishRes.status})`);
      }

      if (typeof onPublished === "function") {
        onPublished(publishedData);
      } else {
        navigate("/");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
      setStatusText("");
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto px-4 py-8 text-text-primary">
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 sm:p-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-xl font-semibold tracking-tight">Create Reel or Carousel</h1>
          {mediaMode !== "none" && (
            <button
              type="button"
              onClick={clearMedia}
              className="text-xs text-text-secondary hover:text-text-primary transition cursor-pointer"
            >
              Reset Media
            </button>
          )}
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {statusText && (
          <div className="mb-5 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm text-text-secondary">
            {statusText}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 bg-white/[0.02] hover:bg-white/[0.05] p-5 cursor-pointer transition">
              <span className="text-sm font-medium">Upload Single Video</span>
              <span className="text-xs opacity-60">MP4, MOV, WebM (metadata stripped)</span>
              <input
                type="file"
                accept="video/*"
                onChange={handleVideoSelect}
                className="hidden"
              />
            </label>

            <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 bg-white/[0.02] hover:bg-white/[0.05] p-5 cursor-pointer transition">
              <span className="text-sm font-medium">Select Image Carousel</span>
              <span className="text-xs opacity-60">Pick one or more images</span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleImagesSelect}
                className="hidden"
              />
            </label>
          </div>

          {mediaMode === "video" && videoPreviewUrl && (
            <div className="rounded-xl overflow-hidden border border-white/10 bg-black">
              <video
                src={videoPreviewUrl}
                controls
                className="w-full max-h-[420px] object-contain mx-auto"
              />
            </div>
          )}

          {mediaMode === "carousel" && imagePreviews.length > 0 && (
            <div className="space-y-3">
              <div className="relative rounded-xl overflow-hidden border border-white/10 bg-black aspect-square max-h-[420px] mx-auto w-full flex items-center justify-center">
                <img
                  src={imagePreviews[activeSlide]}
                  alt={`Slide ${activeSlide + 1}`}
                  className="w-full h-full object-contain"
                />

                <span className="absolute top-3 right-3 rounded-full bg-black/70 px-3 py-1 text-xs">
                  {activeSlide + 1} / {imagePreviews.length}
                </span>

                {imagePreviews.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveSlide((prev) =>
                          prev === 0 ? imagePreviews.length - 1 : prev - 1
                        )
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/70 px-3 py-1.5 text-sm hover:bg-black cursor-pointer"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveSlide((prev) =>
                          prev === imagePreviews.length - 1 ? 0 : prev + 1
                        )
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/70 px-3 py-1.5 text-sm hover:bg-black cursor-pointer"
                    >
                      Next
                    </button>
                  </>
                )}
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                {imagePreviews.map((src, idx) => (
                  <div
                    key={src}
                    className={`relative w-16 h-16 rounded-lg overflow-hidden border shrink-0 ${
                      idx === activeSlide ? "border-white" : "border-white/15 opacity-60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveSlide(idx)}
                      className="w-full h-full cursor-pointer"
                    >
                      <img src={src} alt={`Thumb ${idx + 1}`} className="w-full h-full object-cover" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCarouselImage(idx)}
                      aria-label={`Remove image ${idx + 1}`}
                      className="absolute top-0.5 right-0.5 rounded bg-black/80 px-1 text-[10px] leading-tight cursor-pointer"
                    >
                      x
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="reel-caption" className="block text-sm font-medium mb-2">
              Caption
            </label>
            <textarea
              id="reel-caption"
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a caption..."
              className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-text-primary focus:outline-none focus:border-white/40 resize-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || mediaMode === "none"}
              className="rounded-xl bg-white px-6 py-2.5 text-sm font-medium text-black hover:bg-white/90 disabled:opacity-50 transition cursor-pointer"
            >
              {submitting ? "Publishing..." : "Publish"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}