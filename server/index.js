// server/index.js
import express from "express";
import fetch from "node-fetch";
import dotenv from "dotenv";

dotenv.config();

const app = express();
// allow JSON bodies
app.use(express.json());

// config from environment
const GROQ_KEY = process.env.GROQ_API_KEY;
const MOCK = process.env.MOCK === "true";

// simple health route
app.get("/", (_req, res) => {
  res.json({
    ok: true,
    mode: MOCK ? "MOCK" : GROQ_KEY ? "GROQ" : "NO_KEY"
  });
});

/**
 * POST /summarize
 * body: { text: string, options?: { length?: "short"|"medium"|"long" } }
 */
app.post("/summarize", async (req, res) => {
  const { text, options } = req.body || {};

  // basic validation
  if (!text || typeof text !== "string" || text.trim().length === 0) {
    return res.status(400).json({ error: "No text provided" });
  }

  // If MOCK mode enabled or no key present -> return fake summary for dev
  if (MOCK || !GROQ_KEY) {
    console.log("-> Returning MOCK summary (MOCK:", MOCK, ", keyPresent:", !!GROQ_KEY, ")");
    const preview = text.replace(/\s+/g, " ").trim().slice(0, 400);
    const summary = `MOCK SUMMARY (dev): ${preview}${preview.length < text.length ? "…" : ""}`;
    return res.json({ summary, mocked: true });
  }

  // Build prompt (tweak based on length option)
  const lengthOpt = options?.length ?? "short";
  const maxOutput = lengthOpt === "long" ? 400 : lengthOpt === "medium" ? 250 : 120;
  const instruction =
    lengthOpt === "long"
      ? "Summarize the following content into a clear, helpful summary (up to ~4-6 sentences)."
      : lengthOpt === "medium"
      ? "Summarize the following content into a concise paragraph (2-3 sentences)."
      : "Summarize the following content into a very short summary (1-2 sentences).";

  // Groq uses OpenAI-compatible chat completions endpoint
  const endpoint = "https://api.groq.com/openai/v1/chat/completions";
  const model = "llama-3.3-70b-versatile"; // or "llama-3.1-8b-instant", "mixtral-8x7b-32768", etc.

  const bodyPayload = {
    model,
    messages: [
      {
        role: "system",
        content: "You are a helpful assistant that summarizes text clearly and concisely."
      },
      {
        role: "user",
        content: `${instruction}\n\n${text}`
      }
    ],
    max_tokens: maxOutput,
    temperature: 0.7
  };

  try {
    const apiResp = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${GROQ_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(bodyPayload)
    });

    // log for debugging
    console.log("Groq API status:", apiResp.status, apiResp.statusText);
    const apiBody = await apiResp.json();

    // Handle API errors
    if (!apiResp.ok) {
      let errorMessage = typeof apiBody?.error === 'string' 
        ? apiBody.error 
        : (apiBody?.error?.message || apiBody?.message || "Groq API error");
      
      errorMessage = String(errorMessage);
      
      // Clean up OpenAI references
      errorMessage = errorMessage.replace(/https:\/\/platform\.openai\.com[^\s]*/g, "https://console.groq.com/docs");
      errorMessage = errorMessage.replace(/OpenAI/gi, "Groq");
      
      if (errorMessage.toLowerCase().includes("quota") || errorMessage.toLowerCase().includes("billing")) {
        return res.status(402).json({ 
          error: "Groq API quota exceeded. Please check your billing at https://console.groq.com"
        });
      }
      
      if (apiResp.status === 401) {
        return res.status(401).json({ 
          error: "Invalid Groq API key. Please check your GROQ_API_KEY in .env file."
        });
      }
      
      console.error("Groq API error:", errorMessage);
      return res.status(502).json({ error: errorMessage });
    }

    console.log("Groq API success - extracting summary");

    // Groq uses OpenAI-compatible chat completions response format
    const summaryText =
      apiBody?.choices?.[0]?.message?.content ??
      apiBody?.output?.[0]?.content?.[0]?.text ??
      apiBody?.output_text ??
      null;

    if (!summaryText) {
      // Provide debug information back to caller (useful during development)
      console.warn("Could not extract summary from response. Full response:", JSON.stringify(apiBody, null, 2));
      return res.status(200).json({
        summary: null,
        debug: {
          status: apiResp.status,
          apiBody
        }
      });
    }

    // success
    return res.json({ summary: summaryText });
  } catch (err) {
    console.error("Server error while calling Groq:", err);
    return res.status(500).json({ error: String(err) });
  }
});

// start server
const PORT = Number(process.env.PORT || 3001);
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}  (MODE: ${MOCK ? "MOCK" : GROQ_KEY ? "GROQ" : "NO_KEY"})`);
});
