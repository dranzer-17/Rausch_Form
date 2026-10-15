/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  agentRules: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "rauschpt.net",
        pathname: "/wp-content/**",
      },
    ],
  },
};

export default nextConfig;
