import type { MetadataRoute } from "next";
import { tour } from "@/lib/tour";
import { site } from "@/site.config";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    { url: `${site.url}/`, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${site.url}/compare`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    {
      url: `${site.url}${tour.path}`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.8,
      videos: [
        {
          title: tour.title,
          description: tour.description,
          thumbnail_loc: `${site.url}${tour.thumbnail}`,
          content_loc: `${site.url}${tour.file}`,
          duration: tour.seconds,
          publication_date: tour.published,
          family_friendly: "yes",
        },
      ],
    },
  ];
}
