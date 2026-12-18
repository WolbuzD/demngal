import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ɗemngal Pular",
    short_name: "Ɗemngal",
    description: "Record your voice in Pular and help build AI for Guinean Pular.",
    start_url: "/chats",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FFF8E6",
    theme_color: "#0E5A3A",
    lang: "fr",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
