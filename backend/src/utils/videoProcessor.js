// src/utils/videoProcessor.js
import multer from "multer";
import path from "path";
import fs from "fs";
import ffmpeg from "fluent-ffmpeg";
import ffmpegInstaller from "ffmpeg-static";

ffmpeg.setFfmpegPath(ffmpegInstaller);

// Ensure upload directory exists
const uploadDir = "uploads/videos";
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure Multer storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

// File filter checking both mimetype and extension
const fileFilter = (req, file, cb) => {
  const allowedExtensions = /mp4|mov|avi|mkv|webm/;
  const extname = allowedExtensions.test(path.extname(file.originalname).toLowerCase());
  const mimetype = file.mimetype.startsWith("video/");

  if (mimetype || extname) {
    return cb(null, true);
  } else {
    cb(new Error("Only video files are allowed!"), false);
  }
};

export const uploadVideoMiddleware = multer({ 
  storage, 
  fileFilter,
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
}).single("video"); // Expects form-data field name "video"

/**
 * Strips metadata from the uploaded video file using FFmpeg
 */
export const stripVideoMetadata = (inputPath) => {
  return new Promise((resolve, reject) => {
    const ext = path.extname(inputPath);
    const outputPath = path.join(path.dirname(inputPath), `clean-${Date.now()}${ext}`);

    ffmpeg(inputPath)
      .outputOptions([
        "-map_metadata -1", // Strip all global metadata
        "-c:v copy",        // Copy video stream without re-encoding (fast)
        "-c:a copy"         // Copy audio stream without re-encoding
      ])
      .save(outputPath)
      .on("end", () => {
        // Delete the original file containing metadata
        fs.unlinkSync(inputPath);
        // Return just the filename asset string
        resolve(path.basename(outputPath));
      })
      .on("error", (err) => {
        // Clean up input on failure
        if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
        reject(err);
      });
  });
};