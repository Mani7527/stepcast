import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "StepCast",
    short_name: "StepCast",
    start_url: "/studio",
    display: "standalone",
    background_color: "#f2f6f4",
    theme_color: "#0b5b50",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
