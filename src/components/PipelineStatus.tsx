import React from 'react';
import { CheckCircle, Circle, Loader2, AlertCircle } from 'lucide-react';
import { usePipelineManager } from '../hooks/usePipelineManager';

export function PipelineStatus() {
  const { pipelineState } = usePipelineManager();

  const stages = [
    { id: 'brief', name: 'Creative Brief', icon: '📝' },
    { id: 'storyboard', name: 'Storyboard', icon: '🎨' },
    { id: 'preview', name: 'Preview', icon: '🎬' },
    { id: 'review', name: 'Review', icon: '👁️' },
    { id: 'final', name: 'Final', icon: '🎆' },
    { id: 'complete', name: 'Complete', icon: '✅' }
  ];

  const getStageStatus = (stageId: string) => {
    const currentIndex = stages.findIndex(s => s.id === pipelineState.stage);
    const stageIndex = stages.findIndex(s => s.id === stageId);

    if (stageIndex < currentIndex) return 'complete';
    if (stageIndex === currentIndex) return 'current';
    return 'pending';
  };

  return (
    <div className="glass p-4 rounded-lg">
      <h3 className="glass-text-primary text-lg font-semibold mb-4">
        Pipeline Progress
      </h3>

      {/* Progress bar */}
      <div className="glass-progress-bar mb-4">
        <div
          className="glass-progress-fill"
          style={{ width: `${pipelineState.progress}%` }}
        />
      </div>

      {/* Stage indicators */}
      <div className="flex justify-between mb-4">
        {stages.map((stage) => {
          const status = getStageStatus(stage.id);
          return (
            <div key={stage.id} className="flex flex-col items-center">
              <div className={`relative ${status === 'current' ? 'animate-pulse' : ''}`}>
                {status === 'complete' && (
                  <CheckCircle className="w-8 h-8 text-green-500" />
                )}
                {status === 'current' && (
                  <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
                )}
                {status === 'pending' && (
                  <Circle className="w-8 h-8 text-gray-500" />
                )}
                <span className="absolute -top-1 -right-1 text-lg">
                  {stage.icon}
                </span>
              </div>
              <span className="glass-text-secondary text-xs mt-1">
                {stage.name}
              </span>
            </div>
          );
        })}
      </div>

      {/* Current task */}
      {pipelineState.currentTask && (
        <div className="glass-subtle p-3 rounded-lg">
          <p className="glass-text-primary text-sm">
            {pipelineState.currentTask}
          </p>
        </div>
      )}

      {/* Errors */}
      {pipelineState.errors.length > 0 && (
        <div className="mt-4 glass-subtle p-3 rounded-lg border border-red-500/30">
          <div className="flex items-center gap-2 mb-2">
            <AlertCircle className="w-4 h-4 text-red-500" />
            <span className="glass-text-primary text-sm font-medium">
              Errors
            </span>
          </div>
          {pipelineState.errors.map((error, index) => (
            <p key={index} className="glass-text-secondary text-xs">
              • {error}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
