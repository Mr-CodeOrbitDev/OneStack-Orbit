import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OneStack Orbit",
    short_name: "OneStack",
    description: "Import a repo, wire up its backend services and secrets, and go live.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#09090b",
    theme_color: "#09090b",
    icons: [
      { src: "/png/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/png/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/png/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
