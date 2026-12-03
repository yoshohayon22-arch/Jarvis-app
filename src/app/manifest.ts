import type { MetadataRoute } from "next";

/** Manifeste PWA : rend Friyday installable sur l'écran d'accueil de l'iPad / du téléphone. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Friyday",
    short_name: "Friyday",
    description: "Mon assistant perso : agenda, mails, trajets TPG, écoles.",
    lang: "fr-CH",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#EDEBE6",
    theme_color: "#EDEBE6",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
