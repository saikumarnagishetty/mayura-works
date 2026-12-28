import { services } from "@/content/services";
import { budgetRanges } from "@/content/site";

/** The enquiry rules, shared by the form (for instant feedback) and the server (which decides). */
export type EnquiryValues = {
  full_name: string;
  business_name: string;
  email: string;
  phone: string;
  services: string[];
  budget_range: string;
  deadline: string;
  description: string;
};
export type EnquiryErrors = Partial<Record<keyof EnquiryValues | "attachments", string>>;

/** Hosting platforms cap a request at about 4.5 MB, so attachments stay under 4 MB in total. */
export const attachmentLimits = {
  count: 3,
  bytes: 4 * 1024 * 1024,
  accept: ".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xlsx,.pptx,.txt",
};

export function readEnquiry(form: FormData): EnquiryValues {
  const t = (k: string) => String(form.get(k) ?? "").trim();
  return {
    full_name: t("full_name").replace(/\s+/g, " "),
    business_name: t("business_name").replace(/\s+/g, " "),
    email: t("email").toLowerCase(),
    phone: t("phone"),
    services: [...new Set(form.getAll("services").map(String))],
    budget_range: t("budget_range"),
    deadline: t("deadline"),
    description: t("description"),
  };
}

export const readAttachments = (form: FormData) =>
  form.getAll("attachments").filter((f): f is File => f instanceof File && f.size > 0);

export function checkEnquiry(v: EnquiryValues, files: { name: string; size: number }[]): EnquiryErrors {
  const e: EnquiryErrors = {};
  const digits = v.phone.replace(/\D/g, "").length;
  if (v.full_name.length < 2) e.full_name = "Enter your full name.";
  else if (v.full_name.length > 120) e.full_name = "Keep the name under 120 characters.";
  if (v.business_name.length > 160) e.business_name = "Keep the business name under 160 characters.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email) || v.email.length > 200) e.email = "Enter an email address like name@example.com.";
  if (!/^\+?[\d\s()-]+$/.test(v.phone) || digits < 8 || digits > 15) e.phone = "Enter a phone number with 8 to 15 digits.";
  if (!v.services.length) e.services = "Choose at least one service.";
  else if (v.services.some((s) => !services.some((x) => x.name === s))) e.services = "Choose services from the list.";
  if (!(budgetRanges as readonly string[]).includes(v.budget_range)) e.budget_range = "Choose a budget range. “Not sure yet” is fine.";
  if (v.deadline && (!/^\d{4}-\d{2}-\d{2}$/.test(v.deadline) || Number.isNaN(Date.parse(v.deadline)))) e.deadline = "Choose a valid date.";
  else if (v.deadline && Date.parse(v.deadline) < Date.now() - 36 * 3600 * 1000) e.deadline = "Choose a date from today onwards.";
  if (v.description.length < 10) e.description = "Tell us a little more, at least 10 characters.";
  else if (v.description.length > 5000) e.description = "Keep the description under 5,000 characters.";
  const allowed = attachmentLimits.accept.split(",");
  if (files.length > attachmentLimits.count) e.attachments = "Attach up to 3 files.";
  else if (files.reduce((n, f) => n + f.size, 0) > attachmentLimits.bytes) e.attachments = "Attachments can be 4 MB in total. Share larger files by link in the description.";
  else if (files.some((f) => !allowed.some((x) => f.name.toLowerCase().endsWith(x)))) e.attachments = "Attach PDF, image, Word, Excel, PowerPoint or text files.";
  return e;
}
