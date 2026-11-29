export const openAyanEvent = "ayan:open";

/** Opens the chat from anywhere on the page, optionally asking a question straight away. */
export const openAyan = (question?: string) =>
  window.dispatchEvent(new CustomEvent<string | undefined>(openAyanEvent, { detail: question }));
