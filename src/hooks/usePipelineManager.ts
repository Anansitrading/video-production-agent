import { useState, useCallback, useEffect } from 'react';
import { useVideoAgent } from '../contexts/VideoAgentContext';
import { StoryboardFrame, VideoClip } from '../lib/supabase';

interface PipelineState {
  stage: 'idle' | 'brief' | 'storyboard' | 'preview' | 'review' | 'final' | 'complete';
  progress: number;
  currentTask?: string;
  errors: string[];
  artifacts: {
    brief?: string;
    storyboardFrames?: StoryboardFrame[];
    videoClips?: VideoClip[];
    finalVideo?: string;
    playbook?: string;
  };
}

export function usePipelineManager() {
  const [pipelineState, setPipelineState] = useState<PipelineState>({
    stage: 'idle',
    progress: 0,
    errors: [],
    artifacts: {}
  });

  const { sendMessage, messages } = useVideoAgent();

  // Process user input through pipeline
  const processInput = useCallback(async (input: string) => {
    setPipelineState(prev => ({
      ...prev,
      stage: 'brief',
      progress: 0,
      currentTask: 'Analyzing your request...'
    }));

    // Send conversational message to start pipeline
    await sendMessage(`I want to create a video about: ${input}`);
  }, [sendMessage]);

  // Monitor messages for pipeline updates
  useEffect(() => {
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage || lastMessage.type !== 'agent') return;

    // Parse message for pipeline signals
    if (lastMessage.content.includes('Creative brief generated')) {
      setPipelineState(prev => ({
        ...prev,
        stage: 'storyboard',
        progress: 20,
        artifacts: { ...prev.artifacts, brief: lastMessage.content }
      }));
    } else if (lastMessage.data?.storyboardFrames) {
      setPipelineState(prev => ({
        ...prev,
        stage: 'preview',
        progress: 40,
        artifacts: { ...prev.artifacts, storyboardFrames: lastMessage.data.storyboardFrames }
      }));
    } else if (lastMessage.data?.videoClips) {
      setPipelineState(prev => ({
        ...prev,
        stage: 'review',
        progress: 60,
        artifacts: { ...prev.artifacts, videoClips: lastMessage.data.videoClips }
      }));
    } else if (lastMessage.data?.finalVideoUrl) {
      setPipelineState(prev => ({
        ...prev,
        stage: 'complete',
        progress: 100,
        artifacts: { ...prev.artifacts, finalVideo: lastMessage.data.finalVideoUrl }
      }));
    }
  }, [messages]);

  // Interactive pipeline controls
  const approve = useCallback(() => {
    if (pipelineState.stage === 'review') {
      sendMessage('Approved! Please generate the final videos.');
      setPipelineState(prev => ({ ...prev, stage: 'final', progress: 80 }));
    }
  }, [pipelineState.stage, sendMessage]);

  const editFrame = useCallback((frameId: string, newPrompt: string) => {
    sendMessage(`Please regenerate frame ${frameId} with this prompt: ${newPrompt}`);
  }, [sendMessage]);

  const restart = useCallback(() => {
    setPipelineState({
      stage: 'idle',
      progress: 0,
      errors: [],
      artifacts: {}
    });
  }, []);

  return {
    pipelineState,
    processInput,
    approve,
    editFrame,
    restart
  };
}
