import React, { useState } from 'react';
import { useVideoAgent } from '../contexts/VideoAgentContext';
import { useVoiceSynthesis } from '../hooks/useVoiceSynthesis';
import { Volume2, VolumeX, Settings } from 'lucide-react';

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
    isConnected
  } = useVideoAgent();

  const {
    isSupported: voiceSupported,
    isSpeaking,
    selectedVoice: voicePreset,
    setSelectedVoice: setVoicePreset,
    VOICE_PRESETS,
    stop: stopSpeaking
  } = useVoiceSynthesis();

  const [showAdvanced, setShowAdvanced] = useState(false);

  return (
    <div className="gemini-controls-container glass p-4 rounded-lg">
      <div className="flex items-center justify-between mb-4">
        <h3 className="glass-text-primary text-lg font-semibold flex items-center gap-2">
          <Settings size={20} />
          Agent Controls
        </h3>
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
          <span className="glass-text-secondary text-sm">
            {isConnected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {/* Turn Coverage */}
        <div className="control-item">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={turnCoverage}
              onChange={(e) => setTurnCoverage(e.target.checked)}
              className="glass-checkbox"
            />
            <div>
              <span className="glass-text-primary text-sm font-medium">Turn Coverage</span>
              <p className="glass-text-secondary text-xs">Enable conversation tracking</p>
            </div>
          </label>
        </div>

        {/* Affective Dialog */}
        <div className="control-item">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={affectiveDialog}
              onChange={(e) => setAffectiveDialog(e.target.checked)}
              className="glass-checkbox"
            />
            <div>
              <span className="glass-text-primary text-sm font-medium">Affective Dialog</span>
              <p className="glass-text-secondary text-xs">Emotional responses</p>
            </div>
          </label>
        </div>

        {/* Proactive Audio */}
        <div className="control-item">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={proactiveAudio}
              onChange={(e) => setProactiveAudio(e.target.checked)}
              className="glass-checkbox"
            />
            <div>
              <span className="glass-text-primary text-sm font-medium flex items-center gap-1">
                {proactiveAudio ? <Volume2 size={14} /> : <VolumeX size={14} />}
                Proactive Audio
              </span>
              <p className="glass-text-secondary text-xs">Auto-play responses</p>
            </div>
          </label>
        </div>

        {/* Google Search Grounding */}
        <div className="control-item">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={groundingWithGoogleSearch}
              onChange={(e) => setGroundingWithGoogleSearch(e.target.checked)}
              className="glass-checkbox"
            />
            <div>
              <span className="glass-text-primary text-sm font-medium">Google Search</span>
              <p className="glass-text-secondary text-xs">Real-time information</p>
            </div>
          </label>
        </div>

        {/* Voice Selection */}
        <div className="control-item col-span-2 md:col-span-1">
          <label className="block mb-1">
            <span className="glass-text-primary text-sm font-medium">Voice</span>
          </label>
          <select
            value={voicePreset.id}
            onChange={(e) => {
              const preset = VOICE_PRESETS.find(p => p.id === e.target.value);
              if (preset) {
                setVoicePreset(preset);
                setSelectedVoice(preset.id);
              }
            }}
            className="glass-select w-full"
            disabled={!voiceSupported}
          >
            {VOICE_PRESETS.map(preset => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
          {isSpeaking && (
            <button
              onClick={stopSpeaking}
              className="glass-button mt-2 w-full text-xs"
            >
              Stop Speaking
            </button>
          )}
        </div>

        {/* Planning Model */}
        <div className="control-item col-span-2 md:col-span-1">
          <label className="block mb-1">
            <span className="glass-text-primary text-sm font-medium">Planning Model</span>
          </label>
          <select
            value={planningModel}
            onChange={(e) => setPlanningModel(e.target.value)}
            className="glass-select w-full"
          >
            <option value="gemini-2.0-flash">Gemini 2.0 Flash</option>
            <option value="gemini-1.5-pro">Gemini 1.5 Pro</option>
            <option value="gpt-4-turbo">GPT-4 Turbo</option>
          </select>
        </div>
      </div>

      {/* Advanced Settings */}
      <button
        onClick={() => setShowAdvanced(!showAdvanced)}
        className="glass-button text-sm mt-4"
      >
        {showAdvanced ? 'Hide' : 'Show'} Advanced Settings
      </button>

      {showAdvanced && (
        <div className="mt-4 p-4 glass-subtle rounded-lg space-y-3">
          <div>
            <label className="block mb-1">
              <span className="glass-text-primary text-sm font-medium">Temperature</span>
            </label>
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              defaultValue="0.7"
              className="glass-slider w-full"
            />
          </div>

          <div>
            <label className="block mb-1">
              <span className="glass-text-primary text-sm font-medium">Max Tokens</span>
            </label>
            <input
              type="number"
              defaultValue="2048"
              min="100"
              max="8192"
              className="glass-input w-full"
            />
          </div>

          <div className="flex gap-2">
            <button className="glass-button text-sm">
              Save Preset
            </button>
            <button className="glass-button text-sm">
              Load Preset
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default GeminiControls;
