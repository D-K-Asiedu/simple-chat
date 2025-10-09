"use client"

import { MessageSquare, Network, Newspaper, Search } from "lucide-react"
import { useState } from "react"

import Ai04 from "@/components/ai-04"
import { MessageList } from "@/components/ui/message-list"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useChatStream } from "@/hooks/use-chat-stream"

export default function Home() {
  const [error, setError] = useState<string | null>(null)

  const {
    messages,
    setMessages,
    isGenerating,
    sendMessage,
    clearMessages,
  } = useChatStream({
    onError: (error) => {
      setError(error)
      setTimeout(() => setError(null), 5000)
    },
    onFinish: () => {
      setError(null)
    },
  })

  const hasActiveChat = messages.length > 0 || isGenerating

const handlePromptSubmit = async (text: string, files?: File[], modeId?: string) => {
    const message = text.trim()
    if (!message || isGenerating) return
    try {
      await sendMessage(message, {
        model: "x-ai/grok-4-fast", // Using Grok model for fast responses
        temperature: 0.7,
        files: files || [],
        modeId,
      })
    } catch (error) {
      // Error handling is managed by the useChatStream hook
    }
  }

  const handleRateResponse = (messageId: string, rating: "thumbs-up" | "thumbs-down") => {
    // TODO: Implement rating functionality
    // This could store ratings in local storage, send to analytics, etc.
  }
  return (
    <div className="mx-auto flex h-screen w-full max-w-6xl flex-col px-6 py-10">
      {!hasActiveChat && (
        <header className="flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
              Welcome to Simple Chat
            </h1>
            <p className="mt-3 text-3xl font-medium text-muted-foreground sm:text-4xl">
              Ask me something simple.
            </p>
          </div>
        </header>
      )}

      <main className="grid min-h-0 flex-1 grid-rows-[1fr_auto]">
        <div className="min-h-0 overflow-y-auto no-scrollbar">
          {/* Feature Cards */}
          {!hasActiveChat && (
            <section className="mt-10">
              <div className="mx-auto grid w-full max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
                <FeatureCard
                  title="Summarize this article in 3 bullet points"
                  icon={<Search className="h-4 w-4" />}
                  onClick={() => handlePromptSubmit("Summarize this article in 3 bullet points")}
                />
                <FeatureCard
                  title="Analyze this dataset and highlight anomalies"
                  icon={<MessageSquare className="h-4 w-4" />}
                  onClick={() => handlePromptSubmit("Analyze this dataset and highlight anomalies")}
                />
                <FeatureCard
                  title="Give me the latest on TypeScript 5.x changes"
                  icon={<Newspaper className="h-4 w-4" />}
                  onClick={() => handlePromptSubmit("Give me the latest on TypeScript 5.x changes")}
                />
                <FeatureCard
                  title="What's in this image?"
                  icon={<Network className="h-4 w-4" />}
                  onClick={() => handlePromptSubmit("What's in this image?")}
                />
              </div>
            </section>
          )}

          {/* Error Message */}
          {error && (
            <div className="mx-auto mt-6 w-full max-w-2xl bg-destructive/10 border-l-4 border-destructive px-4 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          {/* Chat Messages */}
          {messages.length > 0 && (
            <section className="mt-8 no-scrollbar">
              <div className="mx-auto w-full max-w-2xl">
                <MessageList
                  messages={messages}
                  isTyping={isGenerating}
                  messageOptions={(message) =>
                    message.role === "assistant"
                      ? {}
                      : {
                          actions: (
                            <div className="flex items-center gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-6 w-6"
                                onClick={() => handleRateResponse(message.id, "thumbs-up")}
                              >
                                👍
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-6 w-6"
                                onClick={() => handleRateResponse(message.id, "thumbs-down")}
                              >
                                👎
                              </Button>
                            </div>
                          ),
                        }
                  }
                />
              </div>
            </section>
          )}
        </div>

        {/* Input Section */}
        <section className="border-t bg-background py-4">
          <div className="mx-auto w-full max-w-2xl">
<Ai04 
              minimal 
              onSubmit={(text, files, modeId) => handlePromptSubmit(text, files, modeId)} 
            />
            <p className="mt-4 text-center text-xs text-muted-foreground">
              AI-generated results are based on available data and may not always be 100% accurate.
            </p>
          </div>
        </section>
      </main>
    </div>
  )
}

function FeatureCard({
  title,
  icon,
  onClick,
}: {
  title: string
  icon: React.ReactNode
  onClick?: () => void
}) {
  return (
    <Card
      className="h-28 justify-between p-0 cursor-pointer hover:bg-accent/30 transition-colors"
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onClick?.()
        }
      }}
    >
      <CardHeader className="px-4 pt-4">
        <CardTitle className="text-sm font-medium leading-snug">
          {title}
        </CardTitle>
        <CardDescription className="sr-only">Feature</CardDescription>
      </CardHeader>
      <CardContent className="flex items-end justify-end pb-4">
        <div className="text-muted-foreground">{icon}</div>
      </CardContent>
    </Card>
  )
}
