/** Everything the app needs from the environment, in one place. */

/** The public site works without a database. The form, dashboards and editable copy need one. */
export const hasDatabase = process.env.ON_CLOUDFLARE === "yes" || Boolean(process.env.MAYURA_DB);

export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
