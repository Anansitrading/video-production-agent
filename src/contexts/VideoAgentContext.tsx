import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { supabaseApi, VideoProject, StoryboardFrame, VideoClip } from '../lib/supabase';
import { useVoiceSynthesis } from '../hooks/useVoiceSynthesis';

export interface Message {
  id: string
  type: 'user' | 'agent'
  content: string
  timestamp: Date
  data?: any
  step?: number
  status?: 'processing' | 'completed' | 'error'
  isStreaming?: boolean
}

interface PipelineUpdate {
  stage: string;
  status?: string;
  message?: string;
  progress?: number;
  data?: any;
  projectId?: string;
}

interface VideoAgentContextType {
  // State
  currentProject: VideoProject | null
  messages: Message[]
  storyboardFrames: StoryboardFrame[]
  videoClips: VideoClip[]
  isProcessing: boolean
  currentStep: number
  isConnected: boolean
  pipelineStatus: PipelineUpdate | null;

  // Gemini Controls State
  turnCoverage: boolean
  affectiveDialog: boolean
  proactiveAudio: boolean
  groundingWithGoogleSearch: boolean
  selectedVoice: string
  planningModel: string

  // Actions
  startNewProject: (userMessage: string) => Promise<void>
  sendMessage: (message: string, media?: any) => Promise<void>
  regenerateFrame: (frameId: string, newPrompt: string) => Promise<void>
  approveStoryboard: () => Promise<void>
  loadProject: (projectId: string) => Promise<void>
  resetSession: () => void
  loadProjectFromTemplate: (templateId: string) => Promise<void>;
  saveProjectAsTemplate: (templateName: string) => Promise<void>;

  // Gemini Controls Setters
  setTurnCoverage: (value: boolean) => void
  setAffectiveDialog: (value: boolean) => void
  setProactiveAudio: (value: boolean) => void
  setGroundingWithGoogleSearch: (value: boolean) => void
  setSelectedVoice: (value: string) => void
  setPlanningModel: (value: string) => void
}

const VideoAgentContext = createContext<VideoAgentContextType>({} as VideoAgentContextType);

// Helper to convert Blob to base64
const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
};

export function VideoAgentProvider({ children }: { children: React.ReactNode }) {
  const [currentProject, setCurrentProject] = useState<VideoProject | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [storyboardFrames, setStoryboardFrames] = useState<StoryboardFrame[]>([]);
  const [videoClips, setVideoClips] = useState<VideoClip[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  const [pipelineStatus, setPipelineStatus] = useState<PipelineUpdate | null>(null);
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const reconnectAttempts = useRef(0);

  const { queueSpeech } = useVoiceSynthesis();

  // State for Gemini Controls
  const [turnCoverage, setTurnCoverage] = useState(true)
  const [affectiveDialog, setAffectiveDialog] = useState(false)
  const [proactiveAudio, setProactiveAudio] = useState(true)
  const [groundingWithGoogleSearch, setGroundingWithGoogleSearch] = useState(false)
  const [selectedVoice, setSelectedVoice] = useState('aoede')
  const [planningModel, setPlanningModel] = useState('gemini-2.0-flash')

  const addMessage = (message: Omit<Message, 'id' | 'timestamp'>) => {
    const newMessage: Message = {
      ...message,
      id: `msg_${Date.now()}_${Math.random()}`,
      timestamp: new Date()
    }
    setMessages(prev => [...prev, newMessage])
    return newMessage
  }

  const handlePipelineUpdate = useCallback((update: PipelineUpdate) => {
    setPipelineStatus(update);
    const step = getStepFromStage(update.stage);
    setCurrentStep(step);

    if (update.data) {
      if (update.data.creativeBrief) {
        addMessage({ type: 'agent', content: `✨ **Creative Brief Generated**\n\n${update.data.creativeBrief}`, status: 'completed', step });
      }
      if (update.data.storyboardFrames) {
        setStoryboardFrames(update.data.storyboardFrames);
        addMessage({ type: 'agent', content: `🎨 **Storyboard Created**\n\n${update.data.storyboardFrames.length} frames generated.`, status: 'completed', step, data: { storyboardFrames: update.data.storyboardFrames } });
      }
      if (update.data.videoClips) {
        setVideoClips(update.data.videoClips);
        addMessage({ type: 'agent', content: `🎬 **Video Previews Ready**\n\nReview the generated clips.`, status: 'completed', step, data: { videoClips: update.data.videoClips } });
      }
      if (update.data.finalVideoUrl) {
        addMessage({ type: 'agent', content: `🎉 **Video Complete!**`, status: 'completed', step, data: { finalVideoUrl: update.data.finalVideoUrl, playbook: update.data.playbook } });
      }
    }
    if (update.projectId) {
      setCurrentProject(prev => ({ ...prev, id: update.projectId, status: update.stage } as VideoProject));
    }
  }, []);

  const handleFrameUpdate = useCallback((data: any) => {
    const { frameId, data: updateData } = data;
    setStoryboardFrames(prev => prev.map(frame => frame.id === frameId ? updateData.frame : frame));
    if (updateData.clip) {
      setVideoClips(prev => {
        const index = prev.findIndex(clip => clip.frame_id === frameId);
        if (index >= 0) {
          const updated = [...prev];
          updated[index] = updateData.clip;
          return updated;
        }
        return prev;
      });
    }
    addMessage({ type: 'agent', content: `✅ Frame updated successfully!`, status: 'completed' });
  }, []);

  const handleWebSocketMessage = useCallback((data: any) => {
    switch (data.type) {
      case 'message':
        addMessage({ type: 'agent', content: data.content, status: 'completed' });
        if (proactiveAudio && data.content) queueSpeech(data.content);
        break;
      case 'pipeline_update':
        handlePipelineUpdate(data);
        break;
      case 'pipeline_progress':
        setPipelineStatus(prev => ({ ...prev, progress: data.progress, message: data.message } as PipelineUpdate));
        break;
      case 'frame_updated':
        handleFrameUpdate(data);
        break;
      case 'template_saved':
        addMessage({ type: 'agent', content: data.message, status: 'completed' });
        break;
      case 'error':
        addMessage({ type: 'agent', content: data.message, status: 'error' });
        break;
      default:
        console.log('Unknown message type:', data.type);
    }
  }, [proactiveAudio, queueSpeech, handlePipelineUpdate, handleFrameUpdate]);

  const initializeWebSocket = useCallback(() => {
    const projectRef = import.meta.env.VITE_SUPABASE_URL.split('.')[0].split('//')[1];
    const wsUrl = `wss://${projectRef}.supabase.co/functions/v1/pipeline-orchestrator`;

    const ws = new WebSocket(wsUrl);
    setSocket(ws);

    ws.onopen = () => {
      console.log('WebSocket connected');
      setIsConnected(true);
      reconnectAttempts.current = 0;
    };

    ws.onmessage = (event) => handleWebSocketMessage(JSON.parse(event.data));
    ws.onerror = (error) => console.error('WebSocket error:', error);
    ws.onclose = () => {
      setIsConnected(false);
      if (reconnectAttempts.current < 5) {
        setTimeout(() => {
          reconnectAttempts.current++;
          initializeWebSocket();
        }, 1000 * Math.pow(2, reconnectAttempts.current));
      }
    };
  }, [handleWebSocketMessage]);

  useEffect(() => {
    initializeWebSocket();
    return () => socket?.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendMessage = useCallback(async (message: string, media?: any) => {
    if (socket?.readyState !== WebSocket.OPEN) {
      addMessage({ type: 'agent', content: 'Connection not ready. Please wait...', status: 'error' });
      return;
    }
    addMessage({ type: 'user', content: message, data: media ? { media } : undefined });

    const payload = {
      userMessage: message,
      media: media ? {
        name: media.name,
        type: media.type,
        data: media.data instanceof Blob ? await blobToBase64(media.data) : media.data,
      } : undefined,
      context: {
        turnCoverage,
        affectiveDialog,
        proactiveAudio,
        groundingWithGoogleSearch,
        selectedVoice,
        planningModel,
        currentProjectId: currentProject?.id,
        currentStage: pipelineStatus?.stage,
      }
    };
    socket.send(JSON.stringify(payload));
  }, [socket, currentProject, pipelineStatus, turnCoverage, affectiveDialog, proactiveAudio, groundingWithGoogleSearch, selectedVoice, planningModel]);

  const getStepFromStage = (stage: string): number => {
    const stageMap: Record<string, number> = { 'idle': 0, 'brief': 1, 'storyboard': 2, 'preview': 3, 'review': 4, 'final': 5, 'complete': 6 };
    return stageMap[stage] || 0;
  };

  const resetSession = useCallback(() => {
    setCurrentProject(null);
    setMessages([]);
    setStoryboardFrames([]);
    setVideoClips([]);
    setIsProcessing(false);
    setCurrentStep(0);
    setPipelineStatus(null);
    if (socket) socket.close();
    initializeWebSocket();
  }, [socket, initializeWebSocket]);

  const value = {
    currentProject, messages, storyboardFrames, videoClips, isProcessing, currentStep, isConnected, pipelineStatus,
    turnCoverage, affectiveDialog, proactiveAudio, groundingWithGoogleSearch, selectedVoice, planningModel,
    startNewProject: (desc: string) => sendMessage(`Create a video about: ${desc}`),
    approveStoryboard: () => sendMessage('[APPROVE_STORYBOARD]'),
    regenerateFrame: (id: string, prompt: string) => sendMessage(`[EDIT_FRAME: ${id}, ${prompt}]`),
    saveProjectAsTemplate: (name: string) => sendMessage(`[SAVE_TEMPLATE: ${name}]`),
    loadProjectFromTemplate: (id: string) => sendMessage(`[LOAD_TEMPLATE: ${id}]`),
    sendMessage, loadProject: async (id: string) => { /* manual load not part of conversational flow */ }, resetSession,
    setTurnCoverage, setAffectiveDialog, setProactiveAudio, setGroundingWithGoogleSearch, setSelectedVoice, setPlanningModel,
  };

  return (
    <VideoAgentContext.Provider value={value}>
      {children}
    </VideoAgentContext.Provider>
  )
}

export function useVideoAgent() {
  const context = useContext(VideoAgentContext)
  if (!context) {
    throw new Error('useVideoAgent must be used within VideoAgentProvider')
  }
  return context
}