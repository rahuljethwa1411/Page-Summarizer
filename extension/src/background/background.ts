/// <reference types="chrome" />

chrome.runtime.onMessage.addListener((
  msg: { type: string; text?: string },
  _s: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
) => {
  if (msg.type === "SUMMARIZE") {
    (async () => {
      try {
        const res = await fetch("http://localhost:3001/summarize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: msg.text })
        });
        const data = await res.json();
        sendResponse(data);
      } catch (error) {
        sendResponse({ error: "Failed to summarize" });
      }
    })();
    return true; // Required for async sendResponse
  }
  return false;
});
  