// OpenShelf — configuration
// Weather, sab kuch environment variables se override ho sakta hai.

const config = {
  siteName: process.env.SITE_NAME || "OpenShelf",
  tagline: process.env.TAGLINE || "An open shelf of freely readable books",

  // Server
  port: parseInt(process.env.PORT, 10) || 3000,
  host: process.env.HOST || "0.0.0.0",

  // Data
  catalogPath: process.env.CATALOG_PATH || "./data/catalog.json",
  pageSize: parseInt(process.env.PAGE_SIZE, 10) || 24,

  // Languages shown in the filter dropdown
  languages: ["English", "Hindi", "Sanskrit", "Urdu", "Bengali", "Tamil"],

  // Sorting options
  sortOptions: [
    { id: "title", label: "Title (A–Z)" },
    { id: "author", label: "Author (A–Z)" },
    { id: "downloads", label: "Most downloaded" },
    { id: "recent", label: "Recently added" }
  ],

  // Contact / footer
  maintainer: process.env.MAINTAINER || "OpenShelf team",
  contactEmail: process.env.CONTACT_EMAIL || "hello@example.com"
};

module.exports = config;
