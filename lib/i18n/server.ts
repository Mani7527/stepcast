import { lang as addressLang } from "next/root-params";
import { dictionary } from ".";
import { direction, isLocale } from "./config";

/** Language and texts for a page, layout or its metadata, from the address: /hi/studio is in Hindi. */
export async function getI18n() {
  const param = await addressLang();
  const lang = isLocale(param) ? param : "en";
  return { lang, dir: direction(lang), ...(await dictionary(lang)) };
}
