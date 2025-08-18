import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { WebSocket } from 'ws';

describe('Video Production Pipeline Integration', () => {
  let ws: WebSocket;
  let projectId: string;

  beforeAll((done) => {
    ws = new WebSocket('wss://your-project.supabase.co/functions/v1/pipeline-orchestrator');
    ws.on('open', done);
  });

  afterAll(() => {
    ws.close();
  });

  it('should complete full pipeline from text to video', async () => {
    const messages: any[] = [];

    ws.on('message', (data) => {
      messages.push(JSON.parse(data.toString()));
    });

    // Send initial request
    ws.send(JSON.stringify({
      userMessage: 'Create a 30-second promotional video for a sustainable coffee brand',
      context: {
        planningModel: 'gemini-2.0-flash',
        proactiveAudio: false
      }
    }));

    // Wait for pipeline completion
    await new Promise((resolve) => {
      const checkInterval = setInterval(() => {
        const completeMsg = messages.find(m =>
          m.type === 'pipeline_update' && m.stage === 'complete'
        );

        if (completeMsg) {
          clearInterval(checkInterval);
          resolve(completeMsg);
        }
      }, 1000);
    });

    // Verify all stages completed
    const stages = ['brief', 'storyboard', 'preview', 'review', 'final', 'complete'];
    stages.forEach(stage => {
      const stageMsg = messages.find(m =>
        m.type === 'pipeline_update' && m.stage === stage
      );
      expect(stageMsg).toBeDefined();
    });

    // Verify artifacts generated
    const completeMsg = messages.find(m =>
      m.type === 'pipeline_update' && m.stage === 'complete'
    );

    expect(completeMsg.data.finalVideoUrl).toBeDefined();
    expect(completeMsg.data.playbook).toBeDefined();
    expect(completeMsg.data.projectId).toBeDefined();
  });

  it('should handle media uploads in pipeline', async () => {
    // Create mock image data
    const mockImageBase64 = 'data:image/jpeg;base64,/9j/4AAQSkZJRg...'; // truncated

    ws.send(JSON.stringify({
      userMessage: 'Create a video based on this image',
      media: {
        name: 'test-image.jpg',
        type: 'image/jpeg',
        data: mockImageBase64
      },
      context: {
        planningModel: 'gemini-2.0-flash'
      }
    }));

    // Verify media processed
    await new Promise((resolve) => {
      ws.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'pipeline_update' && msg.stage === 'storyboard') {
          expect(msg.data.storyboardFrames).toBeDefined();
          resolve(true);
        }
      });
    });
  });

  it('should handle frame editing', async () => {
    // Start a project first
    ws.send(JSON.stringify({
      userMessage: 'Create a simple test video',
      context: {}
    }));

    // Wait for storyboard
    const storyboardMsg = await new Promise<any>((resolve) => {
      ws.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'pipeline_update' && msg.stage === 'storyboard') {
          resolve(msg);
        }
      });
    });

    const frameId = storyboardMsg.data.storyboardFrames[0].id;

    // Request frame edit
    ws.send(JSON.stringify({
      userMessage: `Edit frame ${frameId}: Make it more dramatic with sunset lighting`,
      context: {}
    }));

    // Verify frame updated
    await new Promise((resolve) => {
      ws.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'frame_updated' && msg.frameId === frameId) {
          expect(msg.data.frame).toBeDefined();
          resolve(true);
        }
      });
    });
  });
});
