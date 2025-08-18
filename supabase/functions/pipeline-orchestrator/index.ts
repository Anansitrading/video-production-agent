import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.38.4';

interface PipelineContext {
  projectId: string;
  userId?: string;
  stage: 'idle' | 'brief' | 'storyboard' | 'preview' | 'review' | 'final' | 'complete';
  artifacts: {
    creativeBrief?: string;
    storyboardFrames?: any[];
    videoClips?: any[];
    finalVideo?: string;
    playbook?: string;
  };
  settings: {
    planningModel: string;
    turnCoverage: boolean;
    affectiveDialog: boolean;
    proactiveAudio: boolean;
    groundingWithGoogleSearch: boolean;
    selectedVoice: string;
  };
  conversationHistory: Array<{
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
  }>;
}

class PipelineOrchestrator {
  private supabase: any;
  private geminiSocket: WebSocket | null = null;
  private userSocket: WebSocket;
  private context: PipelineContext;
  private geminiApiKey: string;
  private openaiApiKey: string;
  private falApiKey: string;

  constructor(userSocket: WebSocket, env: any) {
    this.userSocket = userSocket;
    this.geminiApiKey = env.GEMINI_API_KEY;
    this.openaiApiKey = env.OPENAI_API_KEY;
    this.falApiKey = env.FAL_API_KEY;

    this.supabase = createClient(
      env.SUPABASE_URL,
      env.SUPABASE_SERVICE_ROLE_KEY
    );

    this.context = {
      projectId: '',
      stage: 'idle',
      artifacts: {},
      settings: {
        planningModel: 'gemini-2.0-flash',
        turnCoverage: true,
        affectiveDialog: false,
        proactiveAudio: true,
        groundingWithGoogleSearch: false,
        selectedVoice: 'aoede'
      },
      conversationHistory: []
    };
  }

  async initialize() {
    // Connect to Gemini Live API
    await this.connectToGemini();

    // Send initialization message
    this.sendToUser({
      type: 'system',
      message: 'Connected to AI Video Production Agent',
      status: 'ready'
    });
  }

  private async connectToGemini() {
    const modelName = 'gemini-2.0-flash';
    const wsUrl = `wss://generativelanguage.googleapis.com/v1beta/models/${modelName}:streamGenerateContent?key=${this.geminiApiKey}`;

    this.geminiSocket = new WebSocket(wsUrl);

    this.geminiSocket.onopen = () => {
      console.log('Connected to Gemini Live API');
      this.initializeGeminiSession();
    };

    this.geminiSocket.onmessage = (event) => {
      this.handleGeminiMessage(JSON.parse(event.data));
    };

    this.geminiSocket.onerror = (error) => {
      console.error('Gemini WebSocket error:', error);
      this.sendToUser({
        type: 'error',
        message: 'Connection error with Gemini AI'
      });
    };
  }

  private initializeGeminiSession() {
    const systemPrompt = `You are an AI Video Production Agent that helps users create professional videos through a structured pipeline.

Your capabilities include:
1. Generating creative briefs from user ideas
2. Creating detailed storyboards with AI-generated images
3. Producing video clips from storyboard frames
4. Managing the entire video production workflow

Current Pipeline Context:
- Stage: ${this.context.stage}
- Project ID: ${this.context.projectId || 'Not started'}
- Planning Model: ${this.context.settings.planningModel}

When a user wants to create a video:
1. First, acknowledge their request conversationally
2. Trigger the pipeline by using the command: [START_PIPELINE: description]
3. Guide them through each stage with clear explanations
4. Handle edits and refinements conversationally

For pipeline stage transitions, use these commands:
- [START_PIPELINE: description] - Begin new project
- [APPROVE_STORYBOARD] - Approve and continue to video generation
- [EDIT_FRAME: frameId, newPrompt] - Regenerate a specific frame
- [FINALIZE_VIDEO] - Generate final high-quality video
- [SAVE_TEMPLATE: name] - Save current project as template

Always maintain a conversational, helpful tone while managing the technical pipeline.`;

    const config = {
      type: 'config',
      config: {
        model: 'models/gemini-2.0-flash',
        generationConfig: {
          temperature: 0.7,
          topK: 40,
          topP: 0.95,
          maxOutputTokens: 2048,
          responseMimeType: 'text/plain'
        },
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
        tools: this.context.settings.groundingWithGoogleSearch ?
          [{ googleSearchRetrieval: {} }] : []
      }
    };

    if (this.context.settings.proactiveAudio) {
      config.config.speechConfig = {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: this.context.settings.selectedVoice
          }
        }
      };
    }

    this.geminiSocket?.send(JSON.stringify(config));
  }

  async handleUserMessage(message: any) {
    const { userMessage, media, context } = message;

    // Update context with user settings
    if (context) {
      this.context.settings = { ...this.context.settings, ...context };
    }

    // Add to conversation history
    this.context.conversationHistory.push({
      role: 'user',
      content: userMessage,
      timestamp: new Date().toISOString()
    });

    // Process media if provided
    let mediaContext = '';
    if (media) {
      mediaContext = await this.processMedia(media);
    }

    // Send to Gemini with context
    const geminiMessage = {
      contents: [{
        role: 'user',
        parts: [
          { text: userMessage },
          ...(mediaContext ? [{ text: `[Attached media: ${mediaContext}]` }] : [])
        ]
      }]
    };

    this.geminiSocket?.send(JSON.stringify(geminiMessage));
  }

  private async processMedia(media: any): Promise<string> {
    if (media.type.startsWith('image/')) {
      // Process image for context
      return `Image uploaded: ${media.name}. The user may want to create a video based on this image.`;
    } else if (media.type.startsWith('audio/')) {
      // Process audio for transcription
      return `Audio file uploaded: ${media.name}. Consider using this as background music or narration.`;
    } else if (media.type === 'application/pdf') {
      // Process PDF for text extraction
      return `PDF document uploaded: ${media.name}. Extract key points for video content.`;
    }
    return `File uploaded: ${media.name}`;
  }

  private async handleGeminiMessage(data: any) {
    // Check for streaming content
    if (data.candidates?.[0]?.content) {
      const content = data.candidates[0].content.parts[0].text;

      // Parse for pipeline commands
      const commands = this.parsePipelineCommands(content);

      if (commands.length > 0) {
        // Execute pipeline commands
        for (const command of commands) {
          await this.executePipelineCommand(command);
        }
      } else {
        // Send regular conversation to user
        this.sendToUser({
          type: 'message',
          content: content,
          isComplete: true
        });

        // Add to conversation history
        this.context.conversationHistory.push({
          role: 'assistant',
          content: content,
          timestamp: new Date().toISOString()
        });
      }
    }
  }

  private parsePipelineCommands(content: string): Array<{command: string, params: any}> {
    const commands = [];

    // Parse START_PIPELINE command
    const pipelineMatch = content.match(/\[START_PIPELINE:\s*(.+?)\]/);
    if (pipelineMatch) {
      commands.push({
        command: 'START_PIPELINE',
        params: { description: pipelineMatch[1] }
      });
    }

    // Parse APPROVE_STORYBOARD command
    if (content.includes('[APPROVE_STORYBOARD]')) {
      commands.push({
        command: 'APPROVE_STORYBOARD',
        params: {}
      });
    }

    // Parse EDIT_FRAME command
    const editMatch = content.match(/\[EDIT_FRAME:\s*(\w+),\s*(.+?)\]/);
    if (editMatch) {
      commands.push({
        command: 'EDIT_FRAME',
        params: { frameId: editMatch[1], newPrompt: editMatch[2] }
      });
    }

    // Parse FINALIZE_VIDEO command
    if (content.includes('[FINALIZE_VIDEO]')) {
      commands.push({
        command: 'FINALIZE_VIDEO',
        params: {}
      });
    }

    // Parse SAVE_TEMPLATE command
    const templateMatch = content.match(/\[SAVE_TEMPLATE:\s*(.+?)\]/);
    if (templateMatch) {
      commands.push({
        command: 'SAVE_TEMPLATE',
        params: { name: templateMatch[1] }
      });
    }

    return commands;
  }

  private async executePipelineCommand(command: any) {
    switch (command.command) {
      case 'START_PIPELINE':
        await this.startPipeline(command.params.description);
        break;
      case 'APPROVE_STORYBOARD':
        await this.approveStoryboard();
        break;
      case 'EDIT_FRAME':
        await this.editFrame(command.params.frameId, command.params.newPrompt);
        break;
      case 'FINALIZE_VIDEO':
        await this.finalizeVideo();
        break;
      case 'SAVE_TEMPLATE':
        await this.saveTemplate(command.params.name);
        break;
    }
  }

  private async startPipeline(description: string) {
    try {
      // Create new project
      this.context.projectId = crypto.randomUUID();
      this.context.stage = 'brief';

      // Save project to database
      await this.supabase
        .from('video_projects')
        .insert({
          id: this.context.projectId,
          title: `Video: ${description.slice(0, 50)}...`,
          status: 'started',
          created_at: new Date().toISOString()
        });

      this.sendToUser({
        type: 'pipeline_update',
        stage: 'brief',
        message: 'Starting creative brief generation...',
        projectId: this.context.projectId
      });

      // Step 1: Generate Creative Brief
      const creativeBrief = await this.generateCreativeBrief(description);
      this.context.artifacts.creativeBrief = creativeBrief;

      this.sendToUser({
        type: 'pipeline_update',
        stage: 'brief',
        status: 'completed',
        data: { creativeBrief }
      });

      // Automatically proceed to storyboard
      await this.generateStoryboard();

    } catch (error) {
      console.error('Pipeline start error:', error);
      this.sendToUser({
        type: 'error',
        message: `Failed to start pipeline: ${error.message}`
      });
    }
  }

  private async generateCreativeBrief(description: string): Promise<string> {
    const prompt = `Create a professional creative brief for a video about: ${description}

Include:
1. PROJECT GOAL - Main objective
2. TARGET AUDIENCE - Who this is for
3. TONE & STYLE - Mood and visual style
4. KEY SCENES - 4-5 scenes (4 seconds each)
5. VISUAL STYLE - Cinematography details
6. DELIVERABLES - Final specifications`;

    let response;

    if (this.context.settings.planningModel.startsWith('gemini')) {
      // Use Gemini for brief generation
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${this.context.settings.planningModel}:generateContent?key=${this.geminiApiKey}`;

      response = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048
          }
        })
      });

      const data = await response.json();
      return data.candidates[0].content.parts[0].text;

    } else if (this.context.settings.planningModel.startsWith('gpt')) {
      // Use OpenAI for brief generation
      response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.openaiApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: this.context.settings.planningModel,
          messages: [
            { role: 'system', content: 'You are a professional video creative director.' },
            { role: 'user', content: prompt }
          ],
          temperature: 0.7
        })
      });

      const data = await response.json();
      return data.choices[0].message.content;
    }

    throw new Error('Unsupported planning model');
  }

  private async generateStoryboard() {
    try {
      this.context.stage = 'storyboard';

      this.sendToUser({
        type: 'pipeline_update',
        stage: 'storyboard',
        message: 'Generating storyboard frames with DALL-E 3...'
      });

      // Extract scenes from creative brief
      const scenes = await this.extractScenes(this.context.artifacts.creativeBrief!);

      // Generate images for each scene
      const storyboardFrames = [];
      for (let i = 0; i < scenes.length; i++) {
        const frame = await this.generateStoryboardFrame(scenes[i], i + 1);
        if (frame) {
          storyboardFrames.push(frame);

          // Send progress update
          this.sendToUser({
            type: 'pipeline_progress',
            stage: 'storyboard',
            progress: ((i + 1) / scenes.length) * 100,
            message: `Generated frame ${i + 1} of ${scenes.length}`
          });
        }
      }

      this.context.artifacts.storyboardFrames = storyboardFrames;

      // Save to database
      await this.saveStoryboardFrames(storyboardFrames);

      this.sendToUser({
        type: 'pipeline_update',
        stage: 'storyboard',
        status: 'completed',
        data: { storyboardFrames }
      });

      // Move to preview stage
      await this.generateVideoPreviews();

    } catch (error) {
      console.error('Storyboard generation error:', error);
      this.sendToUser({
        type: 'error',
        message: `Failed to generate storyboard: ${error.message}`
      });
    }
  }

  private async extractScenes(creativeBrief: string): Promise<string[]> {
    // Use Gemini to extract scenes
    const prompt = `Extract 4-5 key scenes from this creative brief and return them as detailed image generation prompts:

${creativeBrief}

Return ONLY a JSON array of scene descriptions optimized for DALL-E 3.`;

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${this.geminiApiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 1024
        }
      })
    });

    const data = await response.json();
    const responseText = data.candidates[0].content.parts[0].text;

    try {
      const jsonMatch = responseText.match(/\[.*\]/s);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch (e) {
      console.error('Failed to parse scenes:', e);
    }

    // Fallback scenes
    return [
      "Cinematic establishing shot, professional cinematography, 16:9",
      "Medium shot with compelling composition, 16:9",
      "Close-up with emotional impact, 16:9",
      "Wide shot showing full scene, 16:9"
    ];
  }

  private async generateStoryboardFrame(scenePrompt: string, frameNumber: number): Promise<any> {
    try {
      const response = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.openaiApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'dall-e-3',
          prompt: `${scenePrompt}, professional cinematography, high quality, 16:9 aspect ratio`,
          size: '1792x1024',
          quality: 'hd',
          n: 1
        })
      });

      if (!response.ok) {
        throw new Error(`DALL-E API error: ${response.statusText}`);
      }

      const data = await response.json();

      return {
        id: crypto.randomUUID(),
        frame_number: frameNumber,
        scene_description: scenePrompt,
        image_url: data.data[0].url,
        duration: 4
      };
    } catch (error) {
      console.error(`Error generating frame ${frameNumber}:`, error);
      return null;
    }
  }

  private async saveStoryboardFrames(frames: any[]) {
    const frameRecords = frames.map(frame => ({
      project_id: this.context.projectId,
      frame_number: frame.frame_number,
      scene_description: frame.scene_description,
      image_url: frame.image_url,
      duration: frame.duration
    }));

    await this.supabase
      .from('storyboard_frames')
      .insert(frameRecords);

    await this.supabase
      .from('video_projects')
      .update({
        status: 'storyboard_generated',
        scene_count: frames.length
      })
      .eq('id', this.context.projectId);
  }

  private async generateVideoPreviews() {
    try {
      this.context.stage = 'preview';

      this.sendToUser({
        type: 'pipeline_update',
        stage: 'preview',
        message: 'Generating video previews with AI...'
      });

      const videoClips = [];
      const frames = this.context.artifacts.storyboardFrames!;

      for (let i = 0; i < frames.length; i++) {
        const clip = await this.generateVideoClip(frames[i], 'draft');
        if (clip) {
          videoClips.push(clip);

          this.sendToUser({
            type: 'pipeline_progress',
            stage: 'preview',
            progress: ((i + 1) / frames.length) * 100,
            message: `Generated video clip ${i + 1} of ${frames.length}`
          });
        }
      }

      this.context.artifacts.videoClips = videoClips;

      this.sendToUser({
        type: 'pipeline_update',
        stage: 'preview',
        status: 'completed',
        data: { videoClips }
      });

      // Move to review stage
      this.context.stage = 'review';

      this.sendToUser({
        type: 'pipeline_update',
        stage: 'review',
        message: 'Video previews ready for review. You can approve or request edits.'
      });

    } catch (error) {
      console.error('Video preview generation error:', error);
      this.sendToUser({
        type: 'error',
        message: `Failed to generate video previews: ${error.message}`
      });
    }
  }

  private async generateVideoClip(frame: any, quality: 'draft' | 'final'): Promise<any> {
    try {
      // Note: This would use Fal.ai or another video generation service
      // For now, returning a mock video clip
      return {
        id: crypto.randomUUID(),
        frame_id: frame.id,
        clip_type: quality,
        video_url: `https://example.com/video-${frame.frame_number}.mp4`,
        duration: frame.duration,
        status: 'completed'
      };
    } catch (error) {
      console.error('Video clip generation error:', error);
      return null;
    }
  }

  private async approveStoryboard() {
    if (this.context.stage !== 'review') {
      this.sendToUser({
        type: 'error',
        message: 'Cannot approve storyboard at this stage'
      });
      return;
    }

    await this.finalizeVideo();
  }

  private async editFrame(frameId: string, newPrompt: string) {
    try {
      this.sendToUser({
        type: 'pipeline_update',
        message: `Regenerating frame with new prompt: ${newPrompt}`
      });

      // Find frame index
      const frameIndex = this.context.artifacts.storyboardFrames?.findIndex(
        f => f.id === frameId
      );

      if (frameIndex === undefined || frameIndex === -1) {
        throw new Error('Frame not found');
      }

      // Regenerate frame
      const newFrame = await this.generateStoryboardFrame(
        newPrompt,
        frameIndex + 1
      );

      if (newFrame) {
        // Update frame in context
        this.context.artifacts.storyboardFrames![frameIndex] = newFrame;

        // Update in database
        await this.supabase
          .from('storyboard_frames')
          .update({
            image_url: newFrame.image_url,
            scene_description: newPrompt
          })
          .eq('id', frameId);

        // Regenerate video clip for this frame
        const newClip = await this.generateVideoClip(newFrame, 'draft');
        if (newClip) {
          this.context.artifacts.videoClips![frameIndex] = newClip;
        }

        this.sendToUser({
          type: 'frame_updated',
          frameId: frameId,
          data: { frame: newFrame, clip: newClip }
        });
      }
    } catch (error) {
      console.error('Frame edit error:', error);
      this.sendToUser({
        type: 'error',
        message: `Failed to edit frame: ${error.message}`
      });
    }
  }

  private async finalizeVideo() {
    try {
      this.context.stage = 'final';

      this.sendToUser({
        type: 'pipeline_update',
        stage: 'final',
        message: 'Generating final high-quality video...'
      });

      // Generate high-quality video clips
      const finalClips = [];
      const frames = this.context.artifacts.storyboardFrames!;

      for (let i = 0; i < frames.length; i++) {
        const clip = await this.generateVideoClip(frames[i], 'final');
        if (clip) {
          finalClips.push(clip);
        }
      }

      // Concatenate videos (mock)
      const finalVideoUrl = await this.concatenateVideos(finalClips);
      this.context.artifacts.finalVideo = finalVideoUrl;

      // Generate playbook
      const playbook = await this.generatePlaybook();
      this.context.artifacts.playbook = playbook;

      // Update project status
      await this.supabase
        .from('video_projects')
        .update({
          status: 'completed',
          final_video_url: finalVideoUrl
        })
        .eq('id', this.context.projectId);

      this.context.stage = 'complete';

      this.sendToUser({
        type: 'pipeline_update',
        stage: 'complete',
        message: '🎉 Video production complete!',
        data: {
          finalVideoUrl,
          playbook,
          projectId: this.context.projectId
        }
      });

    } catch (error) {
      console.error('Video finalization error:', error);
      this.sendToUser({
        type: 'error',
        message: `Failed to finalize video: ${error.message}`
      });
    }
  }

  private async concatenateVideos(clips: any[]): Promise<string> {
    // This would use FFmpeg or a video processing service
    // For now, returning a mock URL
    return `https://example.com/final-video-${this.context.projectId}.mp4`;
  }

  private async generatePlaybook(): Promise<string> {
    const playbook = {
      version: '1.0',
      project: {
        id: this.context.projectId,
        created: new Date().toISOString()
      },
      pipeline: {
        model: this.context.settings.planningModel,
        stages: ['brief', 'storyboard', 'preview', 'review', 'final']
      },
      artifacts: {
        brief: this.context.artifacts.creativeBrief,
        frames: this.context.artifacts.storyboardFrames?.length,
        duration: this.context.artifacts.storyboardFrames?.reduce(
          (sum, f) => sum + f.duration, 0
        )
      },
      settings: this.context.settings
    };

    return JSON.stringify(playbook, null, 2);
  }

  private async saveTemplate(name: string) {
    try {
      const template = {
        template_name: name,
        plan_data: {
          creative_brief: this.context.artifacts.creativeBrief,
          storyboard_frames: this.context.artifacts.storyboardFrames,
          settings: this.context.settings,
          created_from_project: this.context.projectId
        }
      };

      await this.supabase
        .from('plan_templates')
        .insert(template);

      this.sendToUser({
        type: 'template_saved',
        message: `Template "${name}" saved successfully!`
      });
    } catch (error) {
      console.error('Template save error:', error);
      this.sendToUser({
        type: 'error',
        message: `Failed to save template: ${error.message}`
      });
    }
  }

  private sendToUser(message: any) {
    if (this.userSocket.readyState === WebSocket.OPEN) {
      this.userSocket.send(JSON.stringify(message));
    }
  }
}

serve(async (req) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Max-Age': '86400',
  };

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  // Handle WebSocket upgrade
  if (req.headers.get("upgrade") === "websocket") {
    const { socket, response } = Deno.upgradeWebSocket(req);

    const orchestrator = new PipelineOrchestrator(socket, Deno.env.toObject());

    socket.onopen = async () => {
      console.log('Client connected');
      await orchestrator.initialize();
    };

    socket.onmessage = async (event) => {
      try {
        const message = JSON.parse(event.data);
        await orchestrator.handleUserMessage(message);
      } catch (error) {
        console.error('Message handling error:', error);
        socket.send(JSON.stringify({
          type: 'error',
          message: 'Failed to process message'
        }));
      }
    };

    socket.onclose = () => {
      console.log('Client disconnected');
    };

    return response;
  }

  return new Response('WebSocket endpoint', { status: 200, headers: corsHeaders });
});