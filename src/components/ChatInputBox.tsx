import React, { useState, useRef, useCallback } from 'react';
import { Send, Upload, Paperclip, X, Mic, MicOff, Camera, FileText, Image, Play } from 'lucide-react';
import { useDropzone } from 'react-dropzone';

interface MediaFile {
  id: string;
  name: string;
  type: string;
  size: number;
  data: string | Blob;
  preview?: string;
  duration?: number; // for audio/video
  dimensions?: { width: number; height: number }; // for images
}

interface ChatInputBoxProps {
  onSendMessage: (message: string, media?: any) => void;
  disabled?: boolean;
}

export function ChatInputBox({ onSendMessage, disabled = false }: ChatInputBoxProps) {
  const [message, setMessage] = useState('');
  const [mediaFiles, setMediaFiles] = useState<MediaFile[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Dropzone configuration
  const onDrop = useCallback((acceptedFiles: File[]) => {
    acceptedFiles.forEach(file => {
      const reader = new FileReader();

      reader.onload = async (e) => {
        const mediaFile: MediaFile = {
          id: `file_${Date.now()}_${Math.random()}`,
          name: file.name,
          type: file.type,
          size: file.size,
          data: e.target?.result as string
        };
        
        if (file.type.startsWith('image/')) {
          mediaFile.preview = e.target?.result as string;
          const img = new window.Image();
          img.onload = () => {
            mediaFile.dimensions = { width: img.width, height: img.height };
            setMediaFiles(prev => [...prev, mediaFile]);
          };
          img.src = mediaFile.preview;
        }
        else if (file.type.startsWith('video/')) {
          const video = document.createElement('video');
          video.src = URL.createObjectURL(file);
          video.onloadedmetadata = () => {
            mediaFile.duration = video.duration;
            mediaFile.dimensions = { width: video.videoWidth, height: video.videoHeight };
            video.currentTime = 1;
            video.onseeked = () => {
              const canvas = document.createElement('canvas');
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              const ctx = canvas.getContext('2d');
              ctx?.drawImage(video, 0, 0);
              mediaFile.preview = canvas.toDataURL();
              setMediaFiles(prev => [...prev, mediaFile]);
            };
          };
        }
        else if (file.type.startsWith('audio/')) {
          const audio = new Audio();
          audio.src = URL.createObjectURL(file);
          audio.onloadedmetadata = () => {
            mediaFile.duration = audio.duration;
            setMediaFiles(prev => [...prev, mediaFile]);
          };
        }
        else {
          setMediaFiles(prev => [...prev, mediaFile]);
        }
      };

      reader.readAsDataURL(file);
    });
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    noClick: true,
    noKeyboard: true
  });

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });

      const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const audioFile: MediaFile = {
          id: `audio_${Date.now()}`,
          name: `Recording ${new Date().toLocaleTimeString()}.webm`,
          type: 'audio/webm',
          size: audioBlob.size,
          data: audioBlob,
          duration: recordingTime
        };
        setMediaFiles(prev => [...prev, audioFile]);
        stream.getTracks().forEach(track => track.stop());
        setRecordingTime(0);
      };

      recorder.start(100);
      setIsRecording(true);

      recordingTimerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

    } catch (error) {
      console.error('Error accessing microphone:', error);
      alert('Could not access microphone. Please check permissions.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    }
  };

  const capturePhoto = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.play();

      video.onloadedmetadata = () => {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(video, 0, 0);

        canvas.toBlob((blob) => {
          if (blob) {
            const reader = new FileReader();
            reader.onload = (e) => {
              const photoFile: MediaFile = {
                id: `photo_${Date.now()}`,
                name: `Photo ${new Date().toLocaleTimeString()}.jpg`,
                type: 'image/jpeg',
                size: blob.size,
                data: e.target?.result as string,
                preview: e.target?.result as string,
                dimensions: { width: video.videoWidth, height: video.videoHeight }
              };
              setMediaFiles(prev => [...prev, photoFile]);
            };
            reader.readAsDataURL(blob);
          }
          stream.getTracks().forEach(track => track.stop());
        }, 'image/jpeg', 0.9);
      };
    } catch (error) {
      console.error('Error accessing camera:', error);
      alert('Could not access camera. Please check permissions.');
    }
  };

  const handleSend = () => {
    if ((message.trim() || mediaFiles.length > 0) && !disabled) {
      if (mediaFiles.length === 1) onSendMessage(message.trim(), mediaFiles[0]);
      else if (mediaFiles.length > 1) onSendMessage(message.trim(), { name: `${mediaFiles.length} files`, type: 'multipart/mixed', data: mediaFiles });
      else onSendMessage(message.trim());
      setMessage('');
      setMediaFiles([]);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(1) + ' MB';
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div {...getRootProps()} className={`glass-chat-input-container ${isDragActive ? 'drag-active' : ''}`}>
      <input {...getInputProps()} />

      {mediaFiles.length > 0 && (
        <div className="media-preview-area mb-3">
          <div className="flex gap-2 flex-wrap">
            {mediaFiles.map(file => (
              <div key={file.id} className="media-preview-item glass-subtle p-2 rounded-lg">
                <div className="relative">
                  {file.type.startsWith('image/') && file.preview && <img src={file.preview} alt={file.name} className="w-20 h-20 object-cover rounded"/>}
                  {file.type.startsWith('video/') && file.preview && <div className="relative"><img src={file.preview} alt={file.name} className="w-20 h-20 object-cover rounded"/><div className="absolute inset-0 flex items-center justify-center"><Play size={24} className="text-white drop-shadow-lg" /></div></div>}
                  {file.type.startsWith('audio/') && <div className="w-20 h-20 glass-gradient-accent rounded flex items-center justify-center"><Mic size={24} />{file.duration && <span className="absolute bottom-1 text-xs">{formatDuration(file.duration)}</span>}</div>}
                  {file.type === 'application/pdf' && <div className="w-20 h-20 glass-gradient-secondary rounded flex items-center justify-center"><FileText size={24} /></div>}
                  <button onClick={() => setMediaFiles(prev => prev.filter(f => f.id !== file.id))} className="absolute -top-2 -right-2 w-6 h-6 glass-button rounded-full p-0"><X size={14} /></button>
                </div>
                <div className="mt-1">
                  <p className="glass-text-primary text-xs truncate max-w-[80px]">{file.name}</p>
                  <p className="glass-text-secondary text-xs">{formatFileSize(file.size)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="input-row flex items-center gap-2">
        <input type="text" value={message} onChange={(e) => setMessage(e.target.value)} onKeyPress={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }}} placeholder={isDragActive ? "Drop files here..." : "Describe your video, or upload files..."} className="glass-chat-input flex-1" disabled={disabled || isRecording} />
        <input ref={fileInputRef} type="file" onChange={(e) => { if (e.target.files) onDrop(Array.from(e.target.files)); }} className="hidden" accept="image/*,video/*,audio/*,.pdf" multiple />

        <div className="flex gap-1">
          <button onClick={() => fileInputRef.current?.click()} className="glass-icon-button" disabled={disabled} title="Upload files"><Upload size={18} /></button>
          <button onClick={capturePhoto} className="glass-icon-button" disabled={disabled} title="Take photo"><Camera size={18} /></button>
          <button onClick={isRecording ? stopRecording : startRecording} className={`glass-icon-button ${isRecording ? 'recording' : ''}`} disabled={disabled} title={isRecording ? `Stop recording (${recordingTime}s)` : 'Record voice'}>
            {isRecording ? (<><MicOff size={18} />{recordingTime > 0 && <span className="absolute -top-1 -right-1 text-xs bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center">{recordingTime}</span>}</>) : (<Mic size={18} />)}
          </button>
          <button onClick={handleSend} className="glass-send-button" disabled={(!message.trim() && mediaFiles.length === 0) || disabled} title="Send message"><Send size={18} /></button>
        </div>
      </div>

      {isDragActive && <div className="absolute inset-0 glass-gradient-accent rounded-lg flex items-center justify-center pointer-events-none"><div className="text-center"><Upload size={48} className="mx-auto mb-2" /><p className="glass-text-primary font-semibold">Drop files here</p><p className="glass-text-secondary text-sm">Images, videos, audio, or PDFs</p></div></div>}
    </div>
  );
}