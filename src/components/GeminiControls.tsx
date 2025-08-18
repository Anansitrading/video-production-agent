import React from 'react';
import { useVideoAgent } from '../contexts/VideoAgentContext';

const GeminiControls: React.FC = () => {
  const {
    turnCoverage,
    setTurnCoverage,
    affectiveDialog,
    setAffectiveDialog,
    proactiveAudio,
    setProactiveAudio,
    groundingWithGoogleSearch,
    setGroundingWithGoogleSearch,
    selectedVoice,
    setSelectedVoice,
    planningModel,
    setPlanningModel,
  } = useVideoAgent();

  return (
    <div className="gemini-controls-container glass-pane">
      <h3>Agent Controls</h3>
      <div className="controls-grid">

        <div className="control-item">
          <label htmlFor="turn-coverage">Turn Coverage</label>
          <input
            type="checkbox"
            id="turn-coverage"
            checked={turnCoverage}
            onChange={(e) => setTurnCoverage(e.target.checked)}
          />
        </div>
        <div className="control-item">
          <label htmlFor="affective-dialog">Affective Dialog</label>
          <input
            type="checkbox"
            id="affective-dialog"
            checked={affectiveDialog}
            onChange={(e) => setAffectiveDialog(e.target.checked)}
          />
        </div>
        <div className="control-item">
          <label htmlFor="proactive-audio">Proactive Audio</label>
          <input
            type="checkbox"
            id="proactive-audio"
            checked={proactiveAudio}
            onChange={(e) => setProactiveAudio(e.target.checked)}
          />
        </div>
        <div className="control-item">
          <label htmlFor="google-search">Grounding with Google Search</label>
          <input
            type="checkbox"
            id="google-search"
            checked={groundingWithGoogleSearch}
            onChange={(e) => setGroundingWithGoogleSearch(e.target.checked)}
          />
        </div>

        <div className="control-item">
          <label htmlFor="voice-selection">Voice Selection</label>
          <select
            id="voice-selection"
            value={selectedVoice}
            onChange={(e) => setSelectedVoice(e.target.value)}
            className="glass-select"
          >
            <option value="voice1">Standard Voice 1</option>
            <option value="voice2">Standard Voice 2</option>
            <option value="voice3">Standard Voice 3</option>
          </select>
        </div>

        <div className="control-item">
          <label htmlFor="model-selection">Planning Model</label>
          <select
            id="model-selection"
            value={planningModel}
            onChange={(e) => setPlanningModel(e.target.value)}
            className="glass-select"
          >
            {/* These models are for the initial planning step (creative brief) */}
            <option value="gemini-2.5-pro">Gemini 2.5 Pro (For Planning)</option>
            <option value="gemini-1.5-flash">Gemini 1.5 Flash (For Planning)</option>
            <option value="gpt-4-turbo">OpenAI GPT-4 Turbo (For Planning)</option>
            {/* The Native Audio model is used automatically for all real-time chat via WebSocket */}
          </select>
        </div>
      </div>
    </div>
  );
};

export default GeminiControls;
