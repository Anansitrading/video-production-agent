import React, { useState, useRef } from 'react'
import { Send, Upload, Paperclip, X, Mic, MicOff } from 'lucide-react'

interface ChatInputBoxProps {
  onSendMessage: (message: string, media?: { name: string; type: string; data: string | Blob }) => void
  disabled?: boolean
}

export function ChatInputBox({ onSendMessage, disabled = false }: ChatInputBoxProps) {
  const [message, setMessage] = useState('')
  const [mediaFile, setMediaFile] = useState<{ name: string; type: string; data: string } | null>(null)
  const [isRecording, setIsRecording] = useState(false)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Handle file selection
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = (loadEvent) => {
        const base64Data = loadEvent.target?.result as string
        setMediaFile({ name: file.name, type: file.type, data: base64Data })
      }
      reader.readAsDataURL(file)
    }
  }

  // Handle voice recording
  const toggleRecording = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop()
      setIsRecording(false)
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        const recorder = new MediaRecorder(stream)
        mediaRecorderRef.current = recorder
        audioChunksRef.current = []

        recorder.ondataavailable = (event) => {
          audioChunksRef.current.push(event.data)
        }

        recorder.onstop = () => {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
          onSendMessage("Audio input", { name: `recording_${Date.now()}.webm`, type: 'audio/webm', data: audioBlob })
          stream.getTracks().forEach(track => track.stop())
        }
        
        recorder.start()
        setIsRecording(true)
      } catch (error) {
        console.error('Error accessing microphone:', error)
        alert('Could not access microphone. Please check permissions.')
      }
    }
  }

  // Handle send message
  const handleSend = () => {
    const canSend = (message.trim() || mediaFile) && !disabled
    if (canSend) {
      onSendMessage(message.trim(), mediaFile)
      setMessage('')
      setMediaFile(null)
      if(fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div className="glass-chat-input-container">
      {mediaFile && (
        <div className="media-preview-bar">
          <div className="media-info">
            <Paperclip size={16} />
            <span>{mediaFile.name}</span>
          </div>
          <button onClick={() => setMediaFile(null)} className="remove-media-button"><X size={16} /></button>
        </div>
      )}
      <div className="input-row">
        <input
          type="text"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder="Describe your video, or upload a file..."
          className="glass-chat-input"
          disabled={disabled}
        />

        <input ref={fileInputRef} type="file" onChange={handleFileChange} className="hidden" accept="image/*,video/*,.pdf" />

        <button onClick={() => fileInputRef.current?.click()} className="glass-icon-button" disabled={disabled} title="Upload file">
          <Upload size={18} />
        </button>

        <button onClick={toggleRecording} className={`glass-icon-button ${isRecording ? 'recording' : ''}`} disabled={disabled} title={isRecording ? 'Stop recording' : 'Record voice'}>
          {isRecording ? <MicOff size={18} /> : <Mic size={18} />}
        </button>

        <button onClick={handleSend} className="glass-send-button" disabled={(!message.trim() && !mediaFile) || disabled} title="Send message">
          <Send size={18} />
        </button>
      </div>
    </div>
  )
}