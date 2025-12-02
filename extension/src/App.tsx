import { useState } from "react";

export default function App() {
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);

  const summarize = async () => {
    setLoading(true);
    setSummary(""); // Clear previous summary

    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tabs[0]?.id) {
        setSummary("Error: Could not access current tab");
        setLoading(false);
        return;
      }

      const tabId = tabs[0].id;
      const tabUrl = tabs[0].url || "";

      // Check if we can access this page
      if (tabUrl.startsWith("chrome://") || tabUrl.startsWith("chrome-extension://") || tabUrl.startsWith("edge://")) {
        setSummary("Error: Cannot summarize Chrome internal pages");
        setLoading(false);
        return;
      }

      // Helper function to send message with retry
      const sendMessageWithRetry = async (retries = 3): Promise<{ text: string } | null> => {
        for (let i = 0; i < retries; i++) {
          try {
            // Try sending message to content script
            const response = await new Promise<{ text: string } | null>((resolve) => {
              chrome.tabs.sendMessage(tabId, { type: "EXTRACT_PAGE" }, (resp) => {
                if (chrome.runtime.lastError) {
                  resolve(null);
                } else {
                  resolve(resp as { text: string } | null);
                }
              });
            });

            if (response?.text) {
              return response;
            }

            // If message failed, try injecting the script
            try {
              await chrome.scripting.executeScript({
                target: { tabId },
                files: ["content/contentScript.js"]
              });
              // Wait for script to initialize
              await new Promise(resolve => setTimeout(resolve, 200));
            } catch (injectError) {
              // Script might already be there or page doesn't allow injection
            }

            // Try again after injection
            if (i < retries - 1) {
              await new Promise(resolve => setTimeout(resolve, 100));
            }
          } catch (error) {
            // Continue to next retry
          }
        }
        return null;
      };

      // Try to get page content
      const pageContent = await sendMessageWithRetry();

      if (!pageContent?.text) {
        setSummary("Error: Could not extract page content. Please make sure the page is fully loaded and try again.");
        setLoading(false);
        return;
      }

      // Send to background script for summarization
      chrome.runtime.sendMessage(
        { type: "SUMMARIZE", text: pageContent.text },
        reply => {
          if (chrome.runtime.lastError) {
            setSummary(`Error: ${chrome.runtime.lastError.message}`);
          } else if (reply?.error) {
            setSummary(`Error: ${reply.error}`);
          } else {
            setSummary(reply?.summary || "No summary available");
          }
          setLoading(false);
        }
      );
    } catch (error) {
      setSummary(`Error: ${error instanceof Error ? error.message : "Unknown error"}`);
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: 16 }}>
      <button onClick={summarize} disabled={loading}>
        {loading ? "Summarizing..." : "Summarize Page"}
      </button>

      {summary && (
        <div style={{ marginTop: 12 }}>
          <h3>Summary</h3>
          <p>{summary}</p>
        </div>
      )}
    </div>
  );
}
