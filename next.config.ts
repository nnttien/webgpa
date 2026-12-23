import type { NextConfig } from "next";

// Bản Android cần file tĩnh (thư mục out) để đóng gói vào APK; bản Vercel giữ mặc định.
const config: NextConfig = process.env.BUILD_APK ? { output: "export" } : {};
export default config;
