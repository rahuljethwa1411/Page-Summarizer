/// <reference types="chrome" />
import { Readability } from "@mozilla/readability";

function extractReadable() {
  try {
    const clone = document.cloneNode(true) as Document;
    const article = new Readability(clone).parse();
    if (article?.textContent) return article.textContent;
  } catch {}

  // fallback
  return Array.from(document.querySelectorAll("p"))
    .slice(0, 200)
    .map(p => p.innerText)
    .join("\n\n");
}

chrome.runtime.onMessage.addListener((
  msg: { type: string },
  _s: chrome.runtime.MessageSender,
  sendResponse: (response: { text: string }) => void
) => {
  if (msg.type === "EXTRACT_PAGE") {
    sendResponse({ text: extractReadable() });
  }
  return true; // Required for async sendResponse
});
