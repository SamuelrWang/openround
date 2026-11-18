/** Shared rules for ATS detection. */

/** A one-word name of 7 letters or fewer ("Kernel", "Magic") is shared by many companies: it needs the domain as proof. */
export const genericName = (name: string) => !/\s/.test(name.trim()) && name.replace(/[^a-z]/gi, "").length <= 7;
