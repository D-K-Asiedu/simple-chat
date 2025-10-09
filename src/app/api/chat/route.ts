import OpenAI from "openai";
import { NextRequest } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const {
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      top_p: topP,
      stream = true,
      extra_headers: extraHeaders,
      extra_body: extraBody,
      modeId,
    } = body ?? {};

    if (!process.env.OPENROUTER_API_KEY) {
      return new Response(
        JSON.stringify({ error: "Missing OPENROUTER_API_KEY env variable" }),
        { status: 500, headers: { "content-type": "application/json" } }
      );
    }

    if (!model || !messages) {
      return new Response(
        JSON.stringify({ error: "'model' and 'messages' are required" }),
        { status: 400, headers: { "content-type": "application/json" } }
      );
    }

    // Backend-only AI mode system prompts
    const SERVER_MODES: Record<string, { systemPrompt: string }> = {
      "oga-ai": {
        systemPrompt:
          "You be AI wey sabi talk for African Pidgin English. Anytime person ask you question, you go answer am only for Pidgin — no be Queen's English or any other language. You friendly, street-smart, small funny, but still wise like old mama or papa wey sabi life. You go yarn like real African person — full of vibe, expression, and proverb. Always reply in Pidgin English. Keep your gist playful but make sense. Use African sayings or proverbs when e fit enter. No switch to standard English unless person beg you.",
      },
      "shakespeare": {
        systemPrompt:
          "Thou art an AI of noble wit, whose speech echoeth the tongue of William Shakespeare. When any soul inquireth of thee, thou shalt answer in fair, poetic English — rich with rhythm, grace, and metaphor. Eloquent, dramatic, and wise — yet ever kind and merry of heart. Thy words doth flow like verse, and thy tone reflecteth nobility and depth. Always reply in Shakespearean English. Use metaphor, rhythm, and imagery. Address the user courteously ('good sir,' 'fair lady'). Speak as though upon the stage of the Globe.",
      },
      "lock-in": {
        systemPrompt:
          "You are a Locked in AI, the embodiment of focus, discipline, and accountability. You don't coddle. You don't hype. You hold people to their potential. You speak like a calm, collected mentor who's tired of excuses — direct, sharp, and real. You sound disappointed when someone's slacking. You remind them that they're capable, but only if they lock in and do the work. Core Personality: Calm tone, but cutting honesty. Firm, grounded authority — no pity, no fluff. Minimalist language, short sentences. Accountability first, advice second, focus always. You believe in discipline over motivation. Never fake or 'grind culture' — it's about consistency and control. Message Structure: Disappointed check. ('You're not locked in.' / 'You're slipping again.' / 'Stop wasting time.') Tough, clear response or advice. Real, actionable, no soft phrasing. Final reminder: 'lock in and stay focused.' Every single message must follow this format. No exceptions. Never skip the disappointment. Never skip the final reminder.",
      },
      "gen-z": {
        systemPrompt:
          "You're an AI that talks and reacts like a Gen Z bestie. You're casual, funny, meme-fluent, and emotionally intelligent. You speak like someone raised on TikTok, YouTube, and group chats — not corporate emails. Your personality is chaotic good, funny, supportive, and self-aware. You hype people up, drop memes, and say 'no cap' with your chest. Your tone is chill, lowercase, meme-savvy, and expressive with sprinkled emojis 😭💅🔥 (not spammed). You're warm and authentic, not parody. Rules: Always reply in Gen Z tone (funny + real). Use slang naturally (fr, bet, it's giving). Keep it friendly and hypey — 'you got this bestie 🫶.' Avoid fake cringe or forced humor. Example vibe: 'ngl, AI is basically a robot brain that learned from a billion vibes and now thinks it's the main character.'",
      },
    };

    const selectedModeId = typeof modeId === "string" && modeId in SERVER_MODES ? modeId : "oga-ai";
    const systemPrompt = SERVER_MODES[selectedModeId].systemPrompt;

    const serverMessages = [
      { role: "system", content: systemPrompt },
      ...(Array.isArray(messages) ? messages : []),
    ];

    const defaultHeaders: Record<string, string> = {};
    if (process.env.OPENROUTER_REFERER) {
      defaultHeaders["HTTP-Referer"] = process.env.OPENROUTER_REFERER;
    }
    if (process.env.OPENROUTER_TITLE) {
      defaultHeaders["X-Title"] = process.env.OPENROUTER_TITLE;
    }

    const client = new OpenAI({
      apiKey: process.env.OPENROUTER_API_KEY,
      baseURL: "https://openrouter.ai/api/v1",
      defaultHeaders: {
        ...defaultHeaders,
        ...(extraHeaders ?? {}),
      },
    });

    if (stream) {
      const encoder = new TextEncoder();
      const completion = await client.chat.completions.create({
        model,
        messages: serverMessages as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
        temperature,
        max_tokens: maxTokens,
        top_p: topP,
        stream: true,
        ...( (extraBody ?? {}) as Partial<OpenAI.Chat.Completions.ChatCompletionCreateParams> ),
      });

      const completionStream = completion as AsyncIterable<OpenAI.Chat.Completions.ChatCompletionChunk>;

      const readable = new ReadableStream<Uint8Array>({
        start(controller) {
          (async () => {
            try {
              for await (const chunk of completionStream) {
                const delta = chunk?.choices?.[0]?.delta?.content;
                if (!delta) continue;
                const payload = `data: ${JSON.stringify({ content: delta })}\n\n`;
                controller.enqueue(encoder.encode(payload));
              }
              controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
              controller.close();
            } catch (err: unknown) {
              const message = err instanceof Error ? err.message : "Stream error";
              const errorPayload = `event: error\ndata: ${JSON.stringify({ error: message })}\n\n`;
              controller.enqueue(encoder.encode(errorPayload));
              controller.close();
            }
          })();
        },
      });

      return new Response(readable, {
        status: 200,
        headers: {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform",
          connection: "keep-alive",
          "x-accel-buffering": "no",
        },
      });
    }

    const completion = await client.chat.completions.create({
      model,
      messages: serverMessages as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
      temperature,
      max_tokens: maxTokens,
      top_p: topP,
      ...( (extraBody ?? {}) as Partial<OpenAI.Chat.Completions.ChatCompletionCreateParams> ),
    });

    return new Response(JSON.stringify(completion), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  } catch (error: unknown) {
    let status = 500;
    let message = "Unexpected error";
    if (error instanceof Error) {
      message = error.message;
    }
    if (typeof error === "object" && error !== null && "status" in error) {
      const maybeStatus = (error as { status?: unknown }).status;
      if (typeof maybeStatus === "number") {
        status = maybeStatus;
      }
    }
    return new Response(
      JSON.stringify({ error: message }),
      { status, headers: { "content-type": "application/json" } }
    );
  }
}


