"use client"

import { useCallback, useRef, useState } from "react"
import { Message } from "@/components/ui/chat-message"

interface UseChatStreamOptions {
  onError?: (error: string) => void
  onFinish?: () => void
}

interface UseChatStreamReturn {
  messages: Message[]
  setMessages: (messages: Message[]) => void
  appendMessage: (message: Message) => void
  updateLastMessage: (content: string) => void
  isGenerating: boolean
  sendMessage: (content: string, options?: { model?: string; temperature?: number; files?: File[]; modeId?: string }) => Promise<void>
  stop: () => void
  clearMessages: () => void
}

export function useChatStream({
  onError,
  onFinish,
}: UseChatStreamOptions = {}): UseChatStreamReturn {
  const [messages, setMessages] = useState<Message[]>([])
  const [isGenerating, setIsGenerating] = useState(false)
  const abortControllerRef = useRef<AbortController | null>(null)

  const generateId = () => Math.random().toString(36).substring(7)

  // Helper function to convert file to base64 data URL
  const fileToDataURL = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
  }

  // Helper function to validate image files
  const isImageFile = (file: File): boolean => {
    return file.type.startsWith('image/')
  }

  const appendMessage = useCallback((message: Message) => {
    setMessages(prev => [...prev, message])
  }, [])

  const updateLastMessage = useCallback((content: string) => {
    setMessages(prev => {
      const newMessages = [...prev]
      const lastMessage = newMessages[newMessages.length - 1]
      if (lastMessage && lastMessage.role === "assistant") {
        newMessages[newMessages.length - 1] = {
          ...lastMessage,
          content: lastMessage.content + content
        }
      }
      return newMessages
    })
  }, [])

  const clearMessages = useCallback(() => {
    setMessages([])
  }, [])

  const stop = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    setIsGenerating(false)
  }, [])

  const sendMessage = useCallback(async (
    content: string, 
    options: { model?: string; temperature?: number; files?: File[]; modeId?: string } = {}
  ) => {
    if (isGenerating) return

    const { files = [] } = options
    
    // Filter and process image files
    const imageFiles = files.filter(isImageFile)
    
    // Convert images to data URLs for attachments
    const attachments = await Promise.all(
      imageFiles.map(async (file) => {
        // Validate file type (only images for now)
        if (!file.type.startsWith('image/')) {
          throw new Error(`Unsupported file type: ${file.type}`)
        }
        
        const url = await fileToDataURL(file)
        
        return {
          name: file.name,
          contentType: file.type,
          url
        }
      })
    )

    const userMessage: Message = {
      id: generateId(),
      role: "user",
      content,
      createdAt: new Date(),
      experimental_attachments: attachments.length > 0 ? attachments : undefined
    }

    const assistantMessage: Message = {
      id: generateId(),
      role: "assistant",
      content: "",
      createdAt: new Date()
    }

    // Add user message and empty assistant message
    setMessages(prev => [...prev, userMessage, assistantMessage])
    setIsGenerating(true)

    // Create abort controller for this request
    const abortController = new AbortController()
    abortControllerRef.current = abortController

    try {
      // Format messages for OpenAI API (including multimodal content)
      const apiMessages = [...messages, userMessage].map((msg) => {
        if (msg.experimental_attachments && msg.experimental_attachments.length > 0) {
          // Create multimodal content with text and images
          const content = [
            {
              type: "text",
              text: msg.content,
            },
            ...msg.experimental_attachments.map((attachment) => ({
              type: "image_url",
              image_url: {
                url: attachment.url,
              },
            })),
          ]
          
          return {
            role: msg.role,
            content,
          }
        }

        return {
          role: msg.role,
          content: msg.content,
        }
      })

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: options.model || "x-ai/grok-4-fast:free",
          messages: apiMessages,
          temperature: options.temperature || 0.7,
          stream: true,
          modeId: options.modeId,
        }),
        signal: abortController.signal,
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      if (!response.body) {
        throw new Error("No response body")
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()

      while (true) {
        const { done, value } = await reader.read()
        
        if (done) break

        const chunk = decoder.decode(value)
        const lines = chunk.split('\n')

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6)
            
            if (data === '[DONE]') {
              setIsGenerating(false)
              onFinish?.()
              return
            }

            try {
              const parsed = JSON.parse(data)
              if (parsed.content) {
                updateLastMessage(parsed.content)
              }
            } catch (e) {
              // Ignore parsing errors for malformed JSON
              console.warn('Failed to parse SSE data:', data)
            }
          } else if (line.startsWith('event: error')) {
            const nextLine = lines[lines.indexOf(line) + 1]
            if (nextLine?.startsWith('data: ')) {
              const errorData = nextLine.slice(6)
              try {
                const error = JSON.parse(errorData)
                throw new Error(error.error || 'Stream error')
              } catch (e) {
                throw new Error('Stream error')
              }
            }
          }
        }
      }
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        // Request was aborted, don't show error
        return
      }
      
      console.error('Chat stream error:', error)
      const message = error instanceof Error ? error.message : 'Failed to send message'
      onError?.(message)
      
      // Remove the empty assistant message on error
      setMessages(prev => prev.slice(0, -1))
    } finally {
      setIsGenerating(false)
      abortControllerRef.current = null
    }
  }, [messages, isGenerating, updateLastMessage, onError, onFinish])

  return {
    messages,
    setMessages,
    appendMessage,
    updateLastMessage,
    isGenerating,
    sendMessage,
    stop,
    clearMessages,
  }
}
