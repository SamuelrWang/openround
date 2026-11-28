/** "example.com" from "https://www.Example.com/path"; "" when the value is not a URL. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}
