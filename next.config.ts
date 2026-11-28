import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["pg", "exceljs", "bullmq"],
};

export default nextConfig;
